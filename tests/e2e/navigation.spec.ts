import type { Page } from '@playwright/test';
import { test, expect, open, region, navigateBy, param, labelFor } from './support/archive';
import { normalize } from './support/expect';

/*
 * Navigation equals server render: after a client-side click, the region the router updated must
 * equal the server-rendered HTML for the resulting URL. No stored expectation; this catches
 * client/server drift directly.
 *
 * Both sides go through one serializer, run in the browser: the live region after the router
 * navigation, and the same region parsed (not hydrated) from a fresh server response for the
 * URL the browser ended up on. Form state is read from properties (checked, selected, value),
 * because the router patches properties, not the checked/selected/value attributes; the
 * origin is normalized as in the render snapshots.
 *
 * The URLs the client produced are recorded as a snapshot too, because the URL format is part
 * of the public contract (docs/design.md section 3).
 */

/**
 * Serializes an element tree: tag, sorted attributes (minus form-state attributes), live form
 * state, and trimmed text. Runs in the browser, so it must be self-contained.
 */
function serializeRegion( { html, selector }: { html: string | null; selector: string } ): string {
	const root = html === null ? document.querySelector( selector ) : new DOMParser().parseFromString( html, 'text/html' ).querySelector( selector );
	if ( ! root ) {
		return `missing ${ selector }`;
	}
	const lines: string[] = [];
	const walk = ( node: Node, depth: number ) => {
		const indent = '  '.repeat( depth );
		if ( node.nodeType === Node.TEXT_NODE ) {
			const text = ( node.textContent ?? '' ).replace( /\s+/g, ' ' ).trim();
			if ( text ) {
				lines.push( `${ indent }${ JSON.stringify( text ) }` );
			}
			return;
		}
		if ( node.nodeType !== Node.ELEMENT_NODE ) {
			return;
		}
		const element = node as Element;
		const attributes = Array.from( element.attributes )
			.filter( ( attribute ) => ! [ 'checked', 'selected', 'value' ].includes( attribute.name ) )
			.map( ( attribute ) =>
				attribute.name === 'class'
					? `class=${ JSON.stringify( attribute.value.split( /\s+/ ).filter( Boolean ).sort().join( ' ' ) ) }`
					: `${ attribute.name }=${ JSON.stringify( attribute.value ) }`
			)
			.sort();
		const state: string[] = [];
		if ( element instanceof HTMLInputElement ) {
			state.push( element.type === 'checkbox' || element.type === 'radio' ? `:checked=${ element.checked }` : `:value=${ JSON.stringify( element.value ) }` );
		} else if ( element instanceof HTMLSelectElement ) {
			state.push( `:value=${ JSON.stringify( element.value ) }` );
		} else if ( element instanceof HTMLOptionElement ) {
			state.push( `:selected=${ element.selected }`, `:value=${ JSON.stringify( element.value ) }` );
		}
		lines.push( `${ indent }<${ element.tagName.toLowerCase() } ${ [ ...attributes, ...state ].join( ' ' ) }>` );
		element.childNodes.forEach( ( child ) => walk( child, depth + 1 ) );
	};
	walk( root, 0 );
	return lines.join( '\n' );
}

async function expectRegionMatchesServer( page: Page, instanceId: string ): Promise< void > {
	const selector = `[data-wp-router-region="dynamic-archive-${ instanceId }"]`;
	const baseURL = new URL( page.url() ).origin;
	const url = page.url();
	const response = await page.request.get( url );
	expect( response.status() ).toBe( 200 );
	const server = normalize( await page.evaluate( serializeRegion, { html: await response.text(), selector } ), baseURL );
	// The pointer rests where the last click left it, and the control under it can start a
	// prefetch at any moment, which sets is-prefetching for as long as it runs. Poll until the
	// region is at rest instead of reading it once: the expected markup is unchanged.
	await expect
		.poll( async () => normalize( await page.evaluate( serializeRegion, { html: null, selector } ), baseURL ), {
			message: `router-updated region differs from the server render of ${ url }`,
		} )
		.toBe( server );
}

/**
 * The query string of the current URL, origin-free, for the URL-format snapshot.
 */
const currentQuery = ( page: Page ): string => decodeURIComponent( new URL( page.url() ).pathname + new URL( page.url() ).search );

interface Step {
	label: string;
	act: ( page: Page ) => Promise< unknown >;
	until: ( url: URL ) => boolean;
	settle?: number;
	after?: ( page: Page ) => Promise< unknown >;
}

