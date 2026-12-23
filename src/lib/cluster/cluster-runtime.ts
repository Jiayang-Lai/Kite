import {
	disposeAllDuckDbSessions,
	disposeDuckDb,
	disposeInactiveDuckDbSessions
} from '#lib/duckdb/lazy-client.js';
import { loadEmulatedSchema, startEmulatedQuery } from '#lib/emulation/cluster.js';
import { registerEmulatedStorage } from '#lib/emulation/storage.js';
import { loadBackendSchema } from '#lib/kusto/backend-schema.js';
import { startKustoQuery } from '#lib/kusto/query-client.js';
import { loadLogAnalyticsSchema, startLogAnalyticsQuery } from '#lib/log-analytics/client.js';
import type { KustoDatabaseSchema } from '#lib/types/kusto-schema.js';
import type { QueryExecution } from '#lib/types/query-result.js';
import { getConnectionCapabilities, type ConnectionCapabilities } from './connection-capabilities';
import type { ClusterConnectionOfKind, ClusterKind, KustoClusterConnection } from './connections';
import { getMockClusterSchema } from './mock-cluster-schema';

export type { ClusterConnectionOfKind, ClusterKind } from './connections';

// Deliberately module-scoped: these coordinate browser-wide resources rather than holding
// application state. DuckDB-WASM sessions are shared by every workspace in the tab, so their
// acquisition and release must be serialized globally. A route change can mount the next
// workspace before the previous one is destroyed, so the latest schema load is also tracked
// here to supersede a load that belongs to a workspace that is being torn down.
let transitionQueue = Promise.resolve();
let activeSchemaLoad: AbortController | undefined;

function enqueueTransition<T>(transition: () => Promise<T>): Promise<T> {
	const result = transitionQueue.then(transition, transition);
	transitionQueue = result.then(
		() => undefined,
		() => undefined
	);
	return result;
}

/** Backend contract implemented by every supported cluster kind. */
export interface ClusterDriver<K extends ClusterKind = ClusterKind> {
	readonly kind: K;
	capabilities(cluster: ClusterConnectionOfKind<K>): ConnectionCapabilities;
	loadSchema(
		cluster: ClusterConnectionOfKind<K>,
		signal?: AbortSignal
	): Promise<KustoDatabaseSchema>;
	startQuery(cluster: ClusterConnectionOfKind<K>, database: string, query: string): QueryExecution;
	dispose(cluster: ClusterConnectionOfKind<K>): Promise<void>;
}

type ClusterDriverRegistry = { [K in ClusterKind]: ClusterDriver<K> };

const clusterDrivers = {
	remote: {
		kind: 'remote',
		capabilities: getConnectionCapabilities,
		async loadSchema(cluster, signal) {
			const schema = await waitForSchema(loadBackendSchema(cluster.url), signal);
			await enqueueTransition(async () => {
				throwIfAborted(signal);
				await disposeInactiveDuckDbSessions();
				throwIfAborted(signal);
			});
			return schema;
		},
		startQuery: (cluster, database, query) => startKustoQuery(database, query, cluster.url),
		dispose: async () => undefined
	},
	'log-analytics': {
		kind: 'log-analytics',
		capabilities: getConnectionCapabilities,
		async loadSchema(cluster, signal) {
			const schema = await loadLogAnalyticsSchema(cluster.logAnalytics, cluster.name, signal);
			await enqueueTransition(async () => {
				throwIfAborted(signal);
				await disposeInactiveDuckDbSessions();
				throwIfAborted(signal);
			});
			return schema;
		},
		startQuery: (cluster, _database, query) => startLogAnalyticsQuery(cluster.logAnalytics, query),
		dispose: async () => undefined
	},
	mock: {
		kind: 'mock',
		capabilities: getConnectionCapabilities,
		async loadSchema(cluster, signal) {
			const schema = getMockClusterSchema(cluster);
			await enqueueTransition(async () => {
				throwIfAborted(signal);
				await disposeInactiveDuckDbSessions();
				throwIfAborted(signal);
			});
			return schema;
		},
		startQuery() {
			throw new Error('Queries are unavailable for this connection.');
		},
		dispose: async () => undefined
	},
	emulated: {
		kind: 'emulated',
		capabilities: getConnectionCapabilities,
		loadSchema(cluster, signal) {
			const operation = enqueueTransition(async () => {
				throwIfAborted(signal);
				registerEmulatedStorage(cluster.id, cluster.emulatedStorage);
				await disposeInactiveDuckDbSessions(cluster.id);
				throwIfAborted(signal);
				const schema = await loadEmulatedSchema(cluster.id, signal);
				throwIfAborted(signal);
				return schema;
			});
			return waitForSchema(operation, signal);
		},
		startQuery: (cluster, database, query) => startEmulatedQuery(cluster.id, database, query),
		dispose: (cluster) => disposeDuckDb(cluster.id)
	}
} satisfies ClusterDriverRegistry;

