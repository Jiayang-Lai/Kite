<script lang="ts">
	import CloudCogIcon from '@lucide/svelte/icons/cloud-cog';
	import CpuIcon from '@lucide/svelte/icons/cpu';
	import FlaskConicalIcon from '@lucide/svelte/icons/flask-conical';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import ServerIcon from '@lucide/svelte/icons/server';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';

	import AddClusterDialog from '#lib/components/cluster/add-cluster-dialog.svelte';
	import EmulatedStorageBadge from '#lib/components/cluster/emulated-storage-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import type { NewClusterConnection } from '#lib/cluster/cluster-connection-store.svelte.js';
	import type { KustoClusterConnection } from '#lib/cluster/connections.js';

	type ManageClustersDialogProps = {
		open?: boolean;
		clusters: KustoClusterConnection[];
		selectedClusterId: string;
		onedit?: (clusterId: string, draft: NewClusterConnection) => void;
		onremove?: (cluster: KustoClusterConnection) => void;
	};

	let {
		open = $bindable(false),
		clusters,
		selectedClusterId,
		onedit,
		onremove
	}: ManageClustersDialogProps = $props();
	let editingCluster = $state<KustoClusterConnection>();

	function saveEdit(draft: NewClusterConnection) {
		if (editingCluster) onedit?.(editingCluster.id, draft);
		editingCluster = undefined;
	}

	function selectAction(callback: (() => void) | undefined) {
		open = false;
		setTimeout(() => callback?.());
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class={editingCluster
			? 'grid max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden sm:max-w-xl'
			: 'gap-0 sm:max-w-xl'}
		aria-describedby="manage-clusters-description"
	>
		<Dialog.Header class="border-b p-5 pr-14">
			<Dialog.Title
				>{editingCluster ? `Edit ${editingCluster.name}` : 'Manage clusters'}</Dialog.Title
			>
			<Dialog.Description id="manage-clusters-description">
				{editingCluster
					? 'Update this browser-local Kusto connection and its schema.'
					: 'Edit or remove connections saved in this browser.'}
			</Dialog.Description>
		</Dialog.Header>

		{#if editingCluster}
			<AddClusterDialog
				inline
				cluster={editingCluster}
				onsubmit={saveEdit}
				oncancel={() => (editingCluster = undefined)}
			/>
		{:else}
			<div class="max-h-[min(65dvh,32rem)] space-y-2 overflow-y-auto p-4">
				{#each clusters as cluster (cluster.id)}
					<div class="flex items-center gap-3 rounded-lg border p-3">
						{#if cluster.kind === 'mock'}
							<FlaskConicalIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						{:else if cluster.kind === 'emulated'}
							<CpuIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						{:else if cluster.kind === 'log-analytics'}
							<CloudCogIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						{:else}
							<ServerIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						{/if}
						<div class="min-w-0 flex-1">
							<div class="flex min-w-0 items-center gap-2">
								<p class="truncate text-sm font-medium" title={cluster.name}>{cluster.name}</p>
								{#if cluster.kind === 'emulated'}
									<EmulatedStorageBadge
										storage={cluster.emulatedStorage}
										class="h-4 px-1.5 text-[10px]"
									/>
								{/if}
								{#if cluster.id === selectedClusterId}
									<span class="shrink-0 text-xs text-muted-foreground">Current</span>
								{/if}
							</div>
							{#if cluster.kind !== 'mock' && cluster.kind !== 'emulated'}
								<p class="truncate text-xs text-muted-foreground" title={cluster.url}>
									{cluster.url}
								</p>
							{/if}
							{#if cluster.description}
								<p class="mt-1 line-clamp-2 text-xs text-muted-foreground">
									{cluster.description}
								</p>
							{/if}
						</div>

						<div class="flex shrink-0 items-center gap-1">
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label={`Edit ${cluster.name}`}
								title={`Edit ${cluster.name}`}
								onclick={() => (editingCluster = cluster)}
							>
								<PencilIcon />
							</Button>
							<Button
								variant="ghost"
								size="icon-sm"
								class="text-destructive hover:text-destructive"
								aria-label={`Remove ${cluster.name}`}
								title={`Remove ${cluster.name}`}
								onclick={() => selectAction(() => onremove?.(cluster))}
							>
								<Trash2Icon />
							</Button>
						</div>
					</div>
				{:else}
					<p class="py-8 text-center text-sm text-muted-foreground">
						No browser-local clusters have been added.
					</p>
				{/each}
			</div>
		{/if}

		{#if !editingCluster}
			<Dialog.Footer class="border-t p-4">
				<Button variant="outline" onclick={() => (open = false)}>Done</Button>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
