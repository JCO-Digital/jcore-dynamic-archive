/**
 * The Dynamic Archive's controls inside the editor preview.
 *
 * The Interactivity API does not run in the editor canvas, so the preview
 * handles the events itself: it finds the store action an element binds to
 * an event (`data-wp-on--change="actions.filterChange"`), reads the control
 * from the same `data-*` attributes the front end reads, and computes the next
 * URL with the same pure modules as the store (view/changes.ts, view/filters.ts,
 * view/url-state.ts). The URL is the preview's own and is never saved; the
 * preview loads the block for it.
 */
import { filterChange, searchChange, sortChange } from './view/changes';
import { isDisabledControl, modeOf, readControl } from './view/filters';
import { isActivationKey, isValidEvent } from './view/dom';

/** The store namespace, as directives name it. */
export const STORE = 'jcore/dynamic-archive';

/** How long typing in the search must pause, as on the front end. */
export const SEARCH_DELAY = 500;

/** The events the preview listens to. */
export const EVENTS = [ 'click', 'change', 'input', 'keydown' ];

/**
 * The store action an element binds to an event type, or null.
 *
 * @param {Element} element The element.
 * @param {string}  type    The event type.
 * @return {string|null} The action name, e.g. `filterChange`.
 */
export const boundAction = ( element, type ) => {
	for ( const directive of [ 'data-wp-on--', 'data-wp-on-async--' ] ) {
		const value = element.getAttribute?.( directive + type );
		if ( ! value ) {
			continue;
		}
		const separator = value.indexOf( '::' );
		const namespace = separator > -1 ? value.slice( 0, separator ) : STORE;
		const path = separator > -1 ? value.slice( separator + 2 ) : value;
		const match = /^actions\.(\w+)$/.exec( path.trim() );
		return namespace === STORE && match ? match[ 1 ] : null;
	}
	return null;
};

/**
 * An element's attributes as an object, as the store's getElement() gives
 * them.
 *
 * @param {Element} element The element.
 * @return {Object} Attribute values by name.
 */
export const attributesOf = ( element ) =>
	Object.fromEntries(
		element
			.getAttributeNames()
			.map( ( name ) => [ name, element.getAttribute( name ) ] )
	);

/**
 * The archive's Interactivity API context, from the markup's
 * `data-wp-context` (the server's context, as the store starts with).
 *
 * @param {Element} container The preview's container.
 * @return {Object|null} The context, or null.
 */
export const readArchiveContext = ( container ) => {
	const root = container.querySelector(
		`[data-wp-interactive="${ STORE }"][data-wp-context]`
	);
	const value = root?.getAttribute( 'data-wp-context' ) ?? '';
	const json = value.startsWith( `${ STORE }::` )
		? value.slice( STORE.length + 2 )
		: value;
	try {
		const context = JSON.parse( json );
		return context && typeof context === 'object' ? context : null;
	} catch {
		return null;
	}
};

/**
 * The open multiselects, by the class that names their filter, so they can
 * stay open in the next markup.
 *
 * @param {Element} container The preview's container.
 * @return {string[]} Their filter classes.
 */
export const openMultiselects = ( container ) =>
	Array.from( container.querySelectorAll( '.jcore-multiselect.is-open' ) )
		.map( ( element ) =>
			Array.from( element.classList ).find( ( name ) =>
				name.endsWith( '__multiselect' )
			)
		)
		.filter( Boolean );

/**
 * Opens or closes a multiselect, as the store's `isOpen` binding would.
 *
 * @param {Element} root The `.jcore-multiselect` element.
 * @param {boolean} open Whether to open it.
 */
export const setMultiselectOpen = ( root, open ) => {
	root.classList.toggle( 'is-open', open );
	root.querySelector( '[role="combobox"]' )?.setAttribute(
		'aria-expanded',
		open ? 'true' : 'false'
	);
};

/**
 * Creates the event handler of one preview.
 *
 * @param {Object}   live              Mutable state, read at event time.
 * @param {Element}  live.container    The preview's container.
 * @param {Object}   live.context      The archive context (changed in place, as the store does).
 * @param {Object}   live.controlModes Modes of registered controls (`state.controlModes`).
 * @param {string}   live.href         The preview's current URL.
 * @param {string}   live.prefix       The block's parameter prefix.
 * @param {Function} live.navigate     Loads the preview for a URL.
 * @param {Map}      live.timers       Pending search timers.
 * @return {Function} The listener for EVENTS.
 */