/** Resolves the typed backend driver for a validated connection. */
export function getClusterDriver<K extends ClusterKind>(
	cluster: ClusterConnectionOfKind<K>
): ClusterDriver<K> {
	// TypeScript cannot preserve the key/value correlation when indexing a mapped registry.
	return clusterDrivers[cluster.kind] as unknown as ClusterDriver<K>;
}

export interface ConnectionRuntime {
	kind: ClusterKind;
	capabilities: ConnectionCapabilities;
	loadSchema: (signal?: AbortSignal) => Promise<KustoDatabaseSchema>;
	startQuery: (database: string, query: string) => QueryExecution;
	dispose: () => Promise<void>;
}

/** Creates the uniform runtime exposed by every saved connection. */
export function createConnectionRuntime(cluster: KustoClusterConnection): ConnectionRuntime {
	const driver = getClusterDriver(cluster);
	return {
		kind: cluster.kind,
		capabilities: driver.capabilities(cluster),
		loadSchema(signal) {
			activeSchemaLoad?.abort(new DOMException('Schema load superseded.', 'AbortError'));
			const controller = new AbortController();
			activeSchemaLoad = controller;
			const combinedSignal = signal
				? AbortSignal.any([controller.signal, signal])
				: controller.signal;
			return driver.loadSchema(cluster, combinedSignal).finally(() => {
				if (activeSchemaLoad === controller) activeSchemaLoad = undefined;
			});
		},
		startQuery: (database, query) => driver.startQuery(cluster, database, query),
		dispose: () => enqueueTransition(() => driver.dispose(cluster))
	};
}

function throwIfAborted(signal?: AbortSignal) {
	if (signal?.aborted)
		throw signal.reason ?? new DOMException('Schema load cancelled.', 'AbortError');
}

/** Stops waiting for providers that cannot cancel their own client request. */
function waitForSchema<T>(operation: Promise<T>, signal?: AbortSignal): Promise<T> {
	if (!signal) return operation;
	throwIfAborted(signal);
	return new Promise<T>((resolve, reject) => {
		const abort = () =>
			reject(signal.reason ?? new DOMException('Schema load cancelled.', 'AbortError'));
		signal.addEventListener('abort', abort, { once: true });
		operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
	});
}

/** Releases one DuckDB runtime by ID when only persisted cleanup metadata remains. */
export function releaseClusterRuntime(clusterId: string): Promise<void> {
	return enqueueTransition(() => disposeDuckDb(clusterId));
}

/** Releases all DuckDB workers when the application workspace is left. */
export function releaseAllClusterRuntimes(): Promise<void> {
	activeSchemaLoad?.abort(new DOMException('Application workspace disposed.', 'AbortError'));
	activeSchemaLoad = undefined;
	return enqueueTransition(() => disposeAllDuckDbSessions());
}
