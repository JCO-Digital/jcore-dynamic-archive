import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';

/** The preview route. */
export const PREVIEW_PATH = '/jcore-dynamic-archive/v1/preview';

/** How long settings must stay unchanged before the preview reloads, in ms. */
export const PREVIEW_DELAY = 300;

/**
 * The attributes the server knows for a block, printed by the plugin before
 * the editor scripts. Attributes another plugin added only in JavaScript are
 * left out, because the route refuses attributes the block type does not
 * register.
 *
 * @param {string} block      The block name.
 * @param {Object} attributes The block's attributes.
 * @return {Object} The attributes to send.
 */
export const serverAttributes = ( block, attributes ) => {
	const known =
		typeof window !== 'undefined' &&
		window.jcoreDynamicArchivePreview?.attributes?.[ block ];
	if ( ! Array.isArray( known ) ) {
		return attributes;
	}
	return Object.fromEntries(
		Object.entries( attributes ).filter(
			( [ name, value ] ) => known.includes( name ) && value !== undefined
		)
	);
};

/**
 * A readable message for a failed preview request.
 *
 * @param {Object} error What apiFetch rejected with.
 * @return {string} The message.
 */
export const errorMessage = ( error ) => {
	const details = Object.values( error?.data?.params ?? {} ).filter(
		( detail ) => typeof detail === 'string'
	);
	const message =
		typeof error?.message === 'string' && error.message
			? error.message
			: __( 'The preview could not be loaded.', 'jcore-dynamic-archive' );
	return [ message, ...details ].join( ' ' );
};

/**
 * Loads the preview of a block from the preview route.
 *
 * The last markup that loaded stays until the next one has loaded, so the
 * preview never goes blank. Changes are debounced, and a request is aborted
 * when a newer one starts, so a slow, stale response never replaces a newer
 * one. A failed request keeps the last markup and reports the error.
 *
 * @param {Object} request            What to render.
 * @param {string} request.block      The block name.
 * @param {Object} request.attributes The block attributes.
 * @param {Object} request.state      The filter state (`Request_State`).
 * @param {Object} request.context    The page context (`Page_Context`).
 * @return {{html: string|null, state: Object, error: string|null, isLoading: boolean}}
 * The markup (null before the first load), the store state the block set, the
 * last error and whether a request is running.
 */
export default function usePreview( { block, attributes, state, context } ) {
	const [ result, setResult ] = useState( {
		html: null,
		state: {},
		error: null,
	} );
	const [ isLoading, setIsLoading ] = useState( false );
	const hasLoaded = useRef( false );

	// Compared as text: the objects are rebuilt on every render.
	const body = JSON.stringify( {
		block,
		attributes: serverAttributes( block, attributes ),
		state,
		context,
	} );

	useEffect( () => {
		const controller = new AbortController();
		let current = true;
		const load = () => {
			setIsLoading( true );
			apiFetch( {
				path: PREVIEW_PATH,
				method: 'POST',
				data: JSON.parse( body ),
				signal: controller.signal,
			} )
				.then( ( response ) => {
					if ( ! current ) {
						return;
					}
					hasLoaded.current = true;
					setResult( {
						html:
							typeof response?.html === 'string'
								? response.html
								: '',
						state: response?.state ?? {},
						error: null,
					} );
					setIsLoading( false );
				} )
				.catch( ( error ) => {
					if ( ! current || error?.name === 'AbortError' ) {
						return;
					}
					setResult( ( previous ) => ( {
						...previous,
						error: errorMessage( error ),
					} ) );
					setIsLoading( false );
				} );
		};
		const timer = setTimeout( load, hasLoaded.current ? PREVIEW_DELAY : 0 );
		return () => {
			current = false;
			clearTimeout( timer );
			controller.abort();
		};
	}, [ body ] );

	return { ...result, isLoading };
}
