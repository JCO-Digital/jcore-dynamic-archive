import { test, expect } from '@playwright/test';
import { fetchRendered, extractRecords } from './support/expect';
import { logInSession, preview, type Session } from './support/preview';

/*
 * Limits on what one request may ask of an archive. Checked on the recorded WP_Query args of
 * fixture pages, without a browser.
 */

/** The terms of every recorded tax_query clause of one taxonomy, per query of one archive. */
function recordedTerms( html: string, instanceId: string, taxonomy: string ): unknown[][] {
	const terms: unknown[][] = [];
	for ( const query of extractRecords( html ).queries ) {
		if ( query.instanceId !== instanceId || query.hook !== 'jcore_dynamic_archive_args' ) {
			continue;
		}
		const taxQuery = ( query.args as { tax_query?: Record< string, unknown > } ).tax_query ?? {};
		for ( const clause of Object.values( taxQuery ) ) {
			if ( clause && typeof clause === 'object' && ( clause as { taxonomy?: unknown } ).taxonomy === taxonomy ) {
				terms.push( ( clause as { terms: unknown[] } ).terms );
			}
		}
	}
	return terms;
}

test.describe( 'request limits', () => {
	const cases = [
		// Term ids, on a faceted archive: every facet query rebuilds the filters.
		{ path: '/faceted/', instanceId: 'facet', values: [ 11, 12, ...Array.from( { length: 58 }, ( _, i ) => 9000 + i ) ] },
		// Slugs, which are looked up one by one.
		{ path: '/slug-mode/', instanceId: 'slug', values: [ 'news', ...Array.from( { length: 59 }, ( _, i ) => `no-such-term-${ i }` ) ] },
	];
	for ( const { path, instanceId, values } of cases ) {
		test( `a taxonomy filter takes at most 50 values (${ path })`, async ( { request } ) => {
			const query = values.map( ( value ) => `dynamic-archive-${ instanceId }-taxonomy[category][]=${ value }` ).join( '&' );
			const page = await fetchRendered( request, `${ path }?${ query }` );
			expect( page.status ).toBe( 200 );
			const terms = recordedTerms( page.html, instanceId, 'category' );
			expect( terms.length ).toBeGreaterThan( 0 );
			for ( const list of terms ) {
				expect( list.length ).toBeLessThanOrEqual( 50 );
			}
			expect( extractRecords( page.html ).phpErrors ).toEqual( [] );
		} );
	}
} );

/*
 * A taxonomy that is not publicly queryable (fixture_internal, term 50 on the even posts) is
 * listed, filtered and sorted by only where the block is set up with it: someone who may edit
 * posts chose it. A request cannot bring it in, and a theme can refuse or allow it with
 * `jcore_dynamic_archive_filterable_taxonomy`; the fixture refuses it for blocks with the class
 * is-fixture-internal-refused and allows it for blocks with is-fixture-internal-allowed. Checked
 * through the preview route, which renders any attributes.
 */
