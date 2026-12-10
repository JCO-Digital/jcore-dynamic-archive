import type { APIRequestContext } from '@playwright/test';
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

/*
 * context.terms carries only what the plugin's store reads; jcore_dynamic_archive_full_terms_context
 * (switched on by the fixture plugin for requests with "X-Jcore-Da-Full-Terms: 1") restores every
 * key the templates receive, for a theme whose own store reads more.
 */
type ContextTerms = Record< string, Record< string, unknown > & { terms: Record< string, unknown >[] } >;

const contextTerms = async ( request: APIRequestContext, headers: Record< string, string > = {} ) => {
	const html = await ( await request.get( '/all-controls/', { headers } ) ).text();
	const match = /data-wp-context='jcore\/dynamic-archive::([^']*)'/.exec( html );
	expect( match, 'the archive block carries its context' ).not.toBeNull();
	const json = match![ 1 ]
		.replace( /&quot;/g, '"' )
		.replace( /&#039;/g, "'" )
		.replace( /&lt;/g, '<' )
		.replace( /&gt;/g, '>' )
		.replace( /&amp;/g, '&' );
	return ( JSON.parse( json ) as { terms: ContextTerms } ).terms;
};

test.describe( 'context.terms', () => {
	test( 'holds only the keys the store reads by default', async ( { request } ) => {
		const terms = await contextTerms( request );
		const filterKeys = [ 'param', 'hierarchical', 'filterType', 'filterTypeChild', 'terms' ];
		expect( Object.keys( terms ).length ).toBeGreaterThan( 0 );
		for ( const filter of Object.values( terms ) ) {
			expect( Object.keys( filter ).filter( ( key ) => ! filterKeys.includes( key ) ) ).toEqual( [] );
			expect( filter.filterType ).toBeTruthy();
			expect( filter.terms.length ).toBeGreaterThan( 0 );
			for ( const term of filter.terms ) {
				expect( Object.keys( term ).sort() ).toEqual( [ 'id', 'isChild', 'slug' ] );
			}
		}
	} );

	test( 'holds every key again with jcore_dynamic_archive_full_terms_context', async ( { request } ) => {
		const slim = await contextTerms( request );
		const full = await contextTerms( request, { 'X-Jcore-Da-Full-Terms': '1' } );
		expect( Object.keys( full ) ).toEqual( Object.keys( slim ) );
		for ( const [ key, filter ] of Object.entries( full ) ) {
			expect( filter ).toHaveProperty( 'label' );
			expect( filter ).toHaveProperty( 'name' );
			const termIds = ( list: Record< string, unknown >[] ) => list.map( ( term ) => term.id );
			expect( termIds( filter.terms ) ).toEqual( termIds( slim[ key ].terms ) );
			for ( const term of filter.terms ) {
				expect( term ).toHaveProperty( 'name' );
				expect( term ).toHaveProperty( 'active' );
				expect( term ).toHaveProperty( 'parent' );
			}
		}
	} );
} );

/*
 * jcore_dynamic_archive_output_cache: the fixture route renders an archive of its own several
 * times in one request (the object cache lasts the request without a persistent backend),
 * changing between renders what the fixture teaser shows, and says whether each render ran the
 * template.
 */
test( 'the output cache is on by default and serves a render again until what the teaser shows changes', async ( { request } ) => {
	const response = await request.get( '/?rest_route=/jcore-da-fixture/v1/output-cache-probe' );
	expect( response.status() ).toBe( 200 );
	const steps = ( await response.json() ) as { step: string; compiled: boolean; hash: string; probe: boolean }[];
	const at = ( step: string ) => steps.find( ( row ) => row.step === step )!;

	expect( steps.every( ( row ) => row.probe ), 'every render lists the probe posts' ).toBe( true );
	expect( steps.map( ( row ) => [ row.step, row.compiled ] ) ).toEqual( [
		[ 'first', true ],
		[ 'again', false ],
		[ 'term added', true ],
		[ 'term added, again', false ],
		[ 'meta changed', true ],
		[ 'author renamed', true ],
		[ 'made sticky', true ],
		// Back to the state of "author renamed", which the cache still holds.
		[ 'unstuck', false ],
		[ 'unstuck, again', false ],
		// Never cached: logged-in users, a listed post with a password, the filter returning false.
		[ 'logged in', true ],
		[ 'logged in, again', true ],
		[ 'password', true ],
		[ 'password, again', true ],
		[ 'off', true ],
		[ 'off, again', true ],
	] );

	// A hit returns exactly what the template rendered; each change shows in the HTML.
	expect( at( 'again' ).hash ).toBe( at( 'first' ).hash );
	expect( at( 'unstuck' ).hash ).toBe( at( 'author renamed' ).hash );
	const changed = [ 'first', 'term added', 'meta changed', 'author renamed', 'made sticky' ].map( ( step ) => at( step ).hash );
	expect( new Set( changed ).size ).toBe( changed.length );
	expect( at( 'off' ).hash ).toBe( at( 'author renamed' ).hash );
} );
