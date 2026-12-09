import { getContext } from '@wordpress/interactivity';

/**
 * Parses required attributes from a filter element.
 *
 * @param {Event}               event      The event that triggered the filter change.
 * @param {HTMLElement}         ref        The filter element.
 * @param {Record<string, any>} attributes The filter element's attributes.
 * @return {Array} The filter type, taxonomy name, value and child flag.
 */
export const parseAttributes = ( event, ref, attributes ) => {
	const type = getNestedValue(
		attributes,
		[ 'data-filter-type' ],
		undefined
	);
	if ( type === 'dropdown' || type === 'multiselect' ) {
		const taxonomyName = getNestedValue(
			attributes,
			[ 'data-taxonomy' ],
			undefined
		);
		let value = getNestedValue( event, [ 'target', 'value' ], undefined );
		if ( type === 'multiselect' && event.target && event.target.multiple ) {
			value = Array.from( event.target.selectedOptions ).map(
				( option ) => option.value
			);
		}
		return [
			type,
			taxonomyName,
			value,
			getNestedValue( attributes, [ 'data-is-child' ], false ),
		];
	}
	const taxonomyName = getNestedValue(
		attributes,
		[ 'data-taxonomy' ],
		undefined
	);
	const value = getNestedValue( attributes, [ 'data-term' ], undefined );
	return [
		type,
		taxonomyName,
		value,
		getNestedValue( attributes, [ 'data-is-child' ], false ),
	];
};

/**
 * Gets a nested value from an object.
 *
 * @param {Record<any, any>} obj          The object to read from.
 * @param {string[]}         keys         The path of keys to follow.
 * @param {any}              defaultValue The value to return when a key is missing.
 * @return {unknown} The nested value.
 */
export const getNestedValue = ( obj, keys, defaultValue = undefined ) => {
	const key = keys.shift();
	if ( ! keys.length ) {
		return obj[ key ];
	}
	if ( ! obj[ key ] ) {
		return defaultValue;
	}
	return getNestedValue( obj[ key ], keys, defaultValue );
};

/**
 * Setups the filter for the given taxonomy key and name
 *
 * @param {Object} filters      The filters object
 * @param {string} taxonomyKey  The taxonomy key
 * @param {string} taxonomyName The taxonomy name
 */
export const setupFilter = ( filters, taxonomyKey, taxonomyName ) => {
	if ( ! filters[ taxonomyKey ] ) {
		filters[ taxonomyKey ] = {};
	}
	if ( ! filters[ taxonomyKey ][ taxonomyName ] ) {
		filters[ taxonomyKey ][ taxonomyName ] = [];
	}
};

/**
 * Handles toggle buttons (multiple can be selected at a time)
 *
 * @param {Object} filters      The filters object
 * @param {string} taxonomyKey  The taxonomy key
 * @param {string} taxonomyName The taxonomy name
 * @param {any}    value        The value to filter by.
 *
 * @return {void}
 */
export const handleToggle = ( filters, taxonomyKey, taxonomyName, value ) => {
	if ( filters[ taxonomyKey ][ taxonomyName ].includes( value ) ) {
		filters[ taxonomyKey ][ taxonomyName ] = filters[ taxonomyKey ][
			taxonomyName
		].filter( ( item ) => item !== value );
	} else {
		filters[ taxonomyKey ][ taxonomyName ] = [
			...( filters[ taxonomyKey ][ taxonomyName ] || [] ),
			value,
		];
	}
};

/**
 * Whether a filter value names a child term of a hierarchical taxonomy. The
 * value is a term id, or a term slug when the jcore_dynamic_archive_taxonomy_field_type
 * filter switches the archive to slugs, so both are compared.
 *
 * @param {string} taxonomyName The taxonomy name.
 * @param {any}    value        The filter value.
 * @return {boolean} True for a child term.
 */
export const isChildTerm = ( taxonomyName, value ) => {
	const taxonomy = getContext().terms?.[ taxonomyName ];
	if ( ! taxonomy?.hierarchical ) {
		return false;
	}
	return ( taxonomy.terms ?? [] ).some(
		( term ) =>
			term.isChild &&
			( String( term.id ) === String( value ) || term.slug === value )
	);
};

/**
 * Handles radio buttons (only one can be selected at a time)
 *
 * @param {Object} filters      The filters object
 * @param {string} taxonomyKey  The taxonomy key
 * @param {string} taxonomyName The taxonomy name
 * @param {any}    value        The value to filter by.
 *
 * @return {void}
 */
export const handleRadio = ( filters, taxonomyKey, taxonomyName, value ) => {
	// If value is empty, clear the filter.
	if ( ! value ) {
		filters[ taxonomyKey ][ taxonomyName ] = [];
		return;
	}
	const isChild = isChildTerm( taxonomyName, value );
	// If the value is already in the filters, remove it
	if ( filters[ taxonomyKey ][ taxonomyName ].includes( value ) ) {
		// If the value is a child, then only remove the child (since we don't want to remove the parent)
		if ( isChild ) {
			filters[ taxonomyKey ][ taxonomyName ] = filters[ taxonomyKey ][
				taxonomyName
			].filter( ( term ) => term !== value );
			return;
		}
		filters[ taxonomyKey ][ taxonomyName ] = [];
	} else if ( isChild ) {
		// If the value is a child term, then add it (don't overwrite the parent)
		filters[ taxonomyKey ][ taxonomyName ] = [
			...( filters[ taxonomyKey ][ taxonomyName ] || [] ),
			value,
		];
	} else {
		// If the value is a parent term, then overwrite the filters.
		filters[ taxonomyKey ][ taxonomyName ] = [ value ];
	}
};

export const handleText = ( filters, taxonomyKey, value ) => {
	if ( ! value ) {
		filters[ taxonomyKey ] = [];
		return;
	}
	filters[ taxonomyKey ] = value;
};
