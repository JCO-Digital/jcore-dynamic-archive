import { __ } from '@wordpress/i18n';
import { useLayoutEffect, useRef } from '@wordpress/element';
import { Notice, Placeholder, Spinner } from '@wordpress/components';
import usePreview from '../usePreview';

/**
 * Remembers which control in the preview has focus, so the focus, the caret
 * and any text typed since the request started survive the new markup.
 *
 * @param {Element} container The preview's container.
 * @return {Object|null} What to restore, or null.
 */
const rememberFocus = ( container ) => {
	const active = container.ownerDocument.activeElement;
	if ( ! active || ! active.id || ! container.contains( active ) ) {
		return null;
	}
	const isText = typeof active.selectionStart === 'number';
	return {
		id: active.id,
		value: isText ? active.value : undefined,
		start: isText ? active.selectionStart : undefined,
		end: isText ? active.selectionEnd : undefined,
	};
};

/**
 * Puts the focus back on the control with the same id in the new markup.
 *
 * @param {Element}     container The preview's container.
 * @param {Object|null} focus     What rememberFocus() returned.
 */
const restoreFocus = ( container, focus ) => {
	if ( ! focus ) {
		return;
	}
	const element = container.ownerDocument.getElementById( focus.id );
	if ( ! element || ! container.contains( element ) ) {
		return;
	}
	if ( focus.value !== undefined && element.value !== focus.value ) {
		element.value = focus.value;
	}
	element.focus( { preventScroll: true } );
	if ( focus.start !== undefined ) {
		element.setSelectionRange?.( focus.start, focus.end );
	}
};

/**
 * The server-rendered preview of a block, loaded from the preview route.
 *
 * The previous markup stays on screen, dimmed, while the next one loads; an
 * error shows above the last markup that loaded. The markup is written into
 * the container directly (not through React), so the parent can handle the
 * events in it, see `onRender`.
 *
 * @param {Object}   props
 * @param {string}   props.block          The block name.
 * @param {Object}   props.attributes     The block attributes.
 * @param {Object}   props.state          The filter state for the route.
 * @param {Object}   props.context        The page context for the route.
 * @param {Function} props.onBeforeRender Called with the container before new
 *                                        markup replaces the old; its return
 *                                        value goes to `onRender`.
 * @param {Function} props.onRender       Called with the container, the store
 *                                        state the block set, and what
 *                                        `onBeforeRender` returned, after new
 *                                        markup is in place.
 * @param {Object}   props.containerRef   Ref for the container element.
 * @return {Element} The preview.
 */
export default function BlockPreview( {
	block,
	attributes,
	state = {},
	context = {},
	onBeforeRender,
	onRender,
	containerRef,
} ) {
	const {
		html,
		state: storeState,
		error,
		isLoading,
	} = usePreview( {
		block,
		attributes,
		state,
		context,
	} );
	const ownRef = useRef();
	const ref = containerRef ?? ownRef;
	const callbacks = useRef( {} );
	callbacks.current = { onBeforeRender, onRender, storeState };

	useLayoutEffect( () => {
		const container = ref.current;
		if ( ! container || html === null ) {
			return;
		}
		const focus = rememberFocus( container );
		const kept = callbacks.current.onBeforeRender?.( container );
		container.innerHTML = html;
		restoreFocus( container, focus );
		callbacks.current.onRender?.(
			container,
			callbacks.current.storeState,
			kept
		);
	}, [ html, ref ] );

	return (
		<div
			className={ `jcore-block-preview${
				isLoading && html !== null ? ' is-busy' : ''
			}` }
			aria-busy={ isLoading }
		>
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
			{ html === null && ! error && (
				<Placeholder>
					<Spinner />
				</Placeholder>
			) }
			{ html === '' && ! isLoading && (
				<Placeholder
					label={ __(
						'Nothing to show with these settings.',
						'jcore-dynamic-archive'
					) }
				/>
			) }
			<div
				ref={ ref }
				className="jcore-block-preview__content"
				hidden={ html === null }
			/>
		</div>
	);
}
