/**
 * The filter controls and sort options registered in PHP (see the
 * `jcore_dynamic_archive_register` action), which the plugin prints before
 * the editor script as `window.jcoreDynamicArchiveRegistry`.
 */
import { __ } from '@wordpress/i18n';

/**
 * Labels of the plugin's own controls, translated with the editor script's
 * translations as before.
 *
 * @return {Object<string, string>} Label by control id.
 */
const builtInControlLabels = () => ( {
	checkbox: __( 'Checkbox', 'jcore-dynamic-archive' ),
	radio: __( 'Radio', 'jcore-dynamic-archive' ),
	dropdown: __( 'Dropdown', 'jcore-dynamic-archive' ),
	multiselect: __( 'Multiselect', 'jcore-dynamic-archive' ),
	range: __( 'Range', 'jcore-dynamic-archive' ),
} );

/**
 * Modes of the plugin's own controls, for a page without registry data.
 */
const BUILT_IN_MODES = {
	checkbox: 'toggle',
	radio: 'single',
	dropdown: 'single',
	multiselect: 'set',
	range: 'range',
};

/**
 * Labels of the plugin's own sort options, translated with the editor
 * script's translations as before.
 *
 * @return {Object<string, string>} Label by sort option id.
 */
const builtInSortLabels = () => ( {
	'date-DESC': __( 'Date ↓', 'jcore-dynamic-archive' ),
	'date-ASC': __( 'Date ↑', 'jcore-dynamic-archive' ),
	'title-ASC': __( 'Title ↑', 'jcore-dynamic-archive' ),
	'title-DESC': __( 'Title ↓', 'jcore-dynamic-archive' ),
} );

/**
 * The printed registry data, or an empty object without it.
 *
 * @return {Object} The data.
 */
const registry = () =>
	( typeof window !== 'undefined' && window.jcoreDynamicArchiveRegistry ) ||
	{};

/**
 * Registered entries with the plugin's own labels for its own ids.
 *
 * @param {Array|undefined}        entries `{ id, label }` entries.
 * @param {Object<string, string>} labels  The plugin's own labels.
 * @return {Array<{label: string, value: string}>} Select options.
 */
const toOptions = ( entries, labels ) =>
	( Array.isArray( entries )
		? entries
		: Object.keys( labels ).map( ( id ) => ( { id } ) )
	).map( ( entry ) => ( {
		label: labels[ entry.id ] ?? entry.label ?? entry.id,
		value: entry.id,
	} ) );

/**
 * The controls a filter of the given source can use, in registration order.
 *
 * @param {string} source The filter source id.
 * @return {Array<{label: string, value: string}>} Select options.
 */
export const filterControlOptions = ( source = 'taxonomy' ) => {
	const { controls, filterSources } = registry();
	const allowed = Array.isArray( filterSources )
		? filterSources.find( ( entry ) => entry.id === source )?.controls
		: undefined;
	const entries = Array.isArray( controls )
		? controls.filter(
				( control ) =>
					! Array.isArray( allowed ) || allowed.includes( control.id )
		  )
		: undefined;
	return toOptions( entries, builtInControlLabels() );
};

/**
 * The mode of a control: `toggle`, `single`, `set` or `range`.
 *
 * @param {string} id The control id.
 * @return {string|undefined} The mode, or undefined for an unknown control.
 */
export const controlMode = ( id ) => {
	const { controls } = registry();
	const entry = Array.isArray( controls )
		? controls.find( ( control ) => control.id === id )
		: undefined;
	return entry?.mode ?? BUILT_IN_MODES[ id ];
};

/**
 * The filter sources a `filters` entry can use, in registration order. The
 * taxonomy source is set up with the block's taxonomy settings instead.
 *
 * @return {Array<{label: string, value: string}>} Select options.
 */
export const filterSourceOptions = () => {
	const { filterSources } = registry();
	return ( Array.isArray( filterSources ) ? filterSources : [] )
		.filter( ( entry ) => entry?.id && entry.id !== 'taxonomy' )
		.map( ( entry ) => ( {
			label: entry.label ?? entry.id,
			value: entry.id,
		} ) );
};

/**
 * The registered sort options, in registration order. The taxonomy options
 * are generated per post type and are not part of this list.
 *
 * @return {Array<{label: string, value: string}>} Options.
 */
export const registeredSortOptions = () =>
	toOptions( registry().sortOptions, builtInSortLabels() );
