/**
 * Navigation and prefetching through the Interactivity API router, with the
 * block's loading flags.
 *
 * The router is imported on first use, as before, so pages that never filter
 * never load it. The actions set `context.isLoading` and
 * `context.isPrefetching` around each call, because themes' templates bind to
 * them.
 *
 * WordPress 7.2's router also reports its own state on the `core/router`
 * store: `state.navigating` while a client-side navigation runs, and
 * `state.initiator`, the router region that started it. Both stay undefined
 * until the first navigation, and on 7.0 and 7.1, which do not have them.
 * Every navigation names this block's region as its initiator, so
 * `isLoadingFor()` can tell this block's navigations from others.
 */
import { store } from '@wordpress/interactivity';
import { composePage, onlyPageUrl, pageOf, POSTS_SELECTOR } from './append';
import type { ArchiveContext } from './types';

type Router = typeof import('@wordpress/interactivity-router');
/** The router's navigate options; the bundled 7.0 types lack `initiator`. */
type NavigateOptions = Parameters< Router[ 'actions' ][ 'navigate' ] >[ 1 ];

/** What the 7.2 router reports; absent on 7.0 and 7.1. */
interface RouterNavigationState {
	navigating?: unknown;
	initiator?: unknown;
}

/**
 * Loads the router.
 *
 * @return The router module.
 */
const loadRouter = (): Promise< Router > =>
	import( '@wordpress/interactivity-router' );

/**
 * The router region id of a block, as archive.twig prints it in
 * `data-wp-router-region`, used as the initiator of its navigations.
 *
 * @param context The block's context.
 * @return The region id, or undefined when the context has no block id.
 */
export const regionOf = ( context: ArchiveContext ): string | undefined =>
	context.blockId === undefined || context.blockId === null
		? undefined
		: `dynamic-archive-${ context.blockId }`;

/**
 * The router's navigation state. Reading it before the router has loaded is
 * fine: the store's properties read as undefined until the router sets them.
 *
 * @return The `core/router` state.
 */
const routerState = (): RouterNavigationState =>
	store< { state: RouterNavigationState } >( 'core/router' ).state ?? {};

/**
 * Whether a block is loading: a navigation it started is running.
 *
 * True when the block's own flag is set (every WordPress version), or when
 * the router reports a navigation whose initiator is this block's region
 * (WordPress 7.2 and later). The router's report also covers the time after
 * an earlier navigation of the block was abandoned for a newer one, when the
 * earlier action has already cleared the flag.
 *
 * @param context The block's context.
 * @return True while loading.
 */
export const isLoadingFor = ( context: ArchiveContext ): boolean => {
	if ( context.isLoading ) {
		return true;
	}
	const region = regionOf( context );
	if ( region === undefined ) {
		return false;
	}
	const router = routerState();
	return !! router.navigating && router.initiator === region;
};

/**
 * The options of a navigation started by a block. `initiator` is read by the
 * 7.2 router and ignored by older ones; without it, a navigation started
 * after an await (the search) would have no initiator.
 *
 * @param context The block's context.
 * @return The options.
 */
const navigateOptions = (
	context: ArchiveContext
): NavigateOptions | undefined => {
	const initiator = regionOf( context );
	return initiator === undefined
		? undefined
		: ( { initiator } as unknown as NavigateOptions );
};

/**
 * Navigates to a URL, flagging the block as loading meanwhile. For generator
 * actions: `yield* navigate( context, url )`.
 *
 * @param context The block's context.
 * @param url     The URL.
 * @yield The router's promises, for the Interactivity API to resolve.
 */
export function* navigate(
	context: ArchiveContext,
	url: string
): Generator< Promise< unknown >, void, any > {
	latestNavigation++;
	context.isLoading = true;
	const { actions }: Router = yield loadRouter();
	yield actions.navigate( url, navigateOptions( context ) );
	context.isLoading = false;
}

/**
 * Navigates to a URL from an async function (the search timer).
 *
 * @param context The block's context.
 * @param url     The URL.
 */
export async function navigateAsync(
	context: ArchiveContext,
	url: string
): Promise< void > {
	latestNavigation++;
	context.isLoading = true;
	const { actions } = await loadRouter();
	await actions.navigate( url, navigateOptions( context ) );
	context.isLoading = false;
}

/**
 * Counts the navigations the blocks start. "Load more" waits for its page
 * before it calls the router, so it checks that no navigation started
 * meanwhile: the newer one wins, as it would in the router.
 */
let latestNavigation = 0;

/**
 * Responses of only-page URLs, prefetched or being fetched. An entry is used
 * once.
 */
const onlyPageResponses = new Map< string, Promise< string | null > >();

/**
 * Fetches an only-page URL once, as the router fetches pages: a 200 response
 * of type text/html, or null.
 *
 * @param url The URL.
 * @return The HTML, or null.
 */
