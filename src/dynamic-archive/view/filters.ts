/**
 * Pure filter state rules: what a control's value does to the archive's
 * filter state, by the control's mode. Nothing here reads the DOM or the
 * Interactivity API; the store passes everything in.
 */
import type {
	ControlInput,
	FilterGroup,
	FilterMode,
	FilterState,
	FilterValue,
	TermsContext,
} from './types';

/**
 * The modes of the plugin's own controls, by `data-filter-type`. Themes'
 * overridden templates print these values, so they keep their meaning.
 * Controls registered in PHP add theirs through `state.controlModes`.
 */
export const BUILT_IN_MODES: Readonly< Record< string, FilterMode > > =
	Object.freeze( {
		checkbox: 'toggle',
		'multiselect-pill': 'toggle',
		multiselect: 'set',
		radio: 'single',
		dropdown: 'single',
		range: 'range',
	} );

/**
 * The mode of a control type.
 *
 * @param type   `data-filter-type`.
 * @param custom Modes of registered controls (`state.controlModes`).
 * @return The mode, or undefined for a type nobody registered.
 */
export const modeOf = (
	type: string | undefined,
	custom: Record< string, FilterMode > | undefined = {}
): FilterMode | undefined => {
	if ( ! type ) {
		return undefined;
	}
	if ( Object.prototype.hasOwnProperty.call( BUILT_IN_MODES, type ) ) {
		return BUILT_IN_MODES[ type ];
	}
	return custom && Object.prototype.hasOwnProperty.call( custom, type )
		? custom[ type ]
		: undefined;
};

/**
 * Whether a filter value names a child term of a hierarchical taxonomy. The
 * value is a term id, or a term slug when the jcore_dynamic_archive_taxonomy_field_type
 * filter switches the archive to slugs, so both are compared.
 *
 * @param terms `context.terms`.
 * @param name  The taxonomy name.
 * @param value The filter value.
 * @return True for a child term.
 */
export const isChildTerm = (
	terms: TermsContext | undefined,
	name: string,
	value: FilterValue
): boolean => {
	const taxonomy = terms?.[ name ];
	if ( ! taxonomy?.hierarchical ) {
		return false;
	}
	return ( taxonomy.terms ?? [] ).some(
		( term ) =>
			term.isChild &&
			( String( term.id ) === String( value ) || term.slug === value )
	);
};

const asList = ( values: FilterValue ): unknown[] =>
	( values as unknown[] ) || [];

/**
 * Toggle: switches one value on or off.
 *
 * @param values The current values.
 * @param value  The value to switch.
 * @return The new values.
 */
const toggle = ( values: FilterValue, value: FilterValue ): unknown[] =>
	asList( values ).includes( value )
		? asList( values ).filter( ( item ) => item !== value )
		: [ ...asList( values ), value ];

/**
 * Single: one value at a time. In a hierarchical taxonomy a child term is
 * added next to the selected parent, and choosing it again removes only the
 * child. An empty value ("Show all", "Select") clears the filter.
 *
 * @param values  The current values.
 * @param value   The chosen value.
 * @param isChild Whether the value names a child term.
 * @return The new values.
 */
const single = (
	values: FilterValue,
	value: FilterValue,
	isChild: boolean
): unknown[] => {
	if ( ! value ) {
		return [];
	}
	if ( asList( values ).includes( value ) ) {
		return isChild
			? asList( values ).filter( ( term ) => term !== value )
			: [];
	}
	return isChild ? [ ...asList( values ), value ] : [ value ];
};

/**
 * Range: `{ from, to }`, without empty ends; nothing set clears the filter.
 *
 * @param value The range the control gives.
 * @return The new value.
 */
const range = ( value: FilterValue ): FilterValue => {
	if ( ! value || typeof value !== 'object' || Array.isArray( value ) ) {
		return [];
	}
	const ends = Object.fromEntries(
		[ 'from', 'to' ]
			.map( ( end ) => [
				end,
				( value as Record< string, unknown > )[ end ],
			] )
			.filter(
				( [ , end ] ) => end !== undefined && end !== null && end !== ''
			)
	);
	return Object.keys( ends ).length > 0 ? ends : [];
};

/**
 * A copy of a parameter group that keeps its shape: an array (the server's
 * empty group) stays an array with the same named keys.
 *
 * @param group The group.
 * @return The copy.
 */
const copyGroup = ( group: unknown ): FilterGroup => {
	if ( ! group ) {
		return {};
	}
	if ( Array.isArray( group ) ) {
		return Object.assign( [], group ) as unknown as FilterGroup;
	}
	return { ...( group as FilterGroup ) };
};

