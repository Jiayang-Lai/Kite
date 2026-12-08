import { beforeEach, describe, expect, it, vi } from 'vitest';

const runtimeMocks = vi.hoisted(() => ({
	disposeAllDuckDbSessions: vi.fn<() => Promise<void>>(),
	disposeDuckDb: vi.fn<(sessionId: string) => Promise<void>>(),
	disposeInactiveDuckDbSessions: vi.fn<(activeSessionId?: string) => Promise<void>>(),
	getMockClusterSchema: vi.fn(),
	loadBackendSchema: vi.fn(),
	loadEmulatedSchema:
		vi.fn<(clusterId: string, signal?: AbortSignal) => Promise<KustoDatabaseSchema>>(),
	loadLogAnalyticsSchema: vi.fn(),
	registerEmulatedStorage: vi.fn(),
	startEmulatedQuery: vi.fn(),
	startKustoQuery: vi.fn(),
	startLogAnalyticsQuery: vi.fn()
}));

vi.mock('#lib/duckdb/lazy-client.js', () => ({
	disposeAllDuckDbSessions: runtimeMocks.disposeAllDuckDbSessions,
	disposeDuckDb: runtimeMocks.disposeDuckDb,
	disposeInactiveDuckDbSessions: runtimeMocks.disposeInactiveDuckDbSessions
}));
vi.mock('#lib/emulation/cluster.js', () => ({
	loadEmulatedSchema: runtimeMocks.loadEmulatedSchema,
	startEmulatedQuery: runtimeMocks.startEmulatedQuery
}));
vi.mock('#lib/emulation/storage.js', () => ({
	registerEmulatedStorage: runtimeMocks.registerEmulatedStorage
}));
vi.mock('#lib/kusto/backend-schema.js', () => ({
	loadBackendSchema: runtimeMocks.loadBackendSchema
}));
vi.mock('#lib/kusto/query-client.js', () => ({
	startKustoQuery: runtimeMocks.startKustoQuery
}));
vi.mock('#lib/log-analytics/client.js', () => ({
	loadLogAnalyticsSchema: runtimeMocks.loadLogAnalyticsSchema,
	startLogAnalyticsQuery: runtimeMocks.startLogAnalyticsQuery
}));
vi.mock('./mock-cluster-schema', () => ({
	getMockClusterSchema: runtimeMocks.getMockClusterSchema
}));

import {
	createConnectionRuntime,
	getClusterDriver,
	releaseAllClusterRuntimes,
	releaseClusterRuntime
} from './cluster-runtime';
import type { KustoClusterConnection } from '#lib/cluster/connections.js';
import type { KustoDatabaseSchema } from '#lib/types/kusto-schema.js';

const schema: KustoDatabaseSchema = {
	memory: { name: 'memory', tables: [], functions: [] }
};
const emulatedCluster: KustoClusterConnection = {
	id: 'emulated-1',
	name: 'Emulated',
	url: 'emulated://kite/emulated-1',
	kind: 'emulated',
	emulatedStorage: { mode: 'memory' }
};
const remoteCluster: KustoClusterConnection = {
	id: 'remote-1',
	name: 'Remote',
	url: 'https://example.kusto.windows.net',
	kind: 'remote'
};
const mockCluster: KustoClusterConnection = {
	id: 'mock-1',
	name: 'Mock',
	url: 'mock://kite/mock-1',
	kind: 'mock'
};
const logAnalyticsCluster: KustoClusterConnection = {
	id: 'logs-1',
	name: 'Logs',
	url: 'https://api.loganalytics.azure.com',
	kind: 'log-analytics',
	logAnalytics: {
		workspaceId: 'workspace-id',
		tenantId: 'tenant-id',
		clientId: 'client-id'
	}
};

beforeEach(() => {
	vi.clearAllMocks();
	runtimeMocks.disposeAllDuckDbSessions.mockResolvedValue();
	runtimeMocks.disposeDuckDb.mockResolvedValue();
	runtimeMocks.disposeInactiveDuckDbSessions.mockResolvedValue();
	runtimeMocks.getMockClusterSchema.mockReturnValue(schema);
	runtimeMocks.loadBackendSchema.mockResolvedValue(schema);
	runtimeMocks.loadEmulatedSchema.mockResolvedValue(schema);
	runtimeMocks.loadLogAnalyticsSchema.mockResolvedValue(schema);
});

