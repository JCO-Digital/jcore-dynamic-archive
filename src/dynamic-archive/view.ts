/**
 * The Dynamic Archive block's Interactivity API store (`jcore/dynamic-archive`).
 *
 * Action, callback and state names are public: themes' templates bind to them.
 * The rules live in view/: url-state.ts (filter state to URL), filters.ts
 * (what a control does to the filter state), navigation.ts (router calls and
 * loading flags) and dom.ts.
 */
import {
	getContext,
	getElement,
	getServerContext,
	splitTask,
	store,
	withScope,
} from '@wordpress/interactivity';
import {
	isActivationKey,
	isValidEvent,
	isValidLink,
	multiselectListeners,
	watchMultiselect,
} from './view/dom';
import {
	applyFilter,
	isDisabledControl,
	modeOf,
	readControl,
	setSearch,
	setSort,
} from './view/filters';
import { navigate, navigateAsync, prefetch } from './view/navigation';
import { buildParamName, filterUrl, sortUrl } from './view/url-state';
import type {
	ArchiveContext,
	FilterMode,
	FilterState,
	FilterValue,
	MultiselectContext,
	TermsContext,
} from './view/types';

/** How long typing must pause before a search navigates, in milliseconds. */
const SEARCH_DELAY = 500;

/**
 * Pending search timers, one per archive (keyed by parameter prefix), so typing
 * in one archive's search field does not cancel another archive's search.
 */
const searchTimers = new Map< string, number >();

interface ArchiveState {
	/** The parameter prefix of the last archive rendered on the page. */
	prefix: string;
	/** Modes of filter controls registered in PHP, by control id. */
	controlModes?: Record< string, FilterMode >;
	readonly children: Record< string, number[] >;
	readonly filterTypes: Record<
		string,
		{ type?: string; childType?: string }
	>;
}

/**
 * Returns the URL parameter prefix of an archive block. Each block has its own
 * in its context. state.prefix holds only the prefix of the last block on the
 * page, so it is a fallback for contexts filtered without paramPrefix.
 *
 * @param context The block's interactivity context.
 * @return The parameter prefix, for example dynamic-archive-abc123.
 */
const getParamPrefix = ( context: ArchiveContext ): string =>
	context.paramPrefix ?? state.prefix;

/**
 * The block's filter state after one control's value, and the URL it leads to.
 *
 * @param context The block's context.
 * @param type    `data-filter-type` of the control.
 * @param name    The taxonomy.
 * @param value   The value.
 * @return The new filter state and the URL.
 */
const filterChangeOf = (
	context: ArchiveContext,
	type: string | undefined,
	name: string,
	value: FilterValue
): { filters: FilterState; key: string; url: string } => {
	const prefix = getParamPrefix( context );
	const key = buildParamName( prefix, 'taxonomy' );
	const filters = applyFilter( context.filters, {
		key,
		name,
		mode: modeOf( type, state.controlModes ),
		value,
		terms: context.terms as TermsContext | undefined,
	} );
	const url = filterUrl( {
		href: window.location.href,
		prefix,
		filters,
		isInfiniteScroll: context.isInfiniteScroll,
		currentPage: context.currentPage,
	} );
	return { filters, key, url };
};

