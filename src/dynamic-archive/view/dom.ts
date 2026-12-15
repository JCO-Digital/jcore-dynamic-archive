/**
 * DOM helpers of the store: which clicks and links the archive handles, and
 * the outside-click and Escape handling of an open multiselect.
 */
import type { MultiselectContext } from './types';

/**
 * Whether a link can be followed by the router: a same-origin link that opens
 * in the same tab.
 *
 * @param ref The element.
 * @return True for such a link.
 */
export const isValidLink = ( ref: Element | null ): ref is HTMLAnchorElement =>
	!! ref &&
	ref instanceof window.HTMLAnchorElement &&
	!! ref.href &&
	( ! ref.target || ref.target === '_self' ) &&
	ref.origin === window.location.origin;

/**
 * Whether a click is a plain left click, not one that opens a new tab or
 * window or downloads.
 *
 * @param event The click.
 * @return True for a plain click.
 */
export const isValidEvent = ( event: MouseEvent ): boolean =>
	event.button === 0 && // Left clicks only.
	! event.metaKey && // Open in new tab (Mac).
	! event.ctrlKey && // Open in new tab (Windows).
	! event.altKey && // Download.
	! event.shiftKey &&
	! event.defaultPrevented;

/**
 * Whether a key press activates a control: Enter or Space.
 *
 * @param event The key press.
 * @return True for an activation key.
 */
export const isActivationKey = ( event: KeyboardEvent ): boolean =>
	event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar';

/**
 * Removers for the document listeners of open multiselects, keyed by the
 * multiselect element.
 */
export const multiselectListeners = new WeakMap< Element, () => void >();

/**
 * Closes an open multiselect on a click outside it or on Escape. This lives in
 * the store, not in a template directive, so themes with their own copy of
 * filter-multiselect.twig get it too.
 *
 * @param root    The .jcore-multiselect element.
 * @param toggle  The element that opens and closes the dropdown.
 * @param context The multiselect's interactivity context.
 */
export const watchMultiselect = (
	root: Element,
	toggle: HTMLElement,
	context: MultiselectContext
): void => {
	const listeners = {
		click( event: Event ) {
			if ( ! root.isConnected ) {
				listeners.stop();
			} else if ( ! root.contains( event.target as Node ) ) {
				listeners.close();
			}
		},
		keydown( event: KeyboardEvent ) {
			if ( event.key !== 'Escape' ) {
				return;
			}
			if ( ! root.isConnected ) {
				listeners.stop();
				return;
			}
			const hadFocus = root.contains( event.target as Node );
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
