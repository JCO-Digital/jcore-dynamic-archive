import { __ } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import BlockPreview from '@/shared/components/BlockPreview';
import { requestState } from './view/url-state';
import {
	EVENTS,
	createHandler,
	openMultiselects,
	readArchiveContext,
	setMultiselectOpen,
} from './live-preview';

/**
 * The live preview of a Dynamic Archive block: filters, sort, search and
 * pagination work inside it.
 *
 * What a click chooses lives in a URL of the preview's own, which starts as
 * the page's URL and is never stored: not in the block attributes, not in the
 * post. Each change loads the preview again with the state that URL holds,
 * read with the same rules as the front end. The URL starts over when the
 * page or the block's instance id changes, or with "Reset the preview".
 *
 * @param {Object} props
 * @param {Object} props.attributes  The block attributes.
 * @param {Object} props.pageContext The page context (see usePreviewContext()).
 * @return {Element} The preview.
 */
export default function ArchivePreview( { attributes, pageContext } ) {
	const start = pageContext.url;
	const key = `${ start }|${ attributes.instanceId }`;
	const [ preview, setPreview ] = useState( { key, href: start } );
	const href = preview.key === key ? preview.href : start;
	const [ prefix, setPrefix ] = useState( null );
	const paramPrefix = prefix ?? `dynamic-archive-${ attributes.instanceId }`;

	const containerRef = useRef();
	const live = useRef( {
		context: null,
		controlModes: {},
		timers: new Map(),
	} );
	live.current.href = href;
	live.current.prefix = paramPrefix;
	live.current.navigate = ( url ) => setPreview( { key, href: url } );

	useEffect( () => {
		const container = containerRef.current;
		const state = live.current;
		state.container = container;
		const handler = createHandler( state );
		EVENTS.forEach( ( type ) =>
			container?.addEventListener( type, handler )
		);
		return () => {
			EVENTS.forEach( ( type ) =>
				container?.removeEventListener( type, handler )
			);
			state.timers.forEach( ( timer ) => clearTimeout( timer ) );
			state.timers.clear();
		};
	}, [] );

	const state = useMemo(
		() => requestState( new URL( href ).search, paramPrefix ),
		[ href, paramPrefix ]
	);

	return (
		<>
			<BlockPreview
				block="jcore/dynamic-archive"
				attributes={ attributes }
				state={ state }
				context={ { ...pageContext, url: href } }
				containerRef={ containerRef }
				onBeforeRender={ openMultiselects }
				onRender={ ( container, storeState, open ) => {
					const context = readArchiveContext( container );
					live.current.context = context;
					live.current.controlModes = storeState?.controlModes ?? {};
					if ( context?.paramPrefix ) {
						setPrefix( context.paramPrefix );
					}
					( open ?? [] ).forEach( ( name ) => {
						const root = container.querySelector( `.${ name }` );
						if ( root ) {
							setMultiselectOpen( root, true );
						}
					} );
				} }
			/>
			{ href !== start && (
				<Button
					variant="link"
					className="jcore-block-preview__reset"
					onClick={ () => setPreview( { key, href: start } ) }
				>
					{ __( 'Reset the preview', 'jcore-dynamic-archive' ) }
				</Button>
			) }
		</>
	);
}
