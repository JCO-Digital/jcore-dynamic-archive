/**
 * Pure rules for the block's `filters` attribute: the author, date and meta
 * filters shown after the taxonomy filters. Each entry is
 * `{ id, source, control, label?, … }`.
 *
 * The id names the filter in shared URLs
 * (`dynamic-archive-{instance}-filter[{id}][]`), so it is created once, is
 * unique within the block, and no edit here ever changes it.
 */

/** What an id may look like; the server ignores entries with another id. */
export const FILTER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * A new filter id: the source id (`author`), or with a number when the block
 * already uses that (`author-2`). Ids of taxonomy filters count as used, since
 * the filters share one template data map.
 *
 * @param {string}   source The filter source id.
 * @param {string[]} taken  Ids the block already uses.
 * @return {string} The id.
 */
export const createFilterId = ( source, taken = [] ) => {
	const base =
		String( source )
			.toLowerCase()
			.replace( /[^a-z0-9_-]+/g, '-' )
			.replace( /^-+|-+$/g, '' )
			.slice( 0, 48 ) || 'filter';
	const used = new Set( taken );
	if ( ! used.has( base ) ) {
		return base;
	}
	let number = 2;
	while ( used.has( `${ base }-${ number }` ) ) {
		number++;
	}
	return `${ base }-${ number }`;
};

/**
 * The ids a block uses: its taxonomy filters and its `filters` entries.
 *
 * @param {Array}    filters    The `filters` attribute.
 * @param {string[]} taxonomies The `taxonomies` attribute.
 * @return {string[]} The ids.
 */
export const usedIds = ( filters = [], taxonomies = [] ) => [
	...taxonomies,
	...filters.map( ( filter ) => filter?.id ).filter( Boolean ),
];

/**
 * Adds a filter at the end.
 *
 * @param {Array}    filters    The `filters` attribute.
 * @param {string}   source     The filter source id.
 * @param {Object}   settings   The rest of the entry, e.g. `{ control }`.
 * @param {string[]} taxonomies The `taxonomies` attribute.
 * @return {Array} The new attribute value.
 */
export const addFilter = (
	filters,
	source,
	settings = {},
	taxonomies = []
) => [
	...filters,
	{
		...settings,
		id: createFilterId( source, usedIds( filters, taxonomies ) ),
		source,
	},
];

/**
 * Changes the settings of one filter. Its id and source stay.
 *
 * @param {Array}  filters The `filters` attribute.
 * @param {number} index   The filter's position.
 * @param {Object} changes The settings to change; `undefined` removes one.
 * @return {Array} The new attribute value.
 */
export const updateFilter = ( filters, index, changes ) =>
	filters.map( ( filter, position ) => {
		if ( position !== index ) {
			return filter;
		}
		const next = {
			...filter,
			...changes,
			id: filter.id,
			source: filter.source,
		};
		Object.keys( next ).forEach( ( key ) => {
			if ( next[ key ] === undefined ) {
				delete next[ key ];
			}
		} );
		return next;
	} );

/**
 * Moves a filter up (-1) or down (1).
 *
 * @param {Array}  filters The `filters` attribute.
 * @param {number} index   The filter's position.
 * @param {number} offset  -1 or 1.
 * @return {Array} The new attribute value; unchanged at either end.
 */
export const moveFilter = ( filters, index, offset ) => {
	const target = index + offset;
	if ( target < 0 || target >= filters.length ) {
		return filters;
	}
	const next = [ ...filters ];
	[ next[ index ], next[ target ] ] = [ next[ target ], next[ index ] ];
	return next;
};

/**
 * Removes a filter.
 *
 * @param {Array}  filters The `filters` attribute.
 * @param {number} index   The filter's position.
 * @return {Array} The new attribute value.
 */
export const removeFilter = ( filters, index ) =>
	filters.filter( ( filter, position ) => position !== index );

/**
 * What a date filter shows: `year`, `month` or `range`. A range control
 * makes it a range; otherwise the granularity decides, `year` by default.
 *
 * @param {Object}   filter The entry.
 * @param {Function} modeOf The mode of a control id.
 * @return {string} `year`, `month` or `range`.
 */
export const dateShows = ( filter, modeOf ) => {
	if ( modeOf( filter.control ) === 'range' ) {
		return 'range';
	}
	return filter.granularity === 'month' ? 'month' : 'year';
};

/**
 * The controls a date filter can use for what it shows: range controls for a
 * range, the others for years and months.
 *
 * @param {Array<{label: string, value: string}>} controls The source's controls.
 * @param {string}                                shows    `year`, `month` or `range`.
 * @param {Function}                              modeOf   The mode of a control id.
 * @return {Array<{label: string, value: string}>} The controls.
 */
export const dateControls = ( controls, shows, modeOf ) =>
	controls.filter(
		( control ) =>
			( modeOf( control.value ) === 'range' ) === ( shows === 'range' )
	);

/**
 * The changes that make a date filter show years, months or a range: the
 * granularity, and a control that fits when the current one does not.
 *
 * @param {Object}                                filter   The entry.
 * @param {string}                                shows    `year`, `month` or `range`.
 * @param {Array<{label: string, value: string}>} controls The source's controls.
 * @param {Function}                              modeOf   The mode of a control id.
 * @return {Object} Changes for updateFilter().
 */
export const showDate = ( filter, shows, controls, modeOf ) => {
	const fitting = dateControls( controls, shows, modeOf );
	const control = fitting.some(
		( option ) => option.value === filter.control
	)
		? filter.control
		: fitting[ 0 ]?.value;
	return {
		control,
		granularity: shows === 'range' ? undefined : shows,
	};
};
