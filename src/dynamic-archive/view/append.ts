/**
 * "Load more" that appends: the server renders the posts of the next page only
 * (`…-archive-only-page=1`), and the front end puts the posts it already shows
 * in front of them. The router then renders that page as if the server had
 * sent the full list for the page's normal URL, which stays the URL in the
 * address bar, in the router's cache and in the history. A reload, a shared
 * link or a page the router no longer caches gets the full list from the
 * server, as before.
 *
 * Pure apart from DOMParser, so the rules have unit tests.
 */
import { buildParamName } from './url-state';

/** The class of the element that holds the posts, in `archive.twig`. */
export const POSTS_SELECTOR = '.wp-block-jcore-dynamic-archive-posts__inner';

/** The marker the server prints after a block that holds one page only. */
const MARKER_ATTRIBUTE = 'data-jcore-dynamic-archive-only-page';

/**
 * The page number a link asks for, from its `…-archive-paged` parameter.
 *
 * @param href   The link.
 * @param prefix The block's parameter prefix.
 * @return The page, or null when the link names none.
 */
export const pageOf = ( href: string, prefix: string ): number | null => {
	let value: string | null;
	try {
		value = new URL( href, 'http://localhost' ).searchParams.get(
			buildParamName( prefix, 'archive-paged' )
		);
	} catch {
		return null;
	}
	const page = value === null ? NaN : Number( value );
	return Number.isInteger( page ) && page > 0 ? page : null;
};

/**
 * The URL that asks the server for the posts of a link's page only. The
 * link's own query string is kept exactly as it is; the parameter is added at
 * the end, and the hash dropped (the server never sees it).
 *
 * @param href   The link (absolute).
 * @param prefix The block's parameter prefix.
 * @return The URL.
 */
export const onlyPageUrl = ( href: string, prefix: string ): string => {
	const url = href.split( '#' )[ 0 ];
	const param = `${ encodeURIComponent(
		buildParamName( prefix, 'archive-only-page' )
	) }=1`;
	if ( ! url.includes( '?' ) ) {
		return `${ url }?${ param }`;
	}
	return url.endsWith( '?' ) || url.endsWith( '&' )
		? `${ url }${ param }`
		: `${ url }&${ param }`;
};

/** What to do with the server's response for one page. */
export type Composed =
	/** The posts shown, then the page's: hand `html` to the router. */
	| { kind: 'append'; html: string }
	/**
	 * The server sent the full list (it could not append this page): hand
	 * `html` to the router as it is.
	 */
	| { kind: 'full'; html: string }
	/** Something does not match: navigate to the link the normal way. */
	| { kind: 'navigate' };

/** What composePage() needs to know. */
export interface ComposeArgs {
	/** The server's response for the only-page URL. */
	html: string;
	/** The block's instance id (`context.blockId`). */
	blockId: string;
	/** The block's router region id, `data-wp-router-region`. */
	regionId: string;
	/** The page that was asked for. */
	page: number;
	/** The page's normal URL: the router's URL from now on. */
	href: string;
	/** The posts shown now: the HTML inside the block's posts element. */
	shown: string;
}

/**
 * Builds the page the router renders after "load more".
 *
 * @param args See ComposeArgs.
 * @return What to do, see Composed.
 */
export const composePage = ( args: ComposeArgs ): Composed => {
	const dom = new window.DOMParser().parseFromString(
		args.html,
		'text/html'
	);
	const markers = Array.from(
		dom.querySelectorAll( `template[${ MARKER_ATTRIBUTE }]` )
	);
	const marker = markers.find(
		( element ) => element.getAttribute( MARKER_ATTRIBUTE ) === args.blockId
	);
	markers.forEach( ( element ) => element.remove() );
	pointRouterAt( dom, args.href );
	const html = `<!doctype html>${ dom.documentElement.outerHTML }`;

	if ( ! marker ) {
		return { kind: 'full', html };
	}
	if ( Number( marker.getAttribute( 'data-page' ) ) !== args.page ) {
		return { kind: 'navigate' };
	}
	const region = Array.from(
		dom.querySelectorAll( '[data-wp-router-region]' )
	).find(
		( element ) =>
			element.getAttribute( 'data-wp-router-region' ) === args.regionId
	);
	const posts = region?.querySelector( POSTS_SELECTOR );
	if ( ! posts ) {
		return { kind: 'navigate' };
	}
	posts.insertAdjacentHTML( 'afterbegin', args.shown );

	return {
		kind: 'append',
		html: `<!doctype html>${ dom.documentElement.outerHTML }`,
	};
};

/**
 * Sets the URL WordPress prints in the router's server state (`core/router`
 * `url`, the only-page URL the server was asked for) to the page's normal URL.
 *
 * @param dom  The parsed page.
 * @param href The page's normal URL.
 */
const pointRouterAt = ( dom: Document, href: string ): void => {
	const script = dom.getElementById(
		'wp-script-module-data-@wordpress/interactivity'
	);
	if ( ! script?.textContent ) {
		return;
	}
	try {
		const data = JSON.parse( script.textContent );
		const router = data?.state?.[ 'core/router' ];
		if ( router && typeof router.url === 'string' ) {
			router.url = href;
			script.textContent = JSON.stringify( data );
		}
	} catch {
		// Leave data the router cannot read either as it is.
	}
};
