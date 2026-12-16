<script lang="ts">
	import { onMount, afterUpdate } from 'svelte';
	import { page } from '$app/stores';
	import { browser } from '$app/environment';
	import { CONFIG } from '$lib/config';
	import { NAVIGATION_ITEMS } from '$lib/navItems';
	import { pageNavItems } from '$lib/stores/navigation';
	import { theme } from '$lib/stores/theme';
	import ThemePicker from '$lib/components/ThemePicker.svelte';
	import Banner from './banner.svelte';
	import NavItem from './NavItem.svelte';
	import MobileMenu from './MobileMenu.svelte';
	import type { NavItem as NavItemType } from '$lib/stores/navigation';

	// Navbar state
	let scrollY = 0;
	let isScrolled = false;
	let isNavHovering = false;
	let hasNavSurface = false;
	let isMobileMenuOpen = false;
	let activeDropdown: string | null = null;
	// Measured height of the fixed header (banner + navbar); drives the spacer and mobile menu offset.
	let headerHeight = 0;
	
	// Keep header height fixed so scrolling does not shift the page.
	let navbarHeight = '4rem'; // Default height
	
	// Update navbar appearance based on scroll position and navigation focus.
	$: {
		isScrolled = scrollY > 20;
		navbarHeight = '4rem';
		hasNavSurface = isScrolled || isNavHovering || activeDropdown !== null;
	}
	
	// Handle scroll events
	function handleScroll() {
		scrollY = window.scrollY;
	}
	
	// Set active dropdown
	function setActiveDropdown(label: string | null) {
		activeDropdown = label;
	}
	
	// Toggle mobile menu
	function toggleMobileMenu() {
		isMobileMenuOpen = !isMobileMenuOpen;
		if (browser) {
			if (isMobileMenuOpen) {
				document.body.style.overflow = 'hidden';
			} else {
				document.body.style.overflow = '';
			}
		}
	}
	
	// Close mobile menu on navigation
	$: if ($page) {
		isMobileMenuOpen = false;
		if (browser) {
			document.body.style.overflow = '';
		}
	}
	
	// Set up scroll listener
	onMount(() => {
		if (browser) {
			window.addEventListener('scroll', handleScroll, { passive: true });
			handleScroll(); // Initial check
			
			return () => {
				window.removeEventListener('scroll', handleScroll);
			};
		}
	});
	
	// Update CSS variables when they change
	afterUpdate(() => {
		if (browser) {
			document.documentElement.style.setProperty('--navbar-height', navbarHeight);
			document.documentElement.style.setProperty('--header-height', headerHeight ? `${headerHeight}px` : navbarHeight);
		}
	});
	
	// Convert readonly navigation items to mutable type for NavItem component
	const navItems: NavItemType[] = NAVIGATION_ITEMS.map(item => {
		if ('dropdownItems' in item) {
			return {
				...item,
				dropdownItems: [...item.dropdownItems]
			};
		}
		return item;
	});
</script>

<style>
	:global(:root) {
		--navbar-height: 4rem;
	}
	
	.navbar-container {
		height: var(--navbar-height);
		transition: background-color 160ms ease, border-color 160ms ease;
	}
	.site-brand { gap: 10px; min-height: 44px; color: var(--maia-ink); }
	.site-brand-mark {
		flex: none; width: 32px; height: 21px; background: var(--maia-accent);
		-webkit-mask: url(/images/brand/maia-mark.svg) center / contain no-repeat;
		mask: url(/images/brand/maia-mark.svg) center / contain no-repeat;
	}
	.site-brand-name { font-size: 16px; line-height: 1.15; white-space: nowrap; }
	/* Phones: the capitals run wide, so the name tightens to keep the menu button in view. */
	@media (max-width: 480px) {
		.site-brand { gap: 8px; margin-right: 10px; }
		.site-brand-mark { width: 26px; height: 17px; }
		.site-brand-name { font-size: 12.5px; letter-spacing: 0.04em !important; }
	}
	@media (max-width: 340px) { .site-brand-name { display: none; } }
