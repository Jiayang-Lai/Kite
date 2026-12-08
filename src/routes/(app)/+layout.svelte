<script lang="ts">
	import { onMount } from 'svelte';

	import { createAppShellState, setAppShellState } from '#lib/app/app-shell-state.svelte.js';
	import { getPersistedActiveClusterId } from '#lib/cluster/active-cluster-preference.js';
	import {
		createClusterConnectionStore,
		setClusterConnectionStore
	} from '#lib/cluster/cluster-connection-store.svelte.js';
	import { releaseAllClusterRuntimes } from '#lib/cluster/cluster-runtime.js';
	import {
		createAzureAuthenticationProfileStore,
		setAzureAuthenticationProfileStore
	} from '#lib/azure-auth/profile-store.svelte.js';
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

	let { children } = $props();

	const appShellState = createAppShellState();
	setAppShellState(appShellState);
	const clusters = getKustoClusters();
	const persistedClusterId = getPersistedActiveClusterId();
	const initialClusterId =
		clusters.find((cluster) => cluster.id === persistedClusterId)?.id ?? clusters[0].id;
	setClusterSession(createClusterSession(initialClusterId));
	const clusterConnectionStore = createClusterConnectionStore();
	setClusterConnectionStore(clusterConnectionStore);
	const azureAuthenticationProfileStore = createAzureAuthenticationProfileStore();
	setAzureAuthenticationProfileStore(azureAuthenticationProfileStore);
	const recentQueryStore = createRecentQueryStore();
	setRecentQueryStore(recentQueryStore);
	const savedQueryStore = createSavedQueryStore();
	setSavedQueryStore(savedQueryStore);

	onMount(() => {
		clusterConnectionStore.hydrate();
		azureAuthenticationProfileStore.hydrate();
		recentQueryStore.hydrate();
		savedQueryStore.hydrate();

		return () => {
			azureAuthenticationProfileStore.dispose();
			void releaseAllClusterRuntimes();
		};
	});
</script>

{@render children()}