describe('cluster runtime lifecycle', () => {
	it('provides the same driver contract for every cluster kind', () => {
		for (const cluster of [remoteCluster, logAnalyticsCluster, mockCluster, emulatedCluster]) {
			const driver = getClusterDriver(cluster);
			expect(driver.kind).toBe(cluster.kind);
			expect(driver.capabilities).toBeTypeOf('function');
			expect(driver.loadSchema).toBeTypeOf('function');
			expect(driver.startQuery).toBeTypeOf('function');
			expect(driver.dispose).toBeTypeOf('function');
		}
	});

	it('releases inactive DuckDB sessions before opening an emulated cluster', async () => {
		await expect(createConnectionRuntime(emulatedCluster).loadSchema()).resolves.toBe(schema);

		expect(runtimeMocks.registerEmulatedStorage).toHaveBeenCalledWith(
			emulatedCluster.id,
			emulatedCluster.emulatedStorage
		);
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledWith(emulatedCluster.id);
		expect(runtimeMocks.disposeInactiveDuckDbSessions.mock.invocationCallOrder[0]).toBeLessThan(
			runtimeMocks.loadEmulatedSchema.mock.invocationCallOrder[0]
		);
	});

	it('keeps the active DuckDB session until a remote cluster has connected', async () => {
		await expect(createConnectionRuntime(remoteCluster).loadSchema()).resolves.toBe(schema);

		expect(runtimeMocks.loadBackendSchema).toHaveBeenCalledWith(remoteCluster.url);
		expect(runtimeMocks.loadBackendSchema.mock.invocationCallOrder[0]).toBeLessThan(
			runtimeMocks.disposeInactiveDuckDbSessions.mock.invocationCallOrder[0]
		);

		vi.clearAllMocks();
		runtimeMocks.loadBackendSchema.mockRejectedValueOnce(new Error('offline'));
		await expect(createConnectionRuntime(remoteCluster).loadSchema()).rejects.toThrow('offline');
		expect(runtimeMocks.disposeInactiveDuckDbSessions).not.toHaveBeenCalled();
	});

	it('cleans up inactive DuckDB sessions after Log Analytics and mock schemas load', async () => {
		await expect(createConnectionRuntime(logAnalyticsCluster).loadSchema()).resolves.toBe(schema);
		expect(runtimeMocks.loadLogAnalyticsSchema).toHaveBeenCalledWith(
			logAnalyticsCluster.logAnalytics,
			logAnalyticsCluster.name,
			expect.any(AbortSignal)
		);
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledOnce();

		vi.clearAllMocks();
		runtimeMocks.disposeInactiveDuckDbSessions.mockResolvedValue();
		runtimeMocks.getMockClusterSchema.mockReturnValue(schema);
		await expect(createConnectionRuntime(mockCluster).loadSchema()).resolves.toBe(schema);
		expect(runtimeMocks.getMockClusterSchema).toHaveBeenCalledWith(mockCluster);
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledOnce();
	});

	it('supports direct driver loads without a cancellation signal', async () => {
		await expect(getClusterDriver(remoteCluster).loadSchema(remoteCluster)).resolves.toBe(schema);
		expect(runtimeMocks.loadBackendSchema).toHaveBeenCalledWith(remoteCluster.url);
	});

	it('provides an AbortError when a driver receives an aborted signal without a reason', async () => {
		const signal = { aborted: true, reason: undefined } as AbortSignal;

		await expect(
			getClusterDriver(mockCluster).loadSchema(mockCluster, signal)
		).rejects.toMatchObject({
			name: 'AbortError'
		});
	});

	it('provides an AbortError when an in-flight provider signal aborts without a reason', async () => {
		const signal = Object.assign(new EventTarget(), {
			aborted: false,
			reason: undefined
		}) as unknown as AbortSignal;
		runtimeMocks.loadBackendSchema.mockReturnValueOnce(new Promise(() => undefined));
		const loading = getClusterDriver(remoteCluster).loadSchema(remoteCluster, signal);
		Object.defineProperty(signal, 'aborted', { value: true });

		signal.dispatchEvent(new Event('abort'));

		await expect(loading).rejects.toMatchObject({ name: 'AbortError' });
	});

	it('does not let a stalled remote schema request block an emulated transition', async () => {
		let finishRemote!: (value: KustoDatabaseSchema) => void;
		runtimeMocks.loadBackendSchema.mockReturnValueOnce(
			new Promise<KustoDatabaseSchema>((resolve) => {
				finishRemote = resolve;
			})
		);
		const remote = createConnectionRuntime(remoteCluster)
			.loadSchema()
			.catch((error: unknown) => error);
		const emulated = createConnectionRuntime(emulatedCluster).loadSchema();

		await expect(emulated).resolves.toBe(schema);
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledWith(emulatedCluster.id);
		expect(runtimeMocks.loadEmulatedSchema).toHaveBeenCalledOnce();
		expect(runtimeMocks.loadEmulatedSchema).toHaveBeenCalledWith(
			emulatedCluster.id,
			expect.any(AbortSignal)
		);

		finishRemote(schema);
		expect(await remote).toMatchObject({ name: 'AbortError' });
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledTimes(1);
	});

	it('serializes cluster transitions so worker lifecycles cannot overlap', async () => {
		let finishFirstDisposal!: () => void;
		runtimeMocks.disposeInactiveDuckDbSessions.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					finishFirstDisposal = resolve;
				})
		);

		const first = createConnectionRuntime(emulatedCluster)
			.loadSchema()
			.catch((error: unknown) => error);
		await vi.waitFor(() =>
			expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledTimes(1)
		);
		const second = createConnectionRuntime({ ...emulatedCluster, id: 'emulated-2' }).loadSchema();
		await Promise.resolve();
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledTimes(1);

		finishFirstDisposal();
		expect(await first).toMatchObject({ name: 'AbortError' });
		await second;
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenNthCalledWith(2, 'emulated-2');
	});

	it('cancels a stalled emulated schema operation before the next transition', async () => {
		runtimeMocks.loadEmulatedSchema.mockImplementationOnce(
			(_clusterId, signal) =>
				new Promise<KustoDatabaseSchema>((_resolve, reject) => {
					signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
				})
		);

		const first = createConnectionRuntime(emulatedCluster)
			.loadSchema()
			.catch((error: unknown) => error);
		await vi.waitFor(() => expect(runtimeMocks.loadEmulatedSchema).toHaveBeenCalledOnce());

		const second = createConnectionRuntime({ ...emulatedCluster, id: 'emulated-2' }).loadSchema();
		expect(await first).toMatchObject({ name: 'AbortError' });
		await second;
		expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenNthCalledWith(2, 'emulated-2');
	});

	it('rejects a remote schema load aborted while queued cleanup is pending', async () => {
		let finishCleanup!: () => void;
		runtimeMocks.disposeInactiveDuckDbSessions.mockReturnValueOnce(
			new Promise<void>((resolve) => {
				finishCleanup = resolve;
			})
		);
		const controller = new AbortController();
		const loading = createConnectionRuntime(remoteCluster).loadSchema(controller.signal);
		await vi.waitFor(() =>
			expect(runtimeMocks.disposeInactiveDuckDbSessions).toHaveBeenCalledOnce()
		);

		controller.abort(new DOMException('Cancelled during cleanup.', 'AbortError'));
		finishCleanup();

		await expect(loading).rejects.toMatchObject({ name: 'AbortError' });
	});

	it('dispatches queries through the connection runtime', () => {
		const execution = { cancel: vi.fn(), promise: Promise.resolve({}) };
		runtimeMocks.startEmulatedQuery.mockReturnValue(execution);
		runtimeMocks.startKustoQuery.mockReturnValue(execution);

		expect(
			createConnectionRuntime(emulatedCluster).startQuery('memory', 'StormEvents | take 1')
		).toBe(execution);
		expect(runtimeMocks.startEmulatedQuery).toHaveBeenCalledWith(
			emulatedCluster.id,
			'memory',
			'StormEvents | take 1'
		);

		expect(createConnectionRuntime(remoteCluster).startQuery('db', 'T | take 1')).toBe(execution);
		expect(runtimeMocks.startKustoQuery).toHaveBeenCalledWith(
			'db',
			'T | take 1',
			remoteCluster.url
		);

		expect(() => createConnectionRuntime(mockCluster).startQuery('db', 'T')).toThrow(
			'Queries are unavailable for this connection.'
		);
	});

	it('releases one removed cluster or every runtime on workspace teardown', async () => {
		await createConnectionRuntime(emulatedCluster).dispose();
		await releaseClusterRuntime(emulatedCluster.id);
		await releaseAllClusterRuntimes();

		expect(runtimeMocks.disposeDuckDb).toHaveBeenCalledTimes(2);
		expect(runtimeMocks.disposeDuckDb).toHaveBeenNthCalledWith(1, emulatedCluster.id);
		expect(runtimeMocks.disposeDuckDb).toHaveBeenNthCalledWith(2, emulatedCluster.id);
		expect(runtimeMocks.disposeAllDuckDbSessions).toHaveBeenCalledOnce();
	});
});
