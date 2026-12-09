/**
 * Pure URL rules: the archive's filter state to the URL it navigates to.
 *
 * The URLs are public (docs/design.md section 3) and must stay byte-identical
 * to 1.1's, quirks included: arrays get indexed brackets (`[category][0]=10`),
 * nothing is percent-encoded, an empty sort stays as `…-sort=`, and with
 * "load more" a filter change keeps `…-archive-paged`. They are written by
 * `qs`, as before; the unit tests pin the output.
 *
 * The one exception is new in 1.2: the values of the `…-filter` parameter
 * (author, date and meta filters) are percent-encoded, because a meta value is
 * free text that may hold `&`, `#`, `+` or `=`.
 */
import qs from 'qs';
import type { FilterState } from './types';

/**
 * The full name of one of the block's URL parameters.
 *
 * @param prefix The block's parameter prefix, e.g. `dynamic-archive-3`.
 * @param name   The short name (`taxonomy`, `sort`, …), or empty for the prefix.
 * @return The name, e.g. `dynamic-archive-3-taxonomy`.
 */
export const buildParamName = ( prefix: string, name: string ): string => {
	return name ? `${ prefix }-${ name }` : prefix;
};

/**
 * The short name of the parameter whose values are percent-encoded.
 */
export const ENCODED_PARAM = 'filter';

/**
 * Percent-encodes every string in a value, keeping its shape (an array that
 * also carries named keys keeps them, as `qs` writes those too).
 *
 * @param value A parameter value.
 * @return The value with its strings encoded.
 */
const encodeStrings = ( value: unknown ): unknown => {
	if ( typeof value === 'string' ) {
		return encodeURIComponent( value );
	}
	if ( value && typeof value === 'object' ) {
		const copy: Record< string, unknown > = Array.isArray( value )
			? ( [] as unknown as Record< string, unknown > )
			: {};
		Object.entries( value ).forEach( ( [ key, item ] ) => {
			copy[ key ] = encodeStrings( item );
		} );
		return copy;
	}
	return value;
};

/**
 * Builds a URL from the current one: its query string merged with the given
 * parameters, which win.
 *
 * @param href   The current URL.
 * @param params Full parameter names to values; `[]` and `undefined` leave a
 *               parameter out, `''` writes it empty.
 * @param edit   Changes the merged parameters before they are written.
 * @return The new URL.
 */
const withParams = (
	href: string,
	params: FilterState,
	edit: ( state: Record< string, unknown > ) => void
): string => {
	const url = new URL( href );
	const parsedUrl = qs.parse( url.search.replaceAll( '?', '' ) );
	const urlState: Record< string, unknown > = {
		...parsedUrl,
		...params,
	};
	edit( urlState );
	// Every archive's `…-filter` parameter, this block's and the others' on the
	// page (qs.parse decoded theirs), so free-text values stay one parameter.
	Object.keys( urlState ).forEach( ( key ) => {
		if ( key.endsWith( `-${ ENCODED_PARAM }` ) ) {
			urlState[ key ] = encodeStrings( urlState[ key ] );
		}
	} );
	url.search = qs.stringify( urlState, {
		encode: false,
	} );
	return url.toString();
};

export interface FilterUrlArgs {
	/** The current URL. */
	href: string;
	/** The block's parameter prefix. */
	prefix: string;
	/** The filter state after the change. */
	filters: FilterState;
	/** Whether the block loads more instead of paging. */
	isInfiniteScroll: boolean;
	/** `context.currentPage`. */
	currentPage: number | string;
}

/**
 * The URL after a filter or search change. With "load more" past page 1 the
 * page stays (`…-archive-paged`); otherwise the archive goes back to page 1.
 *
 * @param args The current URL, the block and its new filter state.
 * @return The URL to navigate to.
 */
export const filterUrl = ( args: FilterUrlArgs ): string => {
	const { href, prefix, filters, isInfiniteScroll, currentPage } = args;
	return withParams( href, filters, ( urlState ) => {
		const pageKey = buildParamName( prefix, 'archive-paged' );
		const parsedPage = parseInt( String( currentPage ) );
		if ( isInfiniteScroll && ! isNaN( parsedPage ) && parsedPage > 1 ) {
			urlState[ pageKey ] = currentPage;
		} else {
			delete urlState[ pageKey ];
		}
	} );
};

/**
 * The URL after a sort change: always back to page 1.
 *
 * @param href    The current URL.
 * @param prefix  The block's parameter prefix.
 * @param filters The filter state with the new sort.
 * @return The URL to navigate to.
 */
export const sortUrl = (
	href: string,
	prefix: string,
	filters: FilterState
): string =>
	withParams( href, filters, ( urlState ) => {
		delete urlState[ buildParamName( prefix, 'archive-paged' ) ];
	} );

/**
 * The URL with some of the block's parameters set, for `actions.navigateWith`.
 * Nothing else changes: the page stays unless `archive-paged` is given.
 *
 * @param href    The current URL.
 * @param filters The block's filter state with the changed parameters.
 * @return The URL to navigate to.
 */
export const paramsUrl = ( href: string, filters: FilterState ): string =>
	withParams( href, filters, () => undefined );

/**
 * Prefixes short parameter names: `{ sort: 'title-ASC' }` becomes
 * `{ 'dynamic-archive-3-sort': 'title-ASC' }`.
 *
 * @param prefix The block's parameter prefix.
 * @param params Short names to values.
 * @return Full names to values.
 */
export const prefixParams = (
	prefix: string,
	params: Record< string, unknown >
): FilterState =>
	Object.fromEntries(
		Object.entries( params ).map( ( [ name, value ] ) => [
			buildParamName( prefix, name ),
			value,
		] )
	);
