import {
	getContext,
	getElement,
	getServerContext,
	splitTask,
	store,
	withScope,
} from '@wordpress/interactivity';
import { cloneDeep } from 'es-toolkit/object';
import { getNestedValue, parseAttributes } from './view/filters';
import { buildFilterUrl, buildSortUrl } from './view/url-state';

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
			context.currentSort = event.target.value;
			const newUrl = buildSortUrl(
				paramPrefix,
				filters,
				event.target.value
			);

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
