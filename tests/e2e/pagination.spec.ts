import { test, expect, open, region, navigateBy, param, ids, teases, labelFor } from './support/archive';

const currentPage = ( url: URL, id: string ) => url.searchParams.get( param( id, 'archive-paged' ) );

test.describe( 'numbered pagination', () => {
	// /numbered/: 30 posts, 3 per page, sticky posts included (WP_Query prepends them on page one).
	const ID = 'paged';

	test( 'page links, next, previous, first and last navigate client-side', async ( { page } ) => {
		await open( page, '/numbered/' );
		const archive = region( page, ID );
		const nav = archive.locator( 'nav.wp-block-jcore-dynamic-archive__pagination' );
		await expect( nav ).toHaveClass( /is-first-page/ );
		const firstPage = await ids( archive );

		await navigateBy( page, ID, () => nav.locator( '[data-page="2"]' ).click(), ( url ) => currentPage( url, ID ) === '2' );
		await expect( archive.locator( '[aria-current="page"]' ) ).toHaveText( '2' );
		const secondPage = await ids( archive );
		expect( secondPage ).toHaveLength( 3 );
		// Sticky posts are prepended on page one and still appear again on their own page.
		expect( secondPage ).not.toEqual( firstPage.slice( 0, 3 ) );

		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-next' ).click(), ( url ) => currentPage( url, ID ) === '3' );
		await expect( archive.locator( '[aria-current="page"]' ) ).toHaveText( '3' );

		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-last' ).click(), ( url ) => currentPage( url, ID ) === '10' );
		await expect( archive.locator( 'nav' ) ).toHaveClass( /is-last-page/ );
		// On the last page: first page, dots, the last three pages. The dots are "..." in the
		// template; wptexturize (the_content on a classic theme) turns them into an ellipsis.
		await expect( archive.locator( 'nav [data-page], nav .wp-block-jcore-dynamic-archive__pagination__link-dots' ) ).toHaveText( [ '1', '…', '8', '9', '10' ] );

		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-previous' ).click(), ( url ) => currentPage( url, ID ) === '9' );
		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__pagination__link-first' ).click(), ( url ) => currentPage( url, ID ) === '1' );
		expect( await ids( archive ) ).toEqual( firstPage );
	} );

	test( 'middle pages show first, current +-1, last and dots', async ( { page } ) => {
		await open( page, `/numbered/?${ param( ID, 'archive-paged' ) }=5` );
		await expect( region( page, ID ).locator( 'nav [data-page], nav .wp-block-jcore-dynamic-archive__pagination__link-dots' ) ).toHaveText( [
			'1',
			'…',
			'4',
			'5',
			'6',
			'…',
			'10',
		] );
	} );

	test( 'a filter change keeps numbered pagination on page one', async ( { page } ) => {
		await open( page, `/all-controls/?${ param( 'all', 'archive-paged' ) }=3` );
		const archive = region( page, 'all' );
		await navigateBy(
			page,
			'all',
			() => labelFor( archive, 'taxonomy-all-post_tag-20' ).click(),
			( url ) => url.search.includes( 'post_tag' )
		);
		expect( currentPage( new URL( page.url() ), 'all' ) ).toBeNull();
		await expect( archive.locator( '[aria-current="page"]' ) ).toHaveText( '1' );
	} );
} );

