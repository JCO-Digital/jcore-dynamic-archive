/**
 * Test helpers: one place that calls the front-end modules, so the expected
 * values in the tests stay the same while the modules change shape.
 */
import { applyFilter, modeOf, setSearch, setSort } from '../filters';
import {
	buildParamName,
	filterUrl as urlOf,
	sortUrl as sortUrlOf,
} from '../url-state';
import type { FilterMode, TermsContext } from '../types';

export type Terms = Record< string, unknown >;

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
 * @param modes  Modes of registered controls (`state.controlModes`).
 * @return The URL to navigate to and the filters after the change.
 */
export const filterUrl = (
	change: FilterCase,
	modes: Record< string, FilterMode > = {}
) => {
	const href = `http://localhost${ change.href }`;
	const filters = JSON.parse( JSON.stringify( change.filters ) );
	const next =
		change.paramName === 'search'
			? setSearch(
					filters,
					buildParamName( change.prefix, 'search' ),
					change.value as string
			  )
			: applyFilter( filters, {
					key: buildParamName(
						change.prefix,
						change.paramName ?? 'taxonomy'
					),
					name: change.taxonomy ?? '',
					mode: modeOf( change.type, modes ),
					value: change.value,
					terms: ( change.terms ?? {} ) as TermsContext,
			  } );
	const url = urlOf( {
		href,
		prefix: change.prefix,
		filters: next,
		isInfiniteScroll: change.isInfiniteScroll ?? false,
		currentPage: change.currentPage ?? 1,
	} );
	return { url: relative( url ), filters: plain( next ) };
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
	const state = setSort(
		JSON.parse( JSON.stringify( filters ) ),
		buildParamName( prefix, 'sort' ),
		value
	);
	const url = sortUrlOf( `http://localhost${ href }`, prefix, state );
	return { url: relative( url ), filters: plain( state ) };
};
