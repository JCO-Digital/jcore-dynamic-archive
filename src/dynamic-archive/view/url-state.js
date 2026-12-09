import qs from 'qs';
import { handleRadio, handleText, handleToggle, setupFilter } from './filters';

export const buildParamName = ( prefix, name ) => {
	return name ? `${ prefix }-${ name }` : prefix;
};

/**
 * Builds a filter url for the dynamic archive block.
 *
 * @param {Object}        args                  The filter arguments.
 * @param {string}        args.paramPrefix      The block's URL parameter prefix.
 * @param {boolean}       args.isInfiniteScroll Whether the block is infinite scroll.
 * @param {string|number} args.currentPage      The current page number.
 * @param {string}        args.type             The type of filter to apply.
 * @param {Object}        args.filterState      The filter state to update.
 * @param {string}        args.taxonomyName     The taxonomy name to filter by.
 * @param {any}           args.value            The value to filter by.
 * @param {boolean}       args.skipSetup        Whether to skip setting up the taxonomy filter.
 * @param {string}        args.paramName        The URL parameter name suffix.
 * @return {string} The url to navigate to.
 */
export const buildFilterUrl = ( {
	paramPrefix,
	isInfiniteScroll,
	currentPage,
	type,
	filterState,
	taxonomyName = '',
	value,
	skipSetup = false,
	paramName = 'taxonomy',
} ) => {
	const taxonomyKey = buildParamName( paramPrefix, paramName );

	if ( ! skipSetup ) {
		setupFilter( filterState, taxonomyKey, taxonomyName );
	}

	switch ( type ) {
		case 'checkbox':
		case 'multiselect-pill':
			handleToggle( filterState, taxonomyKey, taxonomyName, value );
			break;
		case 'multiselect':
			filterState[ taxonomyKey ][ taxonomyName ] = value;
			break;
		case 'radio':
		case 'dropdown':
			handleRadio( filterState, taxonomyKey, taxonomyName, value );
			break;
		case 'text':
			handleText( filterState, taxonomyKey, value );
			break;
		default:
			break;
	}

	const url = new URL( window.location.href );
	const parsedUrl = qs.parse( url.search.replaceAll( '?', '' ) );
	const urlState = {
		...parsedUrl,
		...filterState,
	};
	const parsedPage = parseInt( currentPage );
	if ( isInfiniteScroll && ! isNaN( parsedPage ) && parsedPage > 1 ) {
		urlState[ buildParamName( paramPrefix, 'archive-paged' ) ] =
			currentPage;
	} else {
		delete urlState[ buildParamName( paramPrefix, 'archive-paged' ) ];
	}
	url.search = qs.stringify( urlState, {
		encode: false,
	} );
	return url.toString();
};

/**
 * Builds the url of a sort change, and stores the sort in the filters.
 *
 * @param {string} paramPrefix The block's URL parameter prefix.
 * @param {Object} filters     The filter state to update.
 * @param {string} value       The chosen sort option.
 * @return {string} The url to navigate to.
 */
export const buildSortUrl = ( paramPrefix, filters, value ) => {
	const sortKey = buildParamName( paramPrefix, 'sort' );
	filters[ sortKey ] = value;

	const url = new URL( window.location.href );
	const parsedUrl = qs.parse( url.search.replaceAll( '?', '' ) );
	const urlState = {
		...parsedUrl,
		...filters,
	};
	delete urlState[ buildParamName( paramPrefix, 'archive-paged' ) ];

	url.search = qs.stringify( urlState, {
		encode: false,
	} );
	return url.toString();
};