test.describe( 'load more', () => {
	// /load-more/: 27 non-sticky posts (sticky excluded), 4 per page, tag checkbox filter.
	const ID = 'more';

	test( 'load more appends the next page until everything is shown', async ( { page } ) => {
		await open( page, '/load-more/' );
		const archive = region( page, ID );
		const button = archive.locator( '.wp-block-jcore-dynamic-archive-posts__load_more' );
		const first = await ids( archive );
		expect( first ).toHaveLength( 4 );

		await navigateBy( page, ID, () => button.click(), ( url ) => currentPage( url, ID ) === '2' );
		const second = await ids( archive );
		expect( second ).toHaveLength( 8 );
		expect( second.slice( 0, 4 ) ).toEqual( first );

		for ( let next = 3; next <= 7; next++ ) {
			await navigateBy( page, ID, () => button.click(), ( url ) => currentPage( url, ID ) === String( next ) );
		}
		expect( await ids( archive ) ).toHaveLength( 27 );
		await expect( button ).toHaveCount( 0 );
		const shown = await teases( archive );
		expect( shown.filter( ( tease ) => tease.sticky ) ).toEqual( [] );
	} );

	test( 'a filter change keeps the loaded page count (load more)', async ( { page } ) => {
		await open( page, `/load-more/?${ param( ID, 'archive-paged' ) }=2` );
		const archive = region( page, ID );
		await navigateBy(
			page,
			ID,
			() => labelFor( archive, `taxonomy-${ ID }-post_tag-21` ).click(),
			( url ) => url.search.includes( 'post_tag' )
		);
		// buildFilterUrl keeps archive-paged for infinite scroll.
		expect( currentPage( new URL( page.url() ), ID ) ).toBe( '2' );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.post_tag ).toContain( 'beta' );
		}
	} );

	test( 'load more fetches only the next page; the URL, reload and history stay as before', async ( { page } ) => {
		await open( page, '/load-more/' );
		const archive = region( page, ID );
		const button = archive.locator( '.wp-block-jcore-dynamic-archive-posts__load_more' );
		const fetched: string[] = [];
		page.on( 'request', ( request ) => {
			const url = new URL( request.url() );
			if ( url.pathname === '/load-more/' && url.search ) {
				fetched.push( decodeURIComponent( url.search ) );
			}
		} );

		await navigateBy( page, ID, () => button.click(), ( url ) => currentPage( url, ID ) === '2' );
		await navigateBy( page, ID, () => button.click(), ( url ) => currentPage( url, ID ) === '3' );
		const three = await ids( archive );
		expect( three ).toHaveLength( 12 );
		// The browser asked for pages 2 and 3 alone, never for the full list.
		expect( fetched ).toEqual( [
			`?${ param( ID, 'archive-paged' ) }=2&${ param( ID, 'archive-only-page' ) }=1`,
			`?${ param( ID, 'archive-paged' ) }=3&${ param( ID, 'archive-only-page' ) }=1`,
		] );
		expect( new URL( page.url() ).search ).toBe( `?${ param( ID, 'archive-paged' ) }=3` );
		await expect( button ).toHaveAttribute( 'href', new RegExp( `\\?${ param( ID, 'archive-paged' ) }=4$` ) );

		await page.goBack();
		await expect.poll( () => currentPage( new URL( page.url() ), ID ) ).toBe( '2' );
		await expect.poll( () => ids( archive ) ).toEqual( three.slice( 0, 8 ) );
		await page.goForward();
		await expect.poll( () => ids( archive ) ).toEqual( three );

		// A reload renders pages 1 to 3 on the server: the same list.
		await page.reload();
		expect( await ids( archive ) ).toEqual( three );
	} );

	test( 'with sticky posts, appended pages equal the full list, also where the server sends it whole', async ( { page } ) => {
		// /load-more-sticky/ sorted by title: page 3 cannot be appended (see render.spec.ts).
		const STICKY = 'stickymore';
		await open( page, `/load-more-sticky/?${ param( STICKY, 'sort' ) }=title-ASC` );
		const archive = region( page, STICKY );
		const button = archive.locator( '.wp-block-jcore-dynamic-archive-posts__load_more' );
		for ( const next of [ 2, 3, 4 ] ) {
			await navigateBy( page, STICKY, () => button.click(), ( url ) => currentPage( url, STICKY ) === String( next ) );
			const shown = await teases( archive );
			const server = await page.request.get( page.url() );
			const serverIds = [ ...( await server.text() ).matchAll( /data-post-id="(\d+)"/g ) ].map( ( match ) => Number( match[ 1 ] ) );
			expect( shown.map( ( tease ) => tease.id ) ).toEqual( serverIds );
			// The three sticky posts are on top, once.
			expect( shown.slice( 0, 3 ).every( ( tease ) => tease.sticky ) ).toBe( true );
			expect( shown.filter( ( tease ) => tease.sticky ) ).toHaveLength( 3 );
		}
	} );

	/*
	 * /load-more-ties/: nine posts published at the same second, 3 per page. The sort field
	 * cannot order such posts, and a database may then list them differently from one query to
	 * the next: MySQL does, depending on the LIMIT. "Load more" shows the result of several
	 * queries as one list (page 1, then pages 2 and 3 alone), so one post could come twice and
	 * another not at all. The post id settles the order of such posts, in the direction of the
	 * sort.
	 */
	for ( const [ sort, expected ] of [
		[ '', [ 509, 508, 507, 506, 505, 504, 503, 502, 501 ] ],
		[ 'date-ASC', [ 501, 502, 503, 504, 505, 506, 507, 508, 509 ] ],
		[ 'menu_order-DESC', [ 509, 508, 507, 506, 505, 504, 503, 502, 501 ] ],
		[ 'author-ASC', [ 501, 502, 503, 504, 505, 506, 507, 508, 509 ] ],
	] as const ) {
		test( `posts of one publish time come once each, in id order (sort "${ sort }")`, async ( { page } ) => {
			const TIES = 'ties';
			const query = sort ? `?${ param( TIES, 'sort' ) }=${ sort }` : '';
			await open( page, `/load-more-ties/${ query }` );
			const archive = region( page, TIES );
			const button = archive.locator( '.wp-block-jcore-dynamic-archive-posts__load_more' );
			const alone: string[] = [];
			page.on( 'request', ( request ) => {
				const search = new URL( request.url() ).searchParams;
				if ( search.get( param( TIES, 'archive-only-page' ) ) === '1' ) {
					alone.push( search.get( param( TIES, 'archive-paged' ) ) ?? '' );
				}
			} );
			expect( await ids( archive ) ).toEqual( expected.slice( 0, 3 ) );

			await navigateBy( page, TIES, () => button.click(), ( url ) => currentPage( url, TIES ) === '2' );
			await navigateBy( page, TIES, () => button.click(), ( url ) => currentPage( url, TIES ) === '3' );
			// Pages 2 and 3 were fetched alone and appended: the list is the whole list, in order.
			expect( alone ).toEqual( [ '2', '3' ] );
			expect( await ids( archive ) ).toEqual( [ ...expected ] );

			// The server's full list of pages 1 to 3 is the same.
			await page.reload();
			expect( await ids( archive ) ).toEqual( [ ...expected ] );
		} );
	}
} );