export const createHandler = ( live ) => {
	const navigate = ( url ) => live.navigate( url );

	const actions = {
		filterChange( event, element ) {
			const attributes = attributesOf( element );
			if ( isDisabledControl( attributes ) ) {
				return false;
			}
			if ( event.type === 'keydown' ) {
				if ( ! isActivationKey( event ) ) {
					return false;
				}
				event.preventDefault();
			}
			const { type, name, value } = readControl( event, attributes );
			if ( ! name || ! live.context ) {
				return true;
			}
			const { filters, key, url } = filterChange(
				live.context,
				live.prefix,
				{ name, value, mode: modeOf( type, live.controlModes ) },
				live.href
			);
			live.context.filters[ key ] = filters[ key ];
			navigate( url );
			// The store stops the event here.
			return true;
		},
		sortChange( event ) {
			if ( ! live.context ) {
				return false;
			}
			const value = event.target.value;
			live.context.currentSort = value;
			const { filters, key, url } = sortChange(
				live.context,
				live.prefix,
				value,
				live.href
			);
			live.context.filters[ key ] = filters[ key ];
			navigate( url );
			return false;
		},
		searchInputChange( event ) {
			const input = event.target;
			clearTimeout( live.timers.get( 'search' ) );
			live.timers.set(
				'search',
				setTimeout( () => {
					live.timers.delete( 'search' );
					if ( ! live.context ) {
						return;
					}
					const { filters, key, url } = searchChange(
						live.context,
						live.prefix,
						input.value,
						live.href
					);
					live.context.filters[ key ] = filters[ key ];
					live.context.searchTerm = input.value;
					navigate( url );
				}, SEARCH_DELAY )
			);
			return false;
		},
		pageChange( event, element ) {
			if (
				element.tagName !== 'A' ||
				! element.href ||
				! isValidEvent( event )
			) {
				return false;
			}
			event.preventDefault();
			navigate( element.href );
			return false;
		},
		toggleMultiselect( event, element ) {
			if ( event.target.closest( '.jcore-multiselect__pill' ) ) {
				return false;
			}
			if ( event.type === 'keydown' ) {
				if ( ! isActivationKey( event ) ) {
					return false;
				}
				event.preventDefault();
			}
			const root = element.closest( '.jcore-multiselect' ) ?? element;
			setMultiselectOpen( root, ! root.classList.contains( 'is-open' ) );
			return false;
		},
		searchMultiselect( event, element ) {
			const dropdown = element.closest( '.jcore-multiselect' );
			const term = event.target.value.toLowerCase();
			dropdown
				?.querySelectorAll( '.jcore-multiselect__option' )
				.forEach( ( option ) => {
					const name = option.getAttribute( 'data-term-name' ) || '';
					option.style.display = name.includes( term )
						? 'flex'
						: 'none';
				} );
			return false;
		},
		labelKeyDown( event, element ) {
			if ( element.tagName !== 'LABEL' || ! element.htmlFor ) {
				return false;
			}
			// keyCode, as the store reads it: Enter and Space.
			if ( event.keyCode === 13 || event.keyCode === 32 ) {
				element.ownerDocument
					.getElementById( element.htmlFor )
					?.click();
				event.preventDefault();
				return true;
			}
			return false;
		},
	};

	return ( event ) => {
		const { container } = live;
		if ( ! container ) {
			return;
		}

		// As the store does for clicks outside an open multiselect and Escape.
		if (
			event.type === 'click' ||
			( event.type === 'keydown' && event.key === 'Escape' )
		) {
			container
				.querySelectorAll( '.jcore-multiselect.is-open' )
				.forEach( ( root ) => {
					if (
						event.type === 'keydown' ||
						! root.contains( event.target )
					) {
						setMultiselectOpen( root, false );
					}
				} );
		}

		// Every element from the target up binds its own action, as the
		// event bubbles through the directives on the front end.
		for (
			let element = event.target;
			element && element !== container;
			element = element.parentElement
		) {
			const action = actions[ boundAction( element, event.type ) ];
			if ( action && action( event, element ) ) {
				break;
			}
		}

		// Nothing in the preview may take the editor to another page.
		if ( event.type === 'click' && event.target.closest?.( 'a[href]' ) ) {
			event.preventDefault();
		}
	};
};
