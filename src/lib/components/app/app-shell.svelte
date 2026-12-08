<script lang="ts">
	import type { Snippet } from 'svelte';

	import { getAppShellState } from '#lib/app/app-shell-state.svelte.js';
	import AppSettingsMenu from '#lib/components/app/app-settings-menu.svelte';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';

	type AppShellProps = {
		sidebarHeader?: Snippet;
		sidebarContent?: Snippet;
		children: Snippet;
	};

	let { sidebarHeader, sidebarContent, children }: AppShellProps = $props();
	const appShellState = getAppShellState();
</script>

<Sidebar.Provider bind:open={appShellState.sidebarOpen} class="h-dvh min-h-0 bg-muted/30">
	<Sidebar.Root collapsible="icon">
		<Sidebar.Header class="shrink-0 px-2 pt-2 pb-1">
			{@render sidebarHeader?.()}
		</Sidebar.Header>

		{@render sidebarContent?.()}

		<Sidebar.Footer>
			<AppSettingsMenu />
		</Sidebar.Footer>
		<Sidebar.Rail />
	</Sidebar.Root>

	<Sidebar.Inset class="min-h-0 overflow-hidden bg-muted/30">
		{@render children()}
	</Sidebar.Inset>
</Sidebar.Provider>
