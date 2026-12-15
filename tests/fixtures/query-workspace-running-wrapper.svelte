<script module lang="ts">
	import type { QueryTab } from '#lib/cluster/cluster-session.svelte.js';

	/** Fields the next render gives its active tab, after the running `Events | count` query. */
	export const initialTab: Partial<Omit<QueryTab, 'id'>> = {};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	import { createAppShellState, setAppShellState } from '#lib/app/app-shell-state.svelte.js';
	import {
		createAzureAuthenticationProfileStore,
		setAzureAuthenticationProfileStore
	} from '#lib/azure-auth/profile-store.svelte.js';
	import {
		createClusterConnectionStore,
		setClusterConnectionStore
	} from '#lib/cluster/cluster-connection-store.svelte.js';
	import { createClusterSession, setClusterSession } from '#lib/cluster/cluster-session.svelte.js';
	import { getKustoClusters } from '#lib/cluster/connections.js';
	import {
		createRecentQueryStore,
		setRecentQueryStore
	} from '#lib/query/recent-query-store.svelte.js';
	import {
		createSavedQueryStore,
		setSavedQueryStore
	} from '#lib/query/saved-query-store.svelte.js';

	let { children }: { children: Snippet } = $props();
	const initialClusterId = getKustoClusters()[0].id;
	const clusterSession = createClusterSession(initialClusterId);
	clusterSession.databaseSchema = {
		Samples: {
			name: 'Samples',
			tables: [{ name: 'Events', columns: [{ name: 'Message', type: 'string' }] }]
		}
	};
	clusterSession.selectedDatabase = 'Samples';
	clusterSession.updateQueryTab(clusterSession.activeQueryTabId, {
		database: 'Samples',
		query: 'Events | count',
		isRunning: true,
		...initialTab
	});

	setAppShellState(createAppShellState(() => true));
	setAzureAuthenticationProfileStore(createAzureAuthenticationProfileStore());
	setClusterConnectionStore(createClusterConnectionStore());
	setClusterSession(clusterSession);
	setRecentQueryStore(createRecentQueryStore());
	setSavedQueryStore(createSavedQueryStore());
</script>

{@render children()}
