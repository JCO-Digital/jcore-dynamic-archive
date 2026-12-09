import { test, expect, open, region, navigateBy, param, paramValues, teases } from './support/archive';

/*
 * /extensions/ (instance "ext") holds the extension points a theme uses without forking:
 * the fixture theme's "chips" control has its own store (themes/jcore-da-fixture/js/extensions.js)
 * that calls the archive's low-level actions, applyFilter and navigateWith.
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
