/**
 * Navigation and prefetching through the Interactivity API router, with the
 * block's loading flags.
 *
 * The router is imported on first use, as before, so pages that never filter
 * never load it. The actions set `context.isLoading` and
 * `context.isPrefetching` around each call, because themes' templates bind to
 * them.
 */
import type { ArchiveContext } from './types';

type Router = typeof import('@wordpress/interactivity-router');

/**
 * Loads the router.
 *
 * @return The router module.
 */
const loadRouter = (): Promise< Router > =>
	import( '@wordpress/interactivity-router' );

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
	yield actions.navigate( url );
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
	await actions.navigate( url );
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
