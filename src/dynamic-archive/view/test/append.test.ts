/**
 * "Load more" that appends: which page a link asks for, the only-page URL,
 * and the page the router renders.
 */
import { composePage, onlyPageUrl, pageOf } from '../append';

const PREFIX = 'dynamic-archive-more';

/**
 * A page as the server sends it: one archive with its posts, optionally the
 * only-page marker, and the router's server state.
 *
 * @param posts   The posts' HTML.
 * @param marker  The marker after the block, or an empty string.
 * @param request The URL the server was asked for.
 * @return The HTML.
 */
const serverPage = (
	posts: string,
	marker: string,
	request = 'http://x/load-more/?dynamic-archive-more-archive-paged=3&dynamic-archive-more-archive-only-page=1'
): string =>
	`<!doctype html><html><head><title>Load more</title></head><body>` +
	`<div data-wp-interactive="jcore/dynamic-archive" data-wp-router-region="dynamic-archive-more">` +
	`<div class="wp-block-jcore-dynamic-archive-posts__inner columns-3">${ posts }</div>` +
	`<a class="wp-block-jcore-dynamic-archive-posts__load_more" href="/load-more/?dynamic-archive-more-archive-paged=4">Load more</a>` +
	`</div>${ marker }` +
	`<script type="application/json" id="wp-script-module-data-@wordpress/interactivity">` +
	JSON.stringify( {
		state: {
			'jcore/dynamic-archive': { prefix: PREFIX },
			'core/router': { url: request },
		},
	} ) +
	`</script></body></html>`;

const MARKER =
	'<template data-jcore-dynamic-archive-only-page="more" data-page="3"></template>';

const ARGS = {
	blockId: 'more',
	regionId: 'dynamic-archive-more',
	page: 3,
	href: 'http://x/load-more/?dynamic-archive-more-archive-paged=3',
	shown: '<article data-post-id="1"></article><article data-post-id="2"></article>',
};

/**
 * The parts of a composed page the tests look at.
 *
 * @param html The page.
 * @return The post ids, markers left and the router URL.
 */
const summary = ( html: string ) => {
	const dom = new window.DOMParser().parseFromString( html, 'text/html' );
	return {
		posts: Array.from(
			dom.querySelectorAll(
				'.wp-block-jcore-dynamic-archive-posts__inner > *'
			)
		).map( ( element ) => element.getAttribute( 'data-post-id' ) ),
		markers: dom.querySelectorAll( 'template' ).length,
		routerUrl: JSON.parse(
			dom.getElementById(
				'wp-script-module-data-@wordpress/interactivity'
			)!.textContent!
		).state[ 'core/router' ].url,
	};
};

describe( 'pageOf', () => {
	it( 'reads the page of the block', () => {
		expect(
			[
				'/load-more/?dynamic-archive-more-archive-paged=3',
				'http://x/load-more/?a=1&dynamic-archive-more-archive-paged=12#top',
				'/load-more/?dynamic-archive-other-archive-paged=3',
				'/load-more/',
				'/load-more/?dynamic-archive-more-archive-paged=0',
				'/load-more/?dynamic-archive-more-archive-paged=2.5',
				'/load-more/?dynamic-archive-more-archive-paged=abc',
			].map( ( href ) => pageOf( href, PREFIX ) )
		).toMatchInlineSnapshot( `
[
  3,
  12,
  null,
  null,
  null,
  null,
  null,
]
` );
	} );
} );

describe( 'onlyPageUrl', () => {
	it( 'adds the parameter at the end and keeps the rest of the URL as it is', () => {
		expect(
			[
				'http://x/load-more/?dynamic-archive-more-archive-paged=3',
				'http://x/load-more/?dynamic-archive-more-taxonomy[post_tag][0]=21&dynamic-archive-more-archive-paged=2#posts',
				'http://x/load-more/?dynamic-archive-more-taxonomy%5Bpost_tag%5D%5B0%5D=21&dynamic-archive-more-archive-paged=2',
				'http://x/load-more/',
				'http://x/load-more/?',
			].map( ( href ) => onlyPageUrl( href, PREFIX ) )
		).toMatchInlineSnapshot( `
[
  "http://x/load-more/?dynamic-archive-more-archive-paged=3&dynamic-archive-more-archive-only-page=1",
  "http://x/load-more/?dynamic-archive-more-taxonomy[post_tag][0]=21&dynamic-archive-more-archive-paged=2&dynamic-archive-more-archive-only-page=1",
  "http://x/load-more/?dynamic-archive-more-taxonomy%5Bpost_tag%5D%5B0%5D=21&dynamic-archive-more-archive-paged=2&dynamic-archive-more-archive-only-page=1",
  "http://x/load-more/?dynamic-archive-more-archive-only-page=1",
  "http://x/load-more/?dynamic-archive-more-archive-only-page=1",
]
` );
	} );
} );

describe( 'composePage', () => {
	it( 'puts the posts shown in front of the page, drops the marker and points the router at the page URL', () => {
		const composed = composePage( {
			...ARGS,
			html: serverPage( '<article data-post-id="3"></article>', MARKER ),
		} );
		expect( composed.kind ).toBe( 'append' );
		expect( composed.kind === 'append' ? summary( composed.html ) : null )
			.toMatchInlineSnapshot( `
{
  "markers": 0,
  "posts": [
    "1",
    "2",
    "3",
  ],
  "routerUrl": "http://x/load-more/?dynamic-archive-more-archive-paged=3",
}
` );
	} );

	it( 'uses a response without the marker as the full list', () => {
		const composed = composePage( {
			...ARGS,
			html: serverPage(
				'<article data-post-id="1"></article><article data-post-id="2"></article><article data-post-id="3"></article>',
				''
			),
		} );
		expect( composed.kind ).toBe( 'full' );
		expect( composed.kind === 'full' ? summary( composed.html ) : null )
			.toMatchInlineSnapshot( `
{
  "markers": 0,
  "posts": [
    "1",
    "2",
    "3",
  ],
  "routerUrl": "http://x/load-more/?dynamic-archive-more-archive-paged=3",
}
` );
	} );

	it( "ignores another archive's marker", () => {
		expect(
			composePage( {
				...ARGS,
				html: serverPage(
					'<article data-post-id="3"></article>',
					'<template data-jcore-dynamic-archive-only-page="other" data-page="3"></template>'
				),
			} ).kind
		).toBe( 'full' );
	} );

	it( 'navigates when the page or the posts element does not match', () => {
		expect(
			[
				composePage( {
					...ARGS,
					html: serverPage(
						'',
						'<template data-jcore-dynamic-archive-only-page="more" data-page="2"></template>'
					),
				} ),
				composePage( {
					...ARGS,
					regionId: 'something-else',
					html: serverPage( '', MARKER ),
				} ),
				composePage( {
					...ARGS,
					html: serverPage( '', MARKER ).replace(
						'wp-block-jcore-dynamic-archive-posts__inner',
						'theme-posts'
					),
				} ),
			].map( ( composed ) => composed.kind )
		).toMatchInlineSnapshot( `
[
  "navigate",
  "navigate",
  "navigate",
]
` );
	} );
} );