const flows: { name: string; path: string; instanceId: string; steps: Step[] }[] = [
	{
		name: 'all-controls',
		path: '/all-controls/',
		instanceId: 'all',
		steps: [
			{ label: 'radio parent News', act: ( page ) => labelFor( region( page, 'all' ), 'taxonomy-all-category-10' ).click(), until: ( url ) => url.search.includes( 'category' ) },
			{ label: 'child checkbox Local news', act: ( page ) => labelFor( region( page, 'all' ), 'taxonomy-all-category-11' ).click(), until: ( url ) => url.search.includes( '=11' ) },
			{ label: 'checkbox tag Beta', act: ( page ) => labelFor( region( page, 'all' ), 'taxonomy-all-post_tag-21' ).click(), until: ( url ) => url.search.includes( 'post_tag' ) },
			{ label: 'radio Show all', act: ( page ) => labelFor( region( page, 'all' ), 'taxonomy-all-category-' ).click(), until: ( url ) => ! url.search.includes( '[category]' ) },
			{
				label: 'dropdown topic Engineering',
				act: ( page ) => region( page, 'all' ).locator( 'select.taxonomy-type-topic__dropdown' ).selectOption( '33' ),
				until: ( url ) => url.search.includes( 'topic' ),
			},
			{
				label: 'multiselect material Steel',
				act: async ( page ) => {
					await region( page, 'all' ).locator( '.jcore-multiselect__selection' ).click();
					await region( page, 'all' ).locator( '.jcore-multiselect__option[data-term="41"]' ).click();
				},
				// The dropdown stays open after a choice (local UI state the server cannot know);
				// close it the way a visitor does before comparing.
				after: ( page ) => region( page, 'all' ).locator( '.jcore-multiselect__selection' ).click(),
				until: ( url ) => url.search.includes( 'material' ),
			},
			{
				label: 'sort title ascending',
				act: ( page ) => region( page, 'all' ).locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'title-ASC' ),
				until: ( url ) => url.search.includes( 'sort=title-ASC' ),
			},
		],
	},
	{
		name: 'all-controls-pages',
		path: '/all-controls/',
		instanceId: 'all',
		steps: [
			{ label: 'page 3', act: ( page ) => region( page, 'all' ).locator( '[data-page="3"]' ).click(), until: ( url ) => url.search.includes( 'archive-paged=3' ) },
			{
				label: 'next page',
				act: ( page ) => region( page, 'all' ).locator( '.wp-block-jcore-dynamic-archive__pagination__link-next' ).click(),
				until: ( url ) => url.search.includes( 'archive-paged=4' ),
			},
			{
				label: 'sort tax:category descending',
				act: ( page ) => region( page, 'all' ).locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'tax:category-DESC' ),
				until: ( url ) => url.search.includes( 'tax:category-DESC' ),
			},
			{
				label: 'search',
				act: ( page ) => region( page, 'all' ).locator( '#dynamic-archive-all-search-input' ).pressSequentially( 'lighthouse' ),
				until: ( url ) => url.searchParams.get( param( 'all', 'search' ) ) === 'lighthouse',
				settle: 1500,
			},
		],
	},
	{
		name: 'load-more',
		path: '/load-more/',
		instanceId: 'more',
		steps: [
			{
				label: 'load more',
				act: ( page ) => region( page, 'more' ).locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ).click(),
				until: ( url ) => url.search.includes( 'archive-paged=2' ),
			},
			{ label: 'checkbox tag Gamma', act: ( page ) => labelFor( region( page, 'more' ), 'taxonomy-more-post_tag-22' ).click(), until: ( url ) => url.search.includes( 'post_tag' ) },
			{
				label: 'load more after the filter',
				act: ( page ) => region( page, 'more' ).locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ).click(),
				until: ( url ) => url.search.includes( 'archive-paged=3' ),
			},
		],
	},
	// Sticky posts on top: by date every later page is appended; by title page 3 comes back as
	// the full list (the stickies' order changes), pages 2 and 4 are appended.
	...[ '', '?dynamic-archive-stickymore-sort=title-ASC' ].map( ( query ) => ( {
		name: query ? 'load-more-sticky-title' : 'load-more-sticky',
		path: '/load-more-sticky/' + query,
		instanceId: 'stickymore',
		steps: [ 2, 3, 4 ].map( ( n ) => ( {
			label: `load more to page ${ n }`,
			act: ( page: Page ) => region( page, 'stickymore' ).locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ).click(),
			until: ( url: URL ) => url.search.includes( `archive-paged=${ n }` ),
		} ) ),
	} ) ),
	{
		name: 'two-archives-second',
		path: '/two-archives/',
		instanceId: 'second',
		steps: [
			{ label: 'radio topic Design', act: ( page ) => labelFor( region( page, 'second' ), 'taxonomy-second-topic-30' ).click(), until: ( url ) => url.search.includes( 'topic' ) },
			{
				label: 'load more',
				act: ( page ) => region( page, 'second' ).locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ).click(),
				until: ( url ) => url.search.includes( 'second-archive-paged=2' ),
			},
		],
	},
	{
		name: 'override',
		path: '/override-numbered/',
		instanceId: 'ovr',
		steps: [
			{
				label: 'next arrow',
				act: ( page ) => region( page, 'ovr' ).locator( '.wp-block-jcore-dynamic-archive__pagination__link-next' ).click(),
				until: ( url ) => url.search.includes( 'archive-paged=2' ),
			},
			{ label: 'checkbox category World news', act: ( page ) => labelFor( region( page, 'ovr' ), 'taxonomy-ovr-category-12' ).click(), until: ( url ) => url.search.includes( 'category' ) },
		],
	},
	{
		name: 'inherit',
		path: '/category/news/',
		instanceId: 'cat',
		steps: [
			{ label: 'checkbox tag Alpha', act: ( page ) => labelFor( region( page, 'cat' ), 'taxonomy-cat-post_tag-20' ).click(), until: ( url ) => url.search.includes( 'post_tag' ) },
			{
				label: 'dropdown material Steel',
				act: ( page ) => region( page, 'cat' ).locator( 'select.taxonomy-type-material__dropdown' ).selectOption( '41' ),
				until: ( url ) => url.search.includes( 'material' ),
			},
		],
	},
	{
		name: 'faceted',
		path: '/faceted/',
		instanceId: 'facet',
		steps: [
			{ label: 'checkbox category Guides', act: ( page ) => labelFor( region( page, 'facet' ), 'taxonomy-facet-category-13' ).click(), until: ( url ) => url.search.includes( 'category' ) },
			{ label: 'checkbox tag Beta', act: ( page ) => labelFor( region( page, 'facet' ), 'taxonomy-facet-post_tag-21' ).click(), until: ( url ) => url.search.includes( 'post_tag' ) },
		],
	},
	{
		name: 'slug-mode',
		path: '/slug-mode/',
		instanceId: 'slug',
		steps: [
			{ label: 'checkbox category News', act: ( page ) => labelFor( region( page, 'slug' ), 'taxonomy-slug-category-10' ).click(), until: ( url ) => url.search.includes( 'category' ) },
			{ label: 'child radio World news', act: ( page ) => labelFor( region( page, 'slug' ), 'taxonomy-slug-category-12-child' ).click(), until: ( url ) => url.search.includes( 'news-world' ) },
			{ label: 'radio tag Delta', act: ( page ) => labelFor( region( page, 'slug' ), 'taxonomy-slug-post_tag-23' ).click(), until: ( url ) => url.search.includes( 'post_tag' ) },
		],
	},
	{
		name: 'author-filter',
		path: '/author-filter/',
		instanceId: 'auth',
		steps: [
			{ label: 'checkbox author Ben', act: ( page ) => labelFor( region( page, 'auth' ), 'taxonomy-auth-author-3' ).click(), until: ( url ) => url.search.includes( '[author]' ) },
			{ label: 'checkbox author Ada', act: ( page ) => labelFor( region( page, 'auth' ), 'taxonomy-auth-author-2' ).click(), until: ( url ) => url.search.includes( '[author][1]' ) },
			{ label: 'page 2', act: ( page ) => region( page, 'auth' ).locator( '[data-page="2"]' ).click(), until: ( url ) => url.search.includes( 'archive-paged=2' ) },
			{ label: 'checkbox author Ben off', act: ( page ) => labelFor( region( page, 'auth' ), 'taxonomy-auth-author-3' ).click(), until: ( url ) => ! url.search.includes( '[author][1]' ) },
		],
	},
	{
		name: 'author-faceted',
		path: '/author-filter/',
		instanceId: 'authf',
		steps: [
			{
				label: 'multiselect author Cy',
				act: async ( page ) => {
					await region( page, 'authf' ).locator( '.jcore-multiselect__selection' ).click();
					await region( page, 'authf' ).locator( '.jcore-multiselect__option[data-term="4"]' ).click();
				},
				// Closed with Escape: a click on the selection could land on the new pill's remove button.
				after: ( page ) => page.keyboard.press( 'Escape' ),
				until: ( url ) => url.search.includes( '[writer]' ),
			},
			{ label: 'checkbox tag Alpha', act: ( page ) => labelFor( region( page, 'authf' ), 'taxonomy-authf-post_tag-20' ).click(), until: ( url ) => url.search.includes( 'post_tag' ) },
		],
	},
	{
		name: 'date-year',
		path: '/date-filter/',
		instanceId: 'year',
		steps: [
			{ label: 'radio year 2025', act: ( page ) => labelFor( region( page, 'year' ), 'taxonomy-year-year-2025' ).click(), until: ( url ) => url.search.includes( '[year][0]=2025' ) },
			{ label: 'page 2', act: ( page ) => region( page, 'year' ).locator( '[data-page="2"]' ).click(), until: ( url ) => url.search.includes( 'archive-paged=2' ) },
			{ label: 'radio Show all', act: ( page ) => labelFor( region( page, 'year' ), 'taxonomy-year-year-' ).click(), until: ( url ) => ! url.search.includes( '[year]' ) },
		],
	},
	{
		name: 'date-month',
		path: '/date-filter/',
		instanceId: 'month',
		steps: [
			{ label: 'checkbox month February 2025', act: ( page ) => labelFor( region( page, 'month' ), 'taxonomy-month-month-2025-02' ).click(), until: ( url ) => url.search.includes( '[month][0]' ) },
			{ label: 'checkbox month April 2025', act: ( page ) => labelFor( region( page, 'month' ), 'taxonomy-month-month-2025-04' ).click(), until: ( url ) => url.search.includes( '[month][1]' ) },
		],
	},
	{
		name: 'date-range',
		path: '/date-filter/',
		instanceId: 'range',
		steps: [
			{ label: 'range from 2025-01-01', act: ( page ) => region( page, 'range' ).locator( '#taxonomy-range-when-from' ).fill( '2025-01-01' ), until: ( url ) => url.search.includes( '[when][from]' ) },
			{ label: 'range to 2025-06-15', act: ( page ) => region( page, 'range' ).locator( '#taxonomy-range-when-to' ).fill( '2025-06-15' ), until: ( url ) => url.search.includes( '[when][to]' ) },
			{ label: 'range from emptied', act: ( page ) => region( page, 'range' ).locator( '#taxonomy-range-when-from' ).fill( '' ), until: ( url ) => ! url.search.includes( '[when][from]' ) },
		],
	},
	{
		name: 'date-faceted',
		path: '/date-filter/',
		instanceId: 'datef',
		steps: [
			{ label: 'dropdown month January 2025', act: ( page ) => region( page, 'datef' ).locator( 'select[class*="taxonomy-type-month__dropdown"]' ).selectOption( '2025-01' ), until: ( url ) => url.search.includes( '[month]' ) },
			{ label: 'checkbox tag Delta', act: ( page ) => labelFor( region( page, 'datef' ), 'taxonomy-datef-post_tag-23' ).click(), until: ( url ) => url.search.includes( 'post_tag' ) },
		],
	},
	{
		name: 'meta-city',
		path: '/meta-filter/',
		instanceId: 'city',
		steps: [
			{ label: 'page 2', act: ( page ) => region( page, 'city' ).locator( '[data-page="2"]' ).click(), until: ( url ) => url.search.includes( 'archive-paged=2' ) },
			{ label: 'dropdown city Port & Bay', act: ( page ) => region( page, 'city' ).locator( 'select[class*="taxonomy-type-city__dropdown"]' ).selectOption( 'Port & Bay' ), until: ( url ) => url.search.includes( '[city]' ) },
			{ label: 'dropdown city Northport', act: ( page ) => region( page, 'city' ).locator( 'select[class*="taxonomy-type-city__dropdown"]' ).selectOption( 'Northport' ), until: ( url ) => url.search.includes( 'Northport' ) },
			// The "Select" option carries the active value, which a single-mode control switches off.
			{ label: 'dropdown city Select', act: ( page ) => region( page, 'city' ).locator( 'select[class*="taxonomy-type-city__dropdown"]' ).selectOption( { index: 0 } ), until: ( url ) => ! url.search.includes( '[city]' ) },
		],
	},
	{
		name: 'meta-faceted',
		path: '/meta-filter/',
		instanceId: 'cityf',
		steps: [
			// Northport has no material, so the material filter goes away; it comes back in place
			// with Show all only in sources.spec.ts, where a known finding about it is recorded.
			{ label: 'checkbox material Steel', act: ( page ) => labelFor( region( page, 'cityf' ), 'taxonomy-cityf-material-41' ).click(), until: ( url ) => url.search.includes( 'material' ) },
			{ label: 'radio place Southby', act: ( page ) => labelFor( region( page, 'cityf' ), 'taxonomy-cityf-place-Southby' ).click(), until: ( url ) => url.search.includes( '[place]' ) },
			{ label: 'checkbox material Steel off', act: ( page ) => labelFor( region( page, 'cityf' ), 'taxonomy-cityf-material-41' ).click(), until: ( url ) => ! url.search.includes( 'material' ) },
			{ label: 'radio place Northport', act: ( page ) => labelFor( region( page, 'cityf' ), 'taxonomy-cityf-place-Northport' ).click(), until: ( url ) => url.search.includes( 'Northport' ) },
		],
	},
	{
		name: 'mixed-filters',
		path: '/mixed-filters/',
		instanceId: 'mix',
		steps: [
			{ label: 'checkbox category Guides', act: ( page ) => labelFor( region( page, 'mix' ), 'taxonomy-mix-category-13' ).click(), until: ( url ) => url.search.includes( '[category]' ) },
			{ label: 'dropdown author Ben', act: ( page ) => region( page, 'mix' ).locator( 'select[class*="taxonomy-type-author__dropdown"]' ).selectOption( '3' ), until: ( url ) => url.search.includes( '[author]' ) },
			{ label: 'radio month March 2025', act: ( page ) => labelFor( region( page, 'mix' ), 'taxonomy-mix-month-2025-03' ).click(), until: ( url ) => url.search.includes( '[month]' ) },
			{ label: 'checkbox place Eastvale', act: ( page ) => labelFor( region( page, 'mix' ), 'taxonomy-mix-place-Eastvale' ).click(), until: ( url ) => url.search.includes( '[place]' ) },
			{
				label: 'sort title ascending',
				act: ( page ) => region( page, 'mix' ).locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'title-ASC' ),
				until: ( url ) => url.search.includes( 'sort=title-ASC' ),
			},
			{ label: 'checkbox category Guides off', act: ( page ) => labelFor( region( page, 'mix' ), 'taxonomy-mix-category-13' ).click(), until: ( url ) => ! url.search.includes( '[category]' ) },
		],
	},
	{
		name: 'mixed-filters-second-archive',
		path: '/mixed-filters/',
		instanceId: 'mixb',
		steps: [
			{ label: 'load more', act: ( page ) => region( page, 'mixb' ).locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ).click(), until: ( url ) => url.search.includes( 'archive-paged=2' ) },
			{ label: 'range from 2025-01-01', act: ( page ) => region( page, 'mixb' ).locator( '#taxonomy-mixb-when-from' ).fill( '2025-01-01' ), until: ( url ) => url.search.includes( '[when][from]' ) },
			{
				label: 'multiselect city Eastvale',
				act: async ( page ) => {
					await region( page, 'mixb' ).locator( '.jcore-multiselect__selection' ).click();
					await region( page, 'mixb' ).locator( '.jcore-multiselect__option[data-term="Eastvale"]' ).click();
				},
				// Closed with Escape: a click on the selection could land on the new pill's remove button.
				after: ( page ) => page.keyboard.press( 'Escape' ),
				until: ( url ) => url.search.includes( '[city]' ),
			},
		],
	},
];

test.describe( 'navigation equals server render', () => {
	for ( const flow of flows ) {
		test( flow.name, async ( { page } ) => {
			await open( page, flow.path );
			await expectRegionMatchesServer( page, flow.instanceId );
			const urls = [ `start: ${ currentQuery( page ) }` ];
			for ( const step of flow.steps ) {
				await test.step( step.label, async () => {
					await navigateBy( page, flow.instanceId, () => step.act( page ), step.until );
					if ( step.settle ) {
						await page.waitForTimeout( step.settle );
						await page.waitForLoadState( 'networkidle' );
					}
					await step.after?.( page );
					urls.push( `${ step.label }: ${ currentQuery( page ) }` );
					await expectRegionMatchesServer( page, flow.instanceId );
				} );
			}
			expect( urls.join( '\n' ) + '\n' ).toMatchSnapshot( `${ flow.name }.urls.txt` );
		} );
	}
} );
