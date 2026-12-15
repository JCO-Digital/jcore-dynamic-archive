/**
 * Pure archive changes: what a filter, sort or search change does to a
 * block's filter state, and the URL it leads to. The store applies them to
 * the page; the editor preview applies them to its own, unsaved URL. Nothing
 * here reads the DOM, `window` or the Interactivity API.
 */
import { applyFilter, setSearch, setSort } from './filters';
import { buildParamName, filterUrl, sortUrl } from './url-state';
import type {
	ApplyFilterArgs,
	ArchiveContext,
	FilterState,
	TermsContext,
} from './types';

/** A change: the new filter state, the parameter that changed and the URL. */
export interface ArchiveChange {
	filters: FilterState;
	/** The full name of the parameter that changed. */
	key: string;
	url: string;
}

/**
 * The block's filter state after one control's value, and the URL it leads to.
 * With "load more" past page 1 the page stays; otherwise it goes back to 1.
 *
 * @param context The block's context.
 * @param prefix  The block's parameter prefix.
 * @param change  The filter, its value and how the value applies.
 * @param href    The current URL.
 * @return The change.
 */
export const filterChange = (
	context: ArchiveContext,
	prefix: string,
	change: Omit< ApplyFilterArgs, 'type' >,
	href: string
): ArchiveChange => {
	// A filter source that keeps its values elsewhere than `taxonomy` names
	// its parameter in its `context.terms` entry.
	const param =
		change.param ?? context.terms?.[ change.name ]?.param ?? 'taxonomy';
	const key = buildParamName( prefix, param );
	const filters = applyFilter( context.filters, {
		key,
		name: change.name,
		mode: change.mode,
		value: change.value,
		terms: context.terms as TermsContext | undefined,
	} );
	const url = filterUrl( {
		href,
		prefix,
		filters,
		isInfiniteScroll: context.isInfiniteScroll,
		currentPage: context.currentPage,
	} );
	return { filters, key, url };
};

/**
 * The block's filter state with a new sort, and the URL: always page 1.
 *
 * @param context The block's context.
 * @param prefix  The block's parameter prefix.
 * @param value   The sort option.
 * @param href    The current URL.
 * @return The change.
 */
export const sortChange = (
	context: ArchiveContext,
	prefix: string,
	value: string,
	href: string
): ArchiveChange => {
	const key = buildParamName( prefix, 'sort' );
	const filters = setSort( context.filters, key, value );
	return { filters, key, url: sortUrl( href, prefix, filters ) };
};

/**
 * The block's filter state with a new search text, and the URL. The page
 * follows the same rule as for a filter change.
 *
 * @param context The block's context.
 * @param prefix  The block's parameter prefix.
 * @param value   The search text.
 * @param href    The current URL.
 * @return The change.
 */
export const searchChange = (
	context: ArchiveContext,
	prefix: string,
	value: string,
	href: string
): ArchiveChange => {
	const key = buildParamName( prefix, 'search' );
	const filters = setSearch( context.filters, key, value );
	const url = filterUrl( {
		href,
		prefix,
		filters,
		isInfiniteScroll: context.isInfiniteScroll,
		currentPage: context.currentPage,
	} );
	return { filters, key, url };
};