test.describe( 'taxonomies that are not public', () => {
	// One login for the whole group: two logins of one user at once can overwrite each other's
	// session. No other spec logs in as dee.
	test.describe.configure( { mode: 'serial' } );
	let dee: Session;
	const ALLOWED = 'is-fixture-internal-allowed';
	const REFUSED = 'is-fixture-internal-refused';
	const isEven = ( id: string ) => Number( id ) % 2 === 0;

	test.beforeAll( async ( { playwright }, testInfo ) => {
		dee = await logInSession( playwright, String( testInfo.project.use.baseURL ), 'dee' );
	} );

	test.afterAll( async () => {
		await dee?.request.dispose();
	} );

	/** The ids of the posts a preview lists, and its markup. */
	async function render( body: Record< string, unknown > ): Promise< { ids: string[]; html: string } > {
		const response = await preview( dee.request, body, dee.nonce );
		expect( response.status() ).toBe( 200 );
		const { html } = ( await response.json() ) as { html: string };
		return { ids: [ ...html.matchAll( /data-post-id="(\d+)"/g ) ].map( ( match ) => match[ 1 ] ), html };
	}

	const archive = ( attributes: Record< string, unknown >, state: Record< string, unknown > = {} ) => ( {
		block: 'jcore/dynamic-archive',
		attributes: { instanceId: 'internal', postType: 'post', perPage: 40, sticky: 'exclude', ...attributes },
		state,
	} );

	const latest = ( attributes: Record< string, unknown > ) => ( {
		block: 'jcore/latest-posts',
		attributes: { postTypes: [ 'post' ], postsPerPage: 40, ...attributes },
	} );

	test( 'the archive offers a filter for it only where the block is set up with it', async () => {
		const attributes = { taxonomies: [ 'fixture_internal' ], filterTypes: { fixture_internal: 'checkbox' } };
		expect( ( await render( archive( {} ) ) ).html ).not.toContain( 'Internal memo' );
		expect( ( await render( archive( attributes ) ) ).html ).toContain( 'Internal memo' );
		expect( ( await render( archive( { ...attributes, className: REFUSED } ) ) ).html ).not.toContain( 'Internal memo' );
	} );

	test( 'the archive filters and forces by it only where the block is set up with it', async () => {
		const all = ( await render( archive( {} ) ) ).ids;
		expect( all.length ).toBeGreaterThan( 20 );
		const even = all.filter( isEven );
		expect( even.length ).toBeGreaterThan( 0 );
		expect( even.length ).toBeLessThan( all.length );
		const filter = { taxonomies: [ 'fixture_internal' ] };
		const state = { taxonomy: { fixture_internal: [ '50' ] } };
		const forced = { forcedCategories: { fixture_internal: [ 50 ] } };
		expect( ( await render( archive( filter, state ) ) ).ids ).toEqual( even );
		expect( ( await render( archive( forced ) ) ).ids ).toEqual( even );
		// The request names it, the block does not: also where a theme allows the taxonomy.
		expect( ( await render( archive( {}, state ) ) ).ids ).toEqual( all );
		expect( ( await render( archive( { className: ALLOWED }, state ) ) ).ids ).toEqual( all );
		// A theme refuses it.
		expect( ( await render( archive( { ...filter, className: REFUSED }, state ) ) ).ids ).toEqual( all );
		expect( ( await render( archive( { ...forced, className: REFUSED } ) ) ).ids ).toEqual( all );
	} );

	test( 'latest posts narrow to it unless a theme refuses it', async () => {
		const all = ( await render( latest( {} ) ) ).ids;
		const even = all.filter( isEven );
		expect( even.length ).toBeGreaterThan( 0 );
		expect( even.length ).toBeLessThan( all.length );
		const selected = { selectedTaxonomies: { fixture_internal: [ 50 ] } };
		expect( ( await render( latest( selected ) ) ).ids ).toEqual( even );
		expect( ( await render( latest( { ...selected, className: REFUSED } ) ) ).ids ).toEqual( all );
	} );

	test( 'the archive sorts by it only where the block offers that sort', async ( { request } ) => {
		// The even posts carry the only term, so they come first in a descending sort by it.
		const state = { sort: 'tax:fixture_internal-DESC' };
		const offered = { showSort: true, sortOptions: [ 'date-DESC', 'tax:fixture_internal-DESC' ] };
		const all = ( await render( archive( {} ) ) ).ids;
		const evenCount = all.filter( isEven ).length;
		const evenFirst = ( ids: string[] ) => ids.length === all.length && ids.slice( 0, evenCount ).every( isEven );
		expect( evenFirst( all ) ).toBe( false );

		const sorted = await render( archive( offered, state ) );
		expect( evenFirst( sorted.ids ) ).toBe( true );
		expect( sorted.html ).toContain( 'Internal labels' );

		// Not offered by the block: the value in the request changes nothing.
		expect( ( await render( archive( {}, state ) ) ).ids ).toEqual( all );
		expect( ( await render( archive( { showSort: true, sortOptions: [ 'date-DESC' ] }, state ) ) ).ids ).toEqual( all );
		// A filter for the taxonomy is not a sort option.
		const filtered = await render( archive( { taxonomies: [ 'fixture_internal' ] }, state ) );
		expect( filtered.ids ).toEqual( all );
		// A theme refuses it, or allows it for a block that does not offer it.
		const refused = await render( archive( { ...offered, className: REFUSED }, state ) );
		expect( refused.ids ).toEqual( all );
		expect( refused.html ).not.toContain( 'Internal labels' );
		expect( evenFirst( ( await render( archive( { className: ALLOWED }, state ) ) ).ids ) ).toBe( true );

		// On a page, for a visitor: the block there does not offer the sort.
		const sortTaxonomy = async ( sort: string ): Promise< unknown[] > => {
			const page = await fetchRendered( request, `/faceted/?dynamic-archive-facet-sort=${ sort }` );
			expect( page.status ).toBe( 200 );
			return extractRecords( page.html )
				.queries.filter( ( query ) => query.instanceId === 'facet' && query.hook === 'jcore_dynamic_archive_args' )
				.map( ( query ) => ( query.args as Record< string, unknown > ).jcore_dynamic_archive_sort_taxonomy );
		};
		expect( await sortTaxonomy( 'tax:category-ASC' ) ).toContain( 'category' );
		const internal = await sortTaxonomy( 'tax:fixture_internal-ASC' );
		expect( internal.length ).toBeGreaterThan( 0 );
		expect( internal ).not.toContain( 'fixture_internal' );
	} );
} );
