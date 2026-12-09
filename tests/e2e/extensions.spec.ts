import { test, expect, open, region, navigateBy, param, paramValues, teases, ids } from './support/archive';

/*
 * /extensions/ (instance "ext") holds the extension points a theme uses without forking:
 * the fixture theme's "chips" control has its own store (themes/jcore-da-fixture/js/extensions.js)
 * that calls the archive's low-level actions, applyFilter and navigateWith; the "pills" control is
 * registered on jcore_dynamic_archive_register by the fixture plugin.
 */
const ID = 'ext';
const PAGE = '/extensions/';
const taxParam = ( taxonomy: string ) => `${ param( ID, 'taxonomy' ) }[${ taxonomy }]`;

test.describe( 'extension points', () => {
	test.beforeEach( async ( { page } ) => {
		await open( page, PAGE );
	} );

	test( 'a custom control filters through actions.applyFilter', async ( { page } ) => {
		const archive = region( page, ID );
		const chip = ( name: string ) => archive.locator( 'button.fixture-chip', { hasText: new RegExp( `^\\s*${ name }\\s*$` ) } );

		await navigateBy( page, ID, () => chip( 'Steel' ).click(), () => paramValues( page, taxParam( 'material' ) ).length === 1 );
		expect( new URL( page.url() ).search ).toBe( `?${ param( ID, 'taxonomy' ) }[material][0]=41&${ param( ID, 'sort' ) }=` );
		await expect( chip( 'Steel' ) ).toHaveClass( /is-active/ );
		const steel = await teases( archive );
		expect( steel.length ).toBeGreaterThan( 0 );
		for ( const tease of steel ) {
			expect( tease.terms.material, tease.title ).toEqual( [ 'steel' ] );
		}

		// "single" mode: another chip replaces the first.
		await navigateBy( page, ID, () => chip( 'Glass' ).click(), () => paramValues( page, taxParam( 'material' ) )[ 0 ] === '42' );
		expect( paramValues( page, taxParam( 'material' ) ) ).toEqual( [ '42' ] );
		await expect( chip( 'Steel' ) ).not.toHaveClass( /is-active/ );
	} );

	test( 'a control registered in PHP renders its own template and filters in its mode', async ( { page } ) => {
		const archive = region( page, ID );
		const pill = ( name: string ) => archive.locator( 'button.fixture-pill', { hasText: new RegExp( `^\\s*${ name }\\s*$` ) } );
		const tags = () => paramValues( page, taxParam( 'post_tag' ) );

		// The template comes from the registry (fixture/control-pills.twig), not filter-pills.twig.
		await expect( pill( 'Alpha' ) ).toHaveAttribute( 'data-filter-type', 'pills' );

		await navigateBy( page, ID, () => pill( 'Alpha' ).click(), () => tags().length === 1 );
		// "toggle" mode, from state.controlModes: a second pill adds to the first.
		await navigateBy( page, ID, () => pill( 'Beta' ).click(), () => tags().length === 2 );
		expect( tags() ).toEqual( [ '20', '21' ] );
		await expect( pill( 'Alpha' ) ).toHaveAttribute( 'aria-pressed', 'true' );
		await expect( pill( 'Beta' ) ).toHaveAttribute( 'aria-pressed', 'true' );

		// And the same pill again takes it off.
		await navigateBy( page, ID, () => pill( 'Alpha' ).click(), () => tags().length === 1 );
		expect( tags() ).toEqual( [ '21' ] );
		await expect( pill( 'Alpha' ) ).toHaveAttribute( 'aria-pressed', 'false' );
	} );

	test( 'a custom control sets several parameters through actions.navigateWith, keeping the page', async ( { page } ) => {
		const archive = region( page, ID );
		await navigateBy(
			page,
			ID,
			() => archive.locator( '.wp-block-jcore-dynamic-archive__pagination [data-page="2"]' ).click(),
			( url ) => url.searchParams.get( param( ID, 'archive-paged' ) ) === '2'
		);

		await navigateBy(
			page,
			ID,
			() => archive.locator( 'button.fixture-chip-only', { hasText: 'Wood only' } ).click(),
			( url ) => url.searchParams.get( param( ID, 'sort' ) ) === 'date-ASC'
		);
		expect( new URL( page.url() ).search ).toBe(
			`?${ param( ID, 'archive-paged' ) }=2&${ param( ID, 'taxonomy' ) }[material][0]=40&${ param( ID, 'sort' ) }=date-ASC`
		);
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.material, tease.title ).toEqual( [ 'wood' ] );
		}
	} );
} );

/*
 * /registered-sort/ (instance "rsort") offers the "Rating ↓" sort option the fixture plugin
 * registers, between two of the plugin's own.
 */
const SORT_ID = 'rsort';

test.describe( 'registered sort option', () => {
	test( 'a sort option registered in PHP is offered and orders the posts', async ( { page, request } ) => {
		await open( page, '/registered-sort/' );
		const archive = region( page, SORT_ID );
		const select = archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' );
		expect( ( await select.locator( 'option' ).allTextContents() ).map( ( text ) => text.trim() ) ).toEqual( [ 'Order by', 'Date ↓', 'Rating ↓', 'Title ↑' ] );
		const byDate = await ids( archive );

		await navigateBy( page, SORT_ID, () => select.selectOption( 'fixture_rating-DESC' ), ( url ) => url.searchParams.get( param( SORT_ID, 'sort' ) ) === 'fixture_rating-DESC' );
		const byRating = await ids( archive );
		expect( byRating ).not.toEqual( byDate );

		// The same posts as the server renders for that URL.
		const html = await ( await request.get( new URL( page.url() ).pathname + new URL( page.url() ).search ) ).text();
		const serverIds = [ ...html.matchAll( /class="fixture-tease[^"]*"[^>]*data-post-id="(\d+)"/g ) ].map( ( match ) => Number( match[ 1 ] ) );
		expect( serverIds.length ).toBeGreaterThan( 0 );
		expect( byRating ).toEqual( serverIds );
	} );
} );