</style>

<div
	class="fixed top-0 left-0 right-0 z-50 w-full"
	bind:clientHeight={headerHeight}
	style="--header-height: {headerHeight ? `${headerHeight}px` : 'var(--navbar-height)'}"
>
	{#if CONFIG.banner.visible}
		<Banner />
	{/if}
	
	<header 
		class="navbar-container w-full border-b backdrop-blur-sm"
		class:maia-nav-surface={hasNavSurface}
	>
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full">
			<div class="flex items-center justify-between h-full">
				<!-- Logo -->
				<div class="flex-shrink-0 flex items-center">
					<!-- The mark in the accent colour with the name set beside it, as in the portal's sidebar. -->
					<a href="/" class="site-brand flex items-center" aria-label="MIT AI Alignment home">
						<span class="site-brand-mark" aria-hidden="true"></span>
						<span class="site-brand-name">MIT AI Alignment</span>
					</a>
				</div>
				
				<!-- Desktop Navigation -->
				<nav
					class="hidden xl:flex items-center space-x-1"
					on:mouseenter={() => (isNavHovering = true)}
					on:mouseleave={() => (isNavHovering = false)}
				>
					{#each navItems as item}
						<NavItem 
							{item} 
							{activeDropdown} 
							{setActiveDropdown} 
						/>
					{/each}
					
					<!-- Dynamic page-specific dropdown items -->
					{#if $pageNavItems.length > 0}
						<div 
							class="relative group"
							role="button"
							tabindex="0"
							on:mouseenter={() => setActiveDropdown('page')}
							on:mouseleave={() => setActiveDropdown(null)}
						>
							
							{#if activeDropdown === 'page'}
								<div
							class="maia-nav-dropdown absolute top-full right-0 rounded-md py-1 min-w-[200px] border backdrop-blur-sm"
									role="menu"
									tabindex="0"
									on:mouseleave={() => setActiveDropdown(null)}
								>
									{#each $pageNavItems as item}
										<a
											href={item.href}
										class="block px-4 py-2 transition-colors duration-200"
										>
											{item.label}
										</a>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
					
				</nav>
				
				<!-- Theme and mobile navigation controls -->
				<div class="flex items-center gap-2">
					<a
						href="/portal/"
						class="inline-flex h-11 items-center px-2 text-sm font-semibold rounded-md whitespace-nowrap text-maia-950 dark:text-maia-100 hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-maia-500"
					>Member login</a>
					<!-- Dark, light or follow the device; in the phone menu instead on small screens. -->
					<div class="hidden sm:block"><ThemePicker /></div>
				<button
					type="button"
					class="inline-flex xl:hidden h-11 w-11 shrink-0 items-center justify-center leading-none p-2 rounded-md text-maia-950 dark:text-maia-100
							hover:text-maia-800 dark:hover:text-maia-400 hover:bg-maia-50 dark:hover:bg-maia-950/30
							focus:outline-none focus:ring-2 focus:ring-inset focus:ring-maia-500"
						aria-expanded={isMobileMenuOpen}
						on:click={toggleMobileMenu}
					>
						<span class="sr-only">{isMobileMenuOpen ? 'Close menu' : 'Open menu'}</span>
						<svg class="block h-6 w-6 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
							{#if isMobileMenuOpen}
								<path d="M6 6l12 12M18 6L6 18" />
							{:else}
								<path d="M4 6h16M4 12h16M4 18h16" />
							{/if}
						</svg>
					</button>
				</div>
			</div>
		</div>
	</header>
	
	<!-- Mobile Menu -->
	<MobileMenu isOpen={isMobileMenuOpen} {activeDropdown} {navItems} />
</div>

<!-- Spacer to prevent content from being hidden under the navbar -->
<div style="height: {headerHeight ? `${headerHeight}px` : 'var(--navbar-height)'}"></div>
{#if CONFIG.banner.visible && !headerHeight}
	<!-- Server-side fallback until the header has been measured -->
	<div class="h-12"></div>
{/if}
