import { test, expect, open, region, navigateBy, param, ids, labelFor } from './support/archive';

/*
 * The URL is the archive state: a reload must show the same thing, and back/forward must step
 * through the states the visitor went through.
 */
const ID = 'all';
const PAGE = '/all-controls/';

async function controls( page: import( '@playwright/test' ).Page ) {
	const archive = region( page, ID );
	return {
		posts: await ids( archive ),
		checked: await archive.locator( 'input:checked' ).evaluateAll( ( inputs ) => inputs.map( ( input ) => input.id ) ),
		sort: await archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).inputValue(),
		topic: await archive.locator( 'select.taxonomy-type-topic__dropdown option:checked' ).textContent(),
		pills: ( await archive.locator( '.jcore-multiselect__pill' ).allTextContents() ).map( ( text ) => text.replace( /\s+/g, ' ' ).replace( '×', '' ).trim() ),
		search: await archive.locator( `#dynamic-archive-${ ID }-search-input` ).inputValue(),
		current: ( await archive.locator( '[aria-current="page"]' ).count() ) ? await archive.locator( '[aria-current="page"]' ).textContent() : null,
	};
}

test.describe( 'URL state', () => {
	test( 'filters, sort, search and page survive a reload', async ( { page } ) => {
		await open( page, PAGE );
		const archive = region( page, ID );
		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-category-13` ).click(), ( url ) => url.search.includes( 'category' ) );
		await navigateBy( page, ID, () => archive.locator( '.jcore-multiselect__selection' ).click().then( () => archive.locator( '.jcore-multiselect__option[data-term="40"]' ).click() ), ( url ) => url.search.includes( 'material' ) );
		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'date-ASC' ), ( url ) => url.search.includes( 'sort=date-ASC' ) );
		await navigateBy(
			page,
			ID,
			() => archive.locator( `#dynamic-archive-${ ID }-search-input` ).pressSequentially( 'notes' ),
			( url ) => url.searchParams.get( param( ID, 'search' ) ) === 'notes'
		);
		await page.waitForTimeout( 1000 );
		await page.waitForLoadState( 'networkidle' );
		const before = await controls( page );
		expect( before.checked ).toContain( `taxonomy-${ ID }-category-13` );
		expect( before.pills ).toEqual( [ 'Wood' ] );
		expect( before.sort ).toBe( 'date-ASC' );
		expect( before.search ).toBe( 'notes' );

		await page.reload( { waitUntil: 'networkidle' } );
		expect( await controls( page ) ).toEqual( before );
	} );

	test( 'back and forward step through the visited states', async ( { page } ) => {
		await open( page, PAGE );
		const archive = region( page, ID );
		const states: Awaited< ReturnType< typeof controls > >[] = [ await controls( page ) ];
		const urls = [ page.url() ];

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-post_tag-20` ).click(), ( url ) => url.search.includes( 'post_tag' ) );
		states.push( await controls( page ) );
		urls.push( page.url() );
		await navigateBy( page, ID, () => archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'title-ASC' ), ( url ) => url.search.includes( 'sort=title-ASC' ) );
		states.push( await controls( page ) );
		urls.push( page.url() );
		await navigateBy( page, ID, () => archive.locator( '[data-page="2"]' ).click(), ( url ) => url.search.includes( 'archive-paged=2' ) );
		states.push( await controls( page ) );
		urls.push( page.url() );

		// The router can serve a visited page from its cache, with no request to wait for, and the
		// controls follow the new server context a moment later. Poll until they show the state.
		for ( let step = states.length - 2; step >= 0; step-- ) {
			await page.goBack();
			await page.waitForURL( urls[ step ] );
			await page.waitForLoadState( 'networkidle' );
			await expect.poll( () => controls( page ), { message: `after going back to state ${ step }` } ).toEqual( states[ step ] );
		}
		for ( let step = 1; step < states.length; step++ ) {
			await page.goForward();
			await page.waitForURL( urls[ step ] );
			await page.waitForLoadState( 'networkidle' );
			await expect.poll( () => controls( page ), { message: `after going forward to state ${ step }` } ).toEqual( states[ step ] );
		}
	} );
} );
