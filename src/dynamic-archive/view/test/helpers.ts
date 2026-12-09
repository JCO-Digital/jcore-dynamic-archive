/**
 * Test helpers: one place that calls the front-end modules, so the expected
 * values in the tests stay the same while the modules change shape.
 */
import { buildFilterUrl, buildSortUrl } from '../url-state';

export type Terms = Record< string, unknown >;

export const mockContext: { terms?: Terms } = {};

// The parent/child radio rule reads `context.terms` through getContext().
// Virtual: the package is ESM only, which Jest cannot resolve here.
jest.mock(
	'@wordpress/interactivity',
	() => ( { getContext: () => mockContext } ),
	{ virtual: true }
);

/**
 * A taxonomy of the archive context, as the server prints it.
 *
 * @param hierarchical Whether child terms follow the parent/child rule.
 * @param terms        The terms: id, slug and whether it is a child term.
 * @return The taxonomy entry of `context.terms`.
 */
export const taxonomy = (
	hierarchical: boolean,
	terms: Array< [ number, string, boolean ] >
) => ( {
	hierarchical,
	terms: terms.map( ( [ id, slug, isChild ] ) => ( { id, slug, isChild } ) ),
} );

/** The terms of the all-controls fixture page that the rules depend on. */
export const fixtureTerms: Terms = {
	category: taxonomy( true, [
		[ 10, 'news', false ],
		[ 11, 'news-local', true ],
		[ 12, 'news-world', true ],
		[ 13, 'guides', false ],
		[ 14, 'guides-beginner', true ],
	] ),
	post_tag: taxonomy( false, [
		[ 20, 'alpha', false ],
		[ 21, 'beta', false ],
	] ),
	topic: taxonomy( true, [
		[ 30, 'design', false ],
		[ 33, 'engineering', false ],
		[ 34, 'engineering-backend', true ],
	] ),
	material: taxonomy( false, [
		[ 41, 'steel', false ],
		[ 42, 'wood', false ],
	] ),
};

/**
 * The filters an archive's context starts with when nothing is selected.
 *
 * @param prefix The block's parameter prefix.
 * @return The `filters` context entry.
 */
export const emptyFilters = ( prefix: string ) => ( {
	[ `${ prefix }-taxonomy` ]: [],
	[ `${ prefix }-sort` ]: '',
} );

export interface FilterCase {
	/** The page the visitor is on, path and query string. */
	href: string;
	/** The block's parameter prefix. */
	prefix: string;
	/** `context.filters` before the change. */
	filters: Record< string, unknown >;
	/** `context.terms`. */
	terms?: Terms;
	/** `data-filter-type` of the control. */
	type: string;
	/** `data-taxonomy`. */
	taxonomy?: string;
	/** The value the control gives. */
	value: unknown;
	isInfiniteScroll?: boolean;
	currentPage?: number | string;
	/** The URL parameter suffix, `taxonomy` or `search`. */
	paramName?: string;
}

const relative = ( url: string ) => url.replace( /^http:\/\/localhost/, '' );

/**
 * A copy of the filter state that shows what a snapshot would otherwise hide:
 * an array that also carries named keys (the server prints an empty taxonomy
 * group as `[]`, and the store then sets `[]['category']`) comes out as
 * `{ "Array": [ …items ], category: … }`.
 *
 * @param value The filter state.
 * @return The copy.
 */
export const plain = ( value: unknown ): unknown => {
	if ( Array.isArray( value ) ) {
		const named = Object.keys( value ).filter(
			( key ) => ! /^\d+$/.test( key )
		);
		const items = value.map( plain );
		if ( named.length === 0 ) {
			return items;
		}
		return Object.fromEntries( [
			[ 'Array', items ],
			...named.map( ( key ) => [
				key,
				plain(
					( value as unknown as Record< string, unknown > )[ key ]
				),
			] ),
		] );
	}
	if ( value && typeof value === 'object' ) {
		return Object.fromEntries(
			Object.entries( value ).map( ( [ key, item ] ) => [
				key,
				plain( item ),
			] )
		);
	}
	return value;
};

/**
 * Runs one filter change the way the store's filterChange and
 * searchInputChange actions do.
 *
 * @param change The change.
 * @return The URL to navigate to and the filters after the change.
 */
export const filterUrl = ( change: FilterCase ) => {
	window.history.replaceState( null, '', change.href );
	mockContext.terms = change.terms ?? {};
	const filters = JSON.parse( JSON.stringify( change.filters ) );
	const url = buildFilterUrl( {
		paramPrefix: change.prefix,
		isInfiniteScroll: change.isInfiniteScroll ?? false,
		currentPage: change.currentPage ?? 1,
		type: change.type,
		filterState: filters,
		taxonomyName: change.taxonomy,
		value: change.value,
		skipSetup: change.paramName === 'search',
		paramName: change.paramName ?? 'taxonomy',
	} );
	return { url: relative( url ), filters: plain( filters ) };
};

/**
 * Runs one sort change the way the store's sortChange action does.
 *
 * @param href    The page the visitor is on.
 * @param prefix  The block's parameter prefix.
 * @param filters `context.filters` before the change.
 * @param value   The chosen sort option.
 * @return The URL to navigate to and the filters after the change.
 */
export const sortUrl = (
	href: string,
	prefix: string,
	filters: Record< string, unknown >,
	value: string
) => {
	window.history.replaceState( null, '', href );
	const state = JSON.parse( JSON.stringify( filters ) );
	const url = buildSortUrl( prefix, state, value );
	return { url: relative( url ), filters: plain( state ) };
};
