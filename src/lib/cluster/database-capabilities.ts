import {
	getConnectionCapabilities,
	type DatabaseCapabilities
} from '#lib/cluster/connection-capabilities.js';
import type { KustoClusterConnection } from '#lib/cluster/connections.js';

export type { DatabaseCapabilities };

export function getDatabaseCapabilities(
	cluster: KustoClusterConnection | undefined
): DatabaseCapabilities {
	return getConnectionCapabilities(cluster).databases;
}
