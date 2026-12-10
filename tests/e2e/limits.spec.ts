import { test, expect } from '@playwright/test';
import { fetchRendered, extractRecords } from './support/expect';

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
