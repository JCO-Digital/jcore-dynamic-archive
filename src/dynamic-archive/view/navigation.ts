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
	context.isLoading = true;
	const { actions } = await loadRouter();
	await actions.navigate( url, navigateOptions( context ) );
	context.isLoading = false;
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