const { state } = store( 'jcore/dynamic-archive', {
	state: {
		get children() {
			const context = getContext< ArchiveContext >();
			if ( ! context.terms ) {
				return {};
			}
			return Object.entries( context.terms ).reduce<
				Record< string, number[] >
			>( ( acc, [ taxonomyName, taxonomy ] ) => {
				if ( ! taxonomy.hierarchical ) {
					return acc;
				}
				const children = ( taxonomy.terms ?? [] )
					.filter( ( term ) => term.isChild )
					.map( ( term ) => term.id );
				if ( children.length > 0 ) {
					acc[ taxonomyName ] = children;
				}
				return acc;
			}, {} );
		},
		get filterTypes() {
			const context = getContext< ArchiveContext >();
			if ( ! context.terms ) {
				return {};
			}
			return Object.entries( context.terms ).reduce<
				Record< string, { type?: string; childType?: string } >
			>( ( acc, [ taxonomyName, taxonomy ] ) => {
				let types: { type?: string; childType?: string } = {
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
			}, {} );
		},
	} as ArchiveState,
	actions: {
		*sortChange( event: Event ) {
			const context = getContext< ArchiveContext >();
			const paramPrefix = getParamPrefix( context );
			const value = ( event.target as HTMLSelectElement ).value;
			const sortKey = buildParamName( paramPrefix, 'sort' );
			context.currentSort = value;
			const filters = setSort( context.filters, sortKey, value );
			context.filters[ sortKey ] = filters[ sortKey ];
			const newUrl = sortUrl(
				window.location.href,
				paramPrefix,
				filters
			);

			yield* navigate( context, newUrl );
		},
		toggleMultiselect( event: Event ) {
			const target = event.target as Element;
			if ( target.closest( '.jcore-multiselect__pill' ) ) {
				return;
			}

			if ( event.type === 'keydown' ) {
				if ( ! isActivationKey( event as KeyboardEvent ) ) {
					return;
				}
				event.preventDefault();
			}

			const context = getContext< MultiselectContext >();
			const ref = getElement().ref as HTMLElement;
			const root = ref.closest( '.jcore-multiselect' ) ?? ref;
			context.isOpen = ! context.isOpen;
			multiselectListeners.get( root )?.();
			if ( context.isOpen ) {
				watchMultiselect( root, ref, context );
			}
		},
		searchMultiselect( event: Event ) {
			const element = getElement();
			const dropdown = element.ref?.closest( '.jcore-multiselect' );
			if ( ! dropdown ) {
				return;
			}
			const searchTerm = (
				event.target as HTMLInputElement
			 ).value.toLowerCase();

			const options = dropdown.querySelectorAll< HTMLElement >(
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
		*filterChange( event: Event ) {
			const { attributes } = getElement();

			if ( isDisabledControl( attributes ) ) {
				return;
			}

			if ( event.type === 'keydown' ) {
				if ( ! isActivationKey( event as KeyboardEvent ) ) {
					return;
				}
				event.preventDefault();
			}

			event.stopPropagation();
			const { type, name, value } = readControl( event, attributes );
			// Bail early if we don't have a taxonomy name.
			if ( ! name ) {
				return;
			}
			const context = getContext< ArchiveContext >();
			const { filters, key, url } = filterChangeOf(
				context,
				type,
				name,
				value
			);
			context.filters[ key ] = filters[ key ];
			yield* navigate( context, url );
		},
		searchInputChange( event: Event ) {
			const input = event.target as HTMLInputElement;
			const timerKey = getParamPrefix( getContext< ArchiveContext >() );
			// Restart the wait on every keystroke: only the last one navigates.
			window.clearTimeout( searchTimers.get( timerKey ) );
			const search = withScope( async () => {
				searchTimers.delete( timerKey );
				const value = input.value;
				const context = getContext< ArchiveContext >();
				const prefix = getParamPrefix( context );
				const key = buildParamName( prefix, 'search' );
				const filters = setSearch( context.filters, key, value );
				context.filters[ key ] = filters[ key ];
				const newUrl = filterUrl( {
					href: window.location.href,
					prefix,
					filters,
					isInfiniteScroll: context.isInfiniteScroll,
					currentPage: context.currentPage,
				} );
				context.searchTerm = value;
				await navigateAsync( context, newUrl );
			} );
			searchTimers.set(
				timerKey,
				window.setTimeout( search, SEARCH_DELAY )
			);
		},
		*prefetchFilter() {
			const ref = getElement().ref as HTMLLabelElement;
			if ( ref.tagName !== 'LABEL' ) {
				return;
			}
			const target = document.getElementById( ref.htmlFor );
			if ( ! target ) {
				return;
			}
			const name = target.getAttribute( 'data-taxonomy' );
			const value = target.getAttribute( 'data-term' );
			const type = target.getAttribute( 'data-filter-type' );
			if ( ! name || ! value || ! type ) {
				return;
			}
			const context = getContext< ArchiveContext >();
			// The filter state is not changed: this only warms the router's cache.
			const { url } = filterChangeOf( context, type, name, value );
			yield* prefetch( context, url );
		},
		*pageChange( event: MouseEvent ) {
			const ref = getElement().ref;
			if ( ! isValidLink( ref ) || ! isValidEvent( event ) ) {
				return;
			}
			const context = getContext< ArchiveContext >();
			const parentEl = ref.closest(
				'[data-wp-interactive="jcore/dynamic-archive"]'
			);
			event.preventDefault();
			yield splitTask();
			yield* navigate( context, ref.href );
			if ( ! context.isInfiniteScroll && parentEl ) {
				parentEl.scrollIntoView( {
					behavior: 'smooth',
				} );
			}
		},
		*prefetchPage( event: MouseEvent ) {
			const ref = getElement().ref;
			if ( ! isValidLink( ref ) || ! isValidEvent( event ) ) {
				return;
			}
			const context = getContext< ArchiveContext >();
			yield* prefetch( context, ref.href );
		},
		// A generator, as in 1.1, so the action keeps running the same way.
		*labelKeyDown( event: KeyboardEvent ) {
			const ref = getElement().ref as HTMLLabelElement;
			if ( ref.tagName !== 'LABEL' ) {
				return;
			}
			const input = document.getElementById( ref.htmlFor );
			if ( ! input ) {
				return;
			}
			// keyCode, as in 1.1: Enter and Space.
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
			const serverContext =
				getServerContext< Partial< ArchiveContext > >();
			if ( ! serverContext ) {
				return;
			}
			const context = getContext< ArchiveContext >();
			if ( serverContext.currentPage ) {
				if (
					! isNaN( parseInt( String( serverContext.currentPage ) ) )
				) {
					context.currentPage = parseInt(
						String( serverContext.currentPage )
					);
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
