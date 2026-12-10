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
 * A taxonomy that is not publicly queryable (fixture_internal, term 50 on the even posts) is not
 * listed, filtered or sorted by unless a theme allows it with
 * `jcore_dynamic_archive_filterable_taxonomy`; the fixture allows it for blocks with the class
 * is-fixture-internal-allowed. Checked through the preview route, which renders any attributes.
 */
test.describe( 'taxonomies that are not public', () => {
	// One login for the whole group: two logins of one user at once can overwrite each other's
	// session. No other spec logs in as dee.
	test.describe.configure( { mode: 'serial' } );
	let dee: Session;
	const ALLOWED = 'is-fixture-internal-allowed';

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

	test( 'the archive offers no filter for it', async () => {
		const attributes = { taxonomies: [ 'fixture_internal' ], filterTypes: { fixture_internal: 'checkbox' } };
		expect( ( await render( archive( attributes ) ) ).html ).not.toContain( 'Internal memo' );
		expect( ( await render( archive( { ...attributes, className: ALLOWED } ) ) ).html ).toContain( 'Internal memo' );
	} );

	test( 'the archive does not filter or force by it', async () => {
		const all = ( await render( archive( {} ) ) ).ids;
		expect( all.length ).toBeGreaterThan( 20 );
		const filter = { taxonomies: [ 'fixture_internal' ] };
		const state = { taxonomy: { fixture_internal: [ '50' ] } };
		const forced = { forcedCategories: { fixture_internal: [ 50 ] } };
		expect( ( await render( archive( filter, state ) ) ).ids ).toEqual( all );
		expect( ( await render( archive( forced ) ) ).ids ).toEqual( all );
		const even = all.filter( ( id ) => Number( id ) % 2 === 0 );
		expect( ( await render( archive( { ...filter, className: ALLOWED }, state ) ) ).ids ).toEqual( even );
		expect( ( await render( archive( { ...forced, className: ALLOWED } ) ) ).ids ).toEqual( even );
	} );

	test( 'latest posts do not narrow to it', async () => {
		const all = ( await render( latest( {} ) ) ).ids;
		const selected = { selectedTaxonomies: { fixture_internal: [ 50 ] } };
		expect( ( await render( latest( selected ) ) ).ids ).toEqual( all );
		expect( ( await render( latest( { ...selected, className: ALLOWED } ) ) ).ids ).toEqual( all.filter( ( id ) => Number( id ) % 2 === 0 ) );
	} );

	test( 'the archive does not sort by it', async ( { request } ) => {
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
