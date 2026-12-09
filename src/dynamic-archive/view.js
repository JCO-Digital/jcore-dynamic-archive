import {
	getContext,
	getElement,
	getServerContext,
	splitTask,
	store,
	withScope,
} from '@wordpress/interactivity';
import qs from 'qs';
import { cloneDeep } from 'es-toolkit/object';

/** @typedef {string} TaxonomyName */
/** @typedef {string} FilterName */
/** @typedef {string[]|number[]} TaxonomyValues */
/** @typedef {Record<TaxonomyName, TaxonomyValues>} TaxonomyState */
/** @typedef {Record<FilterName, TaxonomyState>} FilterState */

/**
 * Returns the URL parameter prefix of an archive block. Each block has its own
 * in its context. state.prefix holds only the prefix of the last block on the
 * page, so it is a fallback for contexts filtered without paramPrefix.
 *
 * @param {Object} context The block's interactivity context.
 * @return {string} The parameter prefix, for example dynamic-archive-abc123.
 */
const getParamPrefix = ( context ) => context.paramPrefix ?? state.prefix;

/** How long typing must pause before a search navigates, in milliseconds. */
const SEARCH_DELAY = 500;

/**
 * Pending search timers, one per archive (keyed by parameter prefix), so typing
 * in one archive's search field does not cancel another archive's search.
 *
 * @type {Map<string, number>}
 */
const searchTimers = new Map();

/**
 * Removers for the document listeners of open multiselects, keyed by the
 * multiselect element.
 *
 * @type {WeakMap<Element, Function>}
 */
const multiselectListeners = new WeakMap();

/**
 * Closes an open multiselect on a click outside it or on Escape. This lives in
 * the store, not in a template directive, so themes with their own copy of
 * filter-multiselect.twig get it too.
 *
 * @param {Element} root    The .jcore-multiselect element.
 * @param {Element} toggle  The element that opens and closes the dropdown.
 * @param {Object}  context The multiselect's interactivity context.
 */
const watchMultiselect = ( root, toggle, context ) => {
	const listeners = {
		click( event ) {
			if ( ! root.isConnected ) {
				listeners.stop();
			} else if ( ! root.contains( event.target ) ) {
				listeners.close();
			}
		},
		keydown( event ) {
			if ( event.key !== 'Escape' ) {
				return;
			}
			if ( ! root.isConnected ) {
				listeners.stop();
				return;
			}
			const hadFocus = root.contains( event.target );
			listeners.close();
			if ( hadFocus ) {
				toggle.focus();
			}
		},
		close() {
			context.isOpen = false;
			listeners.stop();
		},
		stop() {
			document.removeEventListener( 'click', listeners.click, true );
			document.removeEventListener( 'keydown', listeners.keydown, true );
			multiselectListeners.delete( root );
		},
	};
	document.addEventListener( 'click', listeners.click, true );
	document.addEventListener( 'keydown', listeners.keydown, true );
	multiselectListeners.set( root, listeners.stop );
};

const buildParamName = ( prefix, name ) => {
	return name ? `${ prefix }-${ name }` : prefix;
};

const isValidLink = ( ref ) =>
	ref &&
	ref instanceof window.HTMLAnchorElement &&
	ref.href &&
	( ! ref.target || ref.target === '_self' ) &&
	ref.origin === window.location.origin;

const isValidEvent = ( event ) =>
	event.button === 0 && // Left clicks only.
	! event.metaKey && // Open in new tab (Mac).
	! event.ctrlKey && // Open in new tab (Windows).
	! event.altKey && // Download.
	! event.shiftKey &&
	! event.defaultPrevented;

/**
 * Parses required attributes from a filter element.
 *
 * @param {Event}               event      The event that triggered the filter change.
 * @param {HTMLElement}         ref        The filter element.
 * @param {Record<string, any>} attributes The filter element's attributes.
 * @return {Array} The filter type, taxonomy name, value and child flag.
 */