const fetchOnlyPage = ( url: string ): Promise< string | null > => {
	let response = onlyPageResponses.get( url );
	if ( ! response ) {
		response = window
			.fetch( url )
			.then( ( res ) =>
				res.status === 200 &&
				( res.headers.get( 'content-type' ) ?? '' ).includes(
					'text/html'
				)
					? res.text()
					: null
			)
			.catch( () => null );
		onlyPageResponses.set( url, response );
	}
	return response;
};

/**
 * The block's router region, when "load more" can append to it: the region
 * of `archive.twig` (or an override that keeps its id), around the link, with
 * the posts element inside.
 *
 * @param context The block's context.
 * @param link    The "load more" link.
 * @return The region element, or null.
 */
const appendableRegion = (
	context: ArchiveContext,
	link: Element
): Element | null => {
	const regionId = regionOf( context );
	const region = link.closest( '[data-wp-router-region]' );
	return regionId !== undefined &&
		region?.getAttribute( 'data-wp-router-region' ) === regionId &&
		region.querySelector( POSTS_SELECTOR )
		? region
		: null;
};

/**
 * What appending a link's page needs, or null when the link is not the next
 * page of a block that can append.
 *
 * @param context The block's context.
 * @param prefix  The block's parameter prefix.
 * @param link    The link.
 * @return The page, the region and the only-page URL.
 */
const appendTarget = (
	context: ArchiveContext,
	prefix: string,
	link: HTMLAnchorElement
): { page: number; region: Element; url: string } | null => {
	const page = pageOf( link.href, prefix );
	const region = appendableRegion( context, link );
	if (
		! context.isInfiniteScroll ||
		page === null ||
		page !== Number( context.currentPage ) + 1 ||
		! region
	) {
		return null;
	}
	return { page, region, url: onlyPageUrl( link.href, prefix ) };
};

/**
 * "Load more": fetches the posts of the link's page only and appends them to
 * the posts shown, through the router (see append.ts). Falls back to
 * navigate() for any other link, and when the page cannot be appended.
 *
 * @param context The block's context.
 * @param prefix  The block's parameter prefix.
 * @param link    The clicked link.
 * @yield The fetch and the router's promises.
 */
export function* loadMore(
	context: ArchiveContext,
	prefix: string,
	link: HTMLAnchorElement
): Generator< Promise< unknown >, void, any > {
	const href = link.href;
	const target = appendTarget( context, prefix, link );
	if ( ! target ) {
		yield* navigate( context, href );
		return;
	}
	const ticket = ++latestNavigation;
	context.isLoading = true;
	const [ html, { actions } ]: [ string | null, Router ] = yield Promise.all(
		[ fetchOnlyPage( target.url ), loadRouter() ]
	);
	onlyPageResponses.delete( target.url );
	if ( ticket !== latestNavigation ) {
		// A newer navigation started while the page loaded.
		context.isLoading = false;
		return;
	}

	const region = appendableRegion( context, link );
	const composed =
		html !== null &&
		region &&
		target.page === Number( context.currentPage ) + 1
			? composePage( {
					html,
					blockId: String( context.blockId ),
					regionId: region.getAttribute( 'data-wp-router-region' )!,
					page: target.page,
					href,
					shown: region.querySelector( POSTS_SELECTOR )!.innerHTML,
			  } )
			: ( { kind: 'navigate' } as const );

	yield composed.kind === 'navigate'
		? actions.navigate( href, navigateOptions( context ) )
		: actions.navigate( href, {
				...navigateOptions( context ),
				html: composed.html,
				force: true,
		  } as NavigateOptions );
	context.isLoading = false;
}

/**
 * Prefetches what loadMore() will fetch for a link: the posts of its page
 * only, or for any other link the page itself.
 *
 * @param context The block's context.
 * @param prefix  The block's parameter prefix.
 * @param link    The link.
 * @yield The fetch, or the router's promises.
 */
export function* prefetchMore(
	context: ArchiveContext,
	prefix: string,
	link: HTMLAnchorElement
): Generator< Promise< unknown >, void, any > {
	const target = appendTarget( context, prefix, link );
	if ( ! target ) {
		yield* prefetch( context, link.href );
		return;
	}
	context.isPrefetching = true;
	yield fetchOnlyPage( target.url );
	context.isPrefetching = false;
}

/**
 * Prefetches a URL, flagging the block as prefetching meanwhile.
 *
 * @param context The block's context.
 * @param url     The URL.
 * @yield The router's promises, for the Interactivity API to resolve.
 */
export function* prefetch(
	context: ArchiveContext,
	url: string
): Generator< Promise< unknown >, void, any > {
	context.isPrefetching = true;
	const { actions }: Router = yield loadRouter();
	yield actions.prefetch( url );
	context.isPrefetching = false;
}
