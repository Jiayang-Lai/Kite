<script lang="ts">
	import BookmarkIcon from '@lucide/svelte/icons/bookmark';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import FileCode2Icon from '@lucide/svelte/icons/file-code-2';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { Collapsible } from 'bits-ui';

	import SidebarRowOverflowMenu from '#lib/components/shared/sidebar-row-overflow-menu.svelte';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import type { ExplorerQuery } from './cluster-explorer-types';

	const MAX_VISIBLE_SAVED_QUERIES = 3;

	type SavedQueriesNavProps = {
		queries?: ExplorerQuery[];
		filter?: string;
		open?: boolean;
		onopenchange?: (open: boolean) => void;
		onselect?: (query: ExplorerQuery) => void;
		delete?: (query: ExplorerQuery) => void;
	};

	let {
		queries = [],
		filter = '',
		open = false,
		onopenchange,
		onselect,
		delete: ondelete
	}: SavedQueriesNavProps = $props();
	const sidebar = Sidebar.useSidebar();
	const isCollapsedDesktop = $derived(sidebar.state === 'collapsed' && !sidebar.isMobile);
	const filteredQueries = $derived(
		queries.filter((query) =>
			`${query.name} ${query.database}`.toLowerCase().includes(filter.trim().toLowerCase())
		)
	);
	const visibleQueries = $derived(filteredQueries.slice(0, MAX_VISIBLE_SAVED_QUERIES));
	const hasMoreQueries = $derived(filteredQueries.length > MAX_VISIBLE_SAVED_QUERIES);

	function getQueryPreview(query: ExplorerQuery) {
		return query.query.replace(/\s+/g, ' ').trim().slice(0, 50) || query.name;
	}
</script>

<Collapsible.Root {open} onOpenChange={onopenchange} class="group/collapsible">
	<Sidebar.Menu>
		<Sidebar.MenuItem>
			{#if isCollapsedDesktop}
				<Sidebar.MenuButton tooltipContent="Saved queries">
					{#snippet child({ props })}
						<a {...props} href="/explorer/query/saved">
							<BookmarkIcon />
							<span>Saved queries</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			{:else}
				<Collapsible.Trigger>
					{#snippet child({ props })}
						<Sidebar.MenuButton {...props} tooltipContent="Saved queries">
							<BookmarkIcon />
							<span>Saved queries</span>
							<ChevronRightIcon
								class="ms-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
							/>
						</Sidebar.MenuButton>
					{/snippet}
				</Collapsible.Trigger>
			{/if}
		</Sidebar.MenuItem>
	</Sidebar.Menu>

	<Collapsible.Content class="group-data-[collapsible=icon]:hidden">
		<Sidebar.MenuSub>
			{#each visibleQueries as query (query.id ?? `${query.database}:${query.name}`)}
				<Sidebar.MenuSubItem>
					<button
						type="button"
						class={`flex h-10 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-sidebar-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring ${query.id ? 'pr-8' : ''}`}
						onclick={() => onselect?.(query)}
						title={getQueryPreview(query)}
					>
						<FileCode2Icon class="size-4 shrink-0 text-muted-foreground" />
						<span class="min-w-0">
							<span class="block truncate text-xs">{query.name}</span>
							<span class="block truncate text-[10px] text-muted-foreground">{query.database}</span>
						</span>
					</button>
					{#if query.id}
						<SidebarRowOverflowMenu
							label={query.name}
							header="Actions"
							actions={[
								{
									id: 'load-to-tab',
									label: 'Load to tab',
									icon: FileCode2Icon,
									onSelect: () => onselect?.(query)
								},
								{
									id: 'delete',
									label: 'Delete',
									icon: Trash2Icon,
									variant: 'destructive',
									onSelect: () => ondelete?.(query)
								}
							]}
						/>
					{/if}
				</Sidebar.MenuSubItem>
			{:else}
				<p class="px-2 py-3 text-xs text-muted-foreground">No saved queries found.</p>
			{/each}
			{#if hasMoreQueries}
				<Sidebar.MenuSubItem>
					<Sidebar.MenuSubButton href="/explorer/query/saved">
						<EllipsisIcon />
						<span>More</span>
					</Sidebar.MenuSubButton>
				</Sidebar.MenuSubItem>
			{/if}
		</Sidebar.MenuSub>
	</Collapsible.Content>
</Collapsible.Root>
