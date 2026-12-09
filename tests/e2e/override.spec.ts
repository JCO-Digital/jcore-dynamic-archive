import { test, expect, open, region, navigateBy, param, ids, teases, labelFor } from './support/archive';

/*
 * /override-numbered/ is served with the jcore-da-fixture-override child theme, whose
 * dynamic-archive/partials/pagination.twig is written like a real site override: previous/next
 * arrows bound to previous_page_link / next_page_link, the page list, and the
 * actions.pageChange / actions.prefetchPage directives. Old overrides must keep working.
 */
const ID = 'ovr';
const PAGE = '/override-numbered/';
const currentPage = ( url: URL ) => url.searchParams.get( param( ID, 'archive-paged' ) );

test.describe( 'theme pagination override', () => {
	test( 'the theme template replaces the plugin pagination', async ( { page } ) => {
		await open( page, PAGE );
		const archive = region( page, ID );
		await expect( archive.locator( 'nav[data-fixture-override="pagination"]' ) ).toHaveCount( 1 );
		await expect( archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-first' ) ).toHaveCount( 0 );
		await expect( archive.locator( '.fixture-pager__arrow' ).first() ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	test( 'next_page_link, page links and previous_page_link navigate client-side', async ( { page } ) => {
		await open( page, PAGE );
		const archive = region( page, ID );
		const firstPage = await ids( archive );

		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-next' ).click(), ( url ) => currentPage( url ) === '2' );
		await expect( archive.locator( 'nav[data-fixture-override]' ) ).toHaveClass( /has-previous-page/ );
		await expect( archive.locator( '[aria-current="page"]' ) ).toHaveText( '2' );
		expect( await ids( archive ) ).not.toEqual( firstPage );

		await navigateBy( page, ID, () => archive.locator( '[data-page="3"]' ).click(), ( url ) => currentPage( url ) === '3' );
		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-previous' ).click(), ( url ) => currentPage( url ) === '2' );
		await expect( archive.locator( '[aria-current="page"]' ) ).toHaveText( '2' );
	} );

	test( 'prefetchPage on the override links prefetches the target page', async ( { page } ) => {
		await open( page, PAGE );
		const archive = region( page, ID );
		const prefetch = page.waitForRequest( ( request ) => new URL( request.url() ).searchParams.get( param( ID, 'archive-paged' ) ) === '2' );
		await archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-next' ).hover();
		await prefetch;
		await page.waitForLoadState( 'networkidle' );
		expect( currentPage( new URL( page.url() ) ) ).toBeNull();
		await expect( archive ).not.toHaveClass( /is-prefetching/ );
	} );

	test( 'filters and the override pagination work together', async ( { page } ) => {
		await open( page, PAGE );
		const archive = region( page, ID );
		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-category-12` ).click(), ( url ) => url.search.includes( 'category' ) );
		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-next' ).click(), ( url ) => currentPage( url ) === '2' );
		expect( new URL( page.url() ).search ).toContain( 'category' );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.category ).toContain( 'news-world' );
		}
	} );
} );