test.describe( 'prefetch', () => {
	test( 'hovering page links and filter labels prefetches without navigating or breaking anything', async ( { page } ) => {
		await open( page, '/all-controls/' );
		const archive = region( page, 'all' );
		const fetched: string[] = [];
		page.on( 'request', ( request ) => {
			const url = new URL( request.url() );
			if ( url.pathname === '/all-controls/' && url.search ) {
				fetched.push( decodeURIComponent( url.search ) );
			}
		} );
		const before = page.url();
		const checkedBefore = await archive.locator( 'input:checked' ).count();

		await archive.locator( '[data-page="3"]' ).hover();
		await labelFor( archive, 'taxonomy-all-post_tag-22' ).hover();
		await labelFor( archive, 'taxonomy-all-category-13' ).hover();
		await page.waitForLoadState( 'networkidle' );

		expect( page.url() ).toBe( before );
		expect( fetched.some( ( search ) => search.includes( 'archive-paged=3' ) ) ).toBe( true );
		expect( fetched.some( ( search ) => search.includes( '[post_tag]' ) && search.includes( '=22' ) ) ).toBe( true );
		await expect( archive ).not.toHaveClass( /is-prefetching/ );
		// Prefetching must not change state: nothing became active.
		await expect( archive.locator( 'input:checked' ) ).toHaveCount( checkedBefore );

		// A click after the prefetch still works and lands on the prefetched page.
		await navigateBy( page, 'all', () => archive.locator( '[data-page="3"]' ).click(), ( url ) => currentPage( url, 'all' ) === '3' );
		await expect( archive.locator( '[aria-current="page"]' ) ).toHaveText( '3' );
		await navigateBy(
			page,
			'all',
			() => labelFor( archive, 'taxonomy-all-post_tag-22' ).click(),
			( url ) => url.search.includes( 'post_tag' )
		);
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.post_tag ).toContain( 'gamma' );
		}
	} );
} );