const parseAttributes = ( event, ref, attributes ) => {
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
 * Builds a filter url for the dynamic archive block.
 *
 * @param {Object}        args                  The filter arguments.
 * @param {string}        args.paramPrefix      The block's URL parameter prefix.
 * @param {boolean}       args.isInfiniteScroll Whether the block is infinite scroll.
 * @param {string|number} args.currentPage      The current page number.
 * @param {string}        args.type             The type of filter to apply.
 * @param {FilterState}   args.filterState      The filter state to update.
 * @param {string}        args.taxonomyName     The taxonomy name to filter by.
 * @param {any}           args.value            The value to filter by.
 * @param {boolean}       args.skipSetup        Whether to skip setting up the taxonomy filter.
 * @param {string}        args.paramName        The URL parameter name suffix.
 * @return {string} The url to navigate to.
 */
const buildFilterUrl = ( {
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
 * Gets a nested value from an object.
 *
 * @param {Record<any, any>} obj          The object to read from.
 * @param {string[]}         keys         The path of keys to follow.
 * @param {any}              defaultValue The value to return when a key is missing.
 * @return {unknown} The nested value.
 */
const getNestedValue = ( obj, keys, defaultValue = undefined ) => {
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
const setupFilter = ( filters, taxonomyKey, taxonomyName ) => {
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
const handleToggle = ( filters, taxonomyKey, taxonomyName, value ) => {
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
const isChildTerm = ( taxonomyName, value ) => {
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
const handleRadio = ( filters, taxonomyKey, taxonomyName, value ) => {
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

const handleText = ( filters, taxonomyKey, value ) => {
	if ( ! value ) {
		filters[ taxonomyKey ] = [];
		return;
	}
	filters[ taxonomyKey ] = value;
};

const { state } = store( 'jcore/dynamic-archive', {
	state: {
		get children() {
			const context = getContext();
			if ( ! context.terms ) {
				return {};
			}
			return Object.entries( context.terms ).reduce(
				( acc, [ taxonomyName, taxonomy ] ) => {
					if ( ! taxonomy.hierarchical ) {
						return acc;
					}
					const children = taxonomy.terms
						.filter( ( term ) => term.isChild )
						.map( ( term ) => term.id );
					if ( children.length > 0 ) {
						acc[ taxonomyName ] = children;
					}
					return acc;
				},
				{}
			);
		},
		get filterTypes() {
			const context = getContext();
			if ( ! context.terms ) {
				return {};
			}
			return Object.entries( context.terms ).reduce(
				( acc, [ taxonomyName, taxonomy ] ) => {
					let types = {
						type: taxonomy.filterType,
					};
					if ( taxonomy.hierarchical ) {
						types = {
							...types,
							childType: taxonomy.filterTypeChild,
						};
					}
					acc[ taxonomyName ] = types;
					return acc;
				},
				{}
			);
		},
	},
	actions: {
		*sortChange( event ) {
			const context = getContext();
			const { filters } = context;
			const paramPrefix = getParamPrefix( context );
			const sortKey = buildParamName( paramPrefix, 'sort' );
			context.currentSort = event.target.value;
			filters[ sortKey ] = event.target.value;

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
			const newUrl = url.toString();

			context.isLoading = true;
			const { actions } = yield import(
				'@wordpress/interactivity-router'
			);
			yield actions.navigate( newUrl );
			context.isLoading = false;
		},
		toggleMultiselect( event ) {
			if ( event.target.closest( '.jcore-multiselect__pill' ) ) {
				return;
			}

			if ( event.type === 'keydown' ) {
				const isToggleKey =
					event.key === 'Enter' ||
					event.key === ' ' ||
					event.key === 'Spacebar';
				if ( ! isToggleKey ) {
					return;
				}
				event.preventDefault();
			}

			const context = getContext();
			const { ref } = getElement();
			const root = ref.closest( '.jcore-multiselect' ) ?? ref;
			context.isOpen = ! context.isOpen;
			multiselectListeners.get( root )?.();
			if ( context.isOpen ) {
				watchMultiselect( root, ref, context );
			}
		},
		searchMultiselect( event ) {
			const element = getElement();
			const dropdown = element.ref.closest( '.jcore-multiselect' );
			if ( ! dropdown ) {
				return;
			}
			const searchTerm = event.target.value.toLowerCase();

			const options = dropdown.querySelectorAll(
				'.jcore-multiselect__option'
			);
			options.forEach( ( option ) => {
				const termName = option.getAttribute( 'data-term-name' ) || '';
				if ( termName.includes( searchTerm ) ) {
					option.style.display = 'flex';
				} else {
					option.style.display = 'none';
				}
			} );
		},
		*filterChange( event ) {
			const element = getElement();
			const { attributes } = element;

			const isDisabled =
				getNestedValue( attributes, [ 'data-disabled' ], 'false' ) ===
					'true' ||
				getNestedValue( attributes, [ 'aria-disabled' ], 'false' ) ===
					'true';
			if ( isDisabled ) {
				return;
			}

			if ( event.type === 'keydown' ) {
				const isActivationKey =
					event.key === 'Enter' ||
					event.key === ' ' ||
					event.key === 'Spacebar';
				if ( ! isActivationKey ) {
					return;
				}
				event.preventDefault();
			}

			event.stopPropagation();
			// eslint-disable-next-line @wordpress/no-unused-vars-before-return -- One parse gives all three values; only the taxonomy name decides the early return.
			const [ type, taxonomyName, value ] = parseAttributes(
				event,
				element.ref,
				attributes
			);
			// Bail early if we don't have a taxonomy name.
			if ( ! taxonomyName ) {
				return;
			}
			const context = getContext();
			const { filters, isInfiniteScroll, currentPage } = context;
			// TODO: Figure out if we need this, or we can use the exported context in the functions.
			const newUrl = buildFilterUrl( {
				paramPrefix: getParamPrefix( context ),
				type,
				filterState: filters,
				taxonomyName,
				value,
				isInfiniteScroll,
				currentPage,
			} );
			context.isLoading = true;
			const { actions } = yield import(
				'@wordpress/interactivity-router'
			);
			yield actions.navigate( newUrl );
			context.isLoading = false;
		},
		searchInputChange( event ) {
			const input = event.target;
			const timerKey = getParamPrefix( getContext() );
			// Restart the wait on every keystroke: only the last one navigates.
			window.clearTimeout( searchTimers.get( timerKey ) );
			const search = withScope( async () => {
				searchTimers.delete( timerKey );
				const value = input.value;
				const context = getContext();

				const { filters, isInfiniteScroll, currentPage } = context;
				const newUrl = buildFilterUrl( {
					paramPrefix: getParamPrefix( context ),
					type: 'text',
					filterState: filters,
					value,
					isInfiniteScroll,
					currentPage,
					skipSetup: true,
					paramName: 'search',
				} );
				context.searchTerm = value;
				context.isLoading = true;
				const { actions } = await import(
					'@wordpress/interactivity-router'
				);
				await actions.navigate( newUrl );
				context.isLoading = false;
			} );
			searchTimers.set(
				timerKey,
				window.setTimeout( search, SEARCH_DELAY )
			);
		},
		*prefetchFilter() {
			const element = getElement();
			/** @type {HTMLLabelElement} */
			const ref = element.ref;
			if ( ref.tagName !== 'LABEL' ) {
				return;
			}
			const labelTarget = ref.htmlFor;
			const target = document.getElementById( labelTarget );
			if ( ! target ) {
				return;
			}
			const taxonomyName = target.getAttribute( 'data-taxonomy' );
			const value = target.getAttribute( 'data-term' );
			const type = target.getAttribute( 'data-filter-type' );
			if ( ! taxonomyName || ! value || ! type ) {
				return;
			}
			const context = getContext();
			const { filters, isInfiniteScroll, currentPage } = context;
			const fakeFilter = cloneDeep( filters );
			const newUrl = buildFilterUrl( {
				paramPrefix: getParamPrefix( context ),
				type,
				filterState: fakeFilter,
				taxonomyName,
				value,
				isInfiniteScroll,
				currentPage,
			} );
			context.isPrefetching = true;
			const { actions } = yield import(
				'@wordpress/interactivity-router'
			);
			yield actions.prefetch( newUrl );
			context.isPrefetching = false;
		},
		*pageChange( event ) {
			const element = getElement();
			/** @type {HTMLAnchorElement} */
			const ref = element.ref;
			if ( ! isValidLink( ref ) || ! isValidEvent( event ) ) {
				return;
			}
			const context = getContext();
			const parentEl = ref.closest(
				'[data-wp-interactive="jcore/dynamic-archive"]'
			);
			event.preventDefault();
			yield splitTask();
			context.isLoading = true;
			const { actions } = yield import(
				'@wordpress/interactivity-router'
			);
			yield actions.navigate( ref.href );
			context.isLoading = false;
			if ( ! context.isInfiniteScroll && parentEl ) {
				parentEl.scrollIntoView( {
					behavior: 'smooth',
				} );
			}
		},
		*prefetchPage( event ) {
			const element = getElement();
			/** @type {HTMLAnchorElement} */
			const ref = element.ref;
			if ( ! isValidLink( ref ) || ! isValidEvent( event ) ) {
				return;
			}
			const context = getContext();
			context.isPrefetching = true;
			const { actions } = yield import(
				'@wordpress/interactivity-router'
			);
			yield actions.prefetch( ref.href );
			context.isPrefetching = false;
		},
		*labelKeyDown( event ) {
			const element = getElement();
			/** @type {HTMLLabelElement} */
			const ref = element.ref;
			if ( ref.tagName !== 'LABEL' ) {
				return;
			}
			const target = ref.htmlFor;
			const input = document.getElementById( target );
			if ( ! input ) {
				return;
			}
			if ( event.keyCode === 13 || event.keyCode === 32 ) {
				input.click();
				event.preventDefault();
				event.stopPropagation();
			}
		},
	},
	callbacks: {
		updateServerContext() {
			// Handles updating the current page number from the server.
			const serverContext = getServerContext();
			if ( ! serverContext ) {
				return;
			}
			const context = getContext();
			if ( serverContext.currentPage ) {
				if ( ! isNaN( parseInt( serverContext.currentPage ) ) ) {
					context.currentPage = parseInt( serverContext.currentPage );
				}
			}
			if ( serverContext.terms ) {
				context.terms = serverContext.terms;
			}
			if ( serverContext.filters ) {
				context.filters = serverContext.filters;
			}
			if ( typeof serverContext.currentSort !== 'undefined' ) {
				context.currentSort = serverContext.currentSort;
			}
		},
	},
} );