export interface FilterChange {
	/** The full parameter name of the group, e.g. `dynamic-archive-3-taxonomy`. */
	key: string;
	/** The filter in the group: the taxonomy name. */
	name: string;
	/** How the control changes the values; undefined changes nothing. */
	mode: FilterMode | undefined;
	/** The value the control gives. */
	value: FilterValue;
	/** `context.terms`, for the parent/child rule. */
	terms?: TermsContext;
}

/**
 * Applies one control's value to the filter state.
 *
 * @param filters `context.filters`; not changed.
 * @param change  The change.
 * @return The new filter state. The group and the filter always exist in it,
 * even when the mode is unknown and nothing else changes.
 */
export const applyFilter = (
	filters: FilterState,
	change: FilterChange
): FilterState => {
	const { key, name, mode, value, terms } = change;
	const group = copyGroup( filters[ key ] );
	if ( ! group[ name ] ) {
		group[ name ] = [];
	}
	switch ( mode ) {
		case 'toggle':
			group[ name ] = toggle( group[ name ], value );
			break;
		case 'set':
			group[ name ] = value;
			break;
		case 'single':
			group[ name ] = single(
				group[ name ],
				value,
				!! value && isChildTerm( terms, name, value )
			);
			break;
		case 'range':
			group[ name ] = range( value );
			break;
		default:
			break;
	}
	return { ...filters, [ key ]: group };
};

/**
 * Sets the search text; an empty text is stored as an empty array, which
 * leaves the parameter out of the URL.
 *
 * @param filters `context.filters`; not changed.
 * @param key     The full search parameter name.
 * @param value   The search text.
 * @return The new filter state.
 */
export const setSearch = (
	filters: FilterState,
	key: string,
	value: string
): FilterState => ( { ...filters, [ key ]: value ? value : [] } );

/**
 * Sets the sort; an empty sort stays in the URL as `…-sort=`.
 *
 * @param filters `context.filters`; not changed.
 * @param key     The full sort parameter name.
 * @param value   The sort option.
 * @return The new filter state.
 */
export const setSort = (
	filters: FilterState,
	key: string,
	value: string
): FilterState => ( { ...filters, [ key ]: value } );

/**
 * The value of a range control: `{ from, to }` from the inputs marked with
 * `data-range-end` in the element marked `data-range` around the input that
 * changed. An empty input gives an empty end.
 *
 * @param target The input that changed.
 * @return The range.
 */
const readRange = ( target: Element | null ): Record< string, string > => {
	const container = target?.closest( '[data-range]' );
	const inputs = container
		? Array.from(
				container.querySelectorAll< HTMLInputElement >(
					'[data-range-end]'
				)
		  )
		: [ target as HTMLInputElement ].filter( Boolean );
	return inputs.reduce< Record< string, string > >( ( ends, input ) => {
		const end = input.getAttribute( 'data-range-end' );
		if ( end ) {
			ends[ end ] = input.value ?? '';
		}
		return ends;
	}, {} );
};

/**
 * Reads what a filter control says about itself: its type, taxonomy and
 * value. A dropdown and a multiselect give their value through the event
 * target (all selected options for a multiple select); an input marked with
 * `data-range-end` gives the range of its `data-range` container; every other
 * control carries it in `data-term`.
 *
 * @param event             The event that triggered the change.
 * @param elementAttributes The control element's attributes.
 * @return The control's type, taxonomy, value and child flag.
 */
export const readControl = (
	event: Event,
	elementAttributes: object
): ControlInput => {
	const attributes = elementAttributes as Record< string, unknown >;
	const type = attributes[ 'data-filter-type' ] as string | undefined;
	const name = attributes[ 'data-taxonomy' ] as string | undefined;
	const isChild = attributes[ 'data-is-child' ];
	if ( type === 'dropdown' || type === 'multiselect' ) {
		const target = event.target as HTMLSelectElement | null;
		let value: FilterValue = target ? target.value : undefined;
		if ( type === 'multiselect' && target && target.multiple ) {
			value = Array.from( target.selectedOptions ).map(
				( option ) => option.value
			);
		}
		return { type, name, value, isChild };
	}
	if ( attributes[ 'data-range-end' ] !== undefined ) {
		return {
			type,
			name,
			value: readRange( event.target as Element | null ),
			isChild,
		};
	}
	return { type, name, value: attributes[ 'data-term' ], isChild };
};

/**
 * Whether a control is switched off (`data-disabled` or `aria-disabled`).
 *
 * @param elementAttributes The control element's attributes.
 * @return True when it is.
 */
export const isDisabledControl = ( elementAttributes: object ): boolean => {
	const attributes = elementAttributes as Record< string, unknown >;
	return (
		( attributes[ 'data-disabled' ] ?? 'false' ) === 'true' ||
		( attributes[ 'aria-disabled' ] ?? 'false' ) === 'true'
	);
};
