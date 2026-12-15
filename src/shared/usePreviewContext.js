import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useMemo } from '@wordpress/element';
import { pageContext } from './preview-context';

/**
 * The page context of a block in the editor, for the preview route. See
 * pageContext().
 *
 * @param {string|undefined} templateSlug The `templateSlug` block context.
 * @return {Object} The context.
 */
export default function usePreviewContext( templateSlug ) {
	const { postId, link, taxonomies, viewable } = useSelect(
		( select ) => {
			const editor = select( 'core/editor' );
			const core = select( coreStore );
			const postType = editor?.getCurrentPostType?.();
			const type = postType ? core.getPostType( postType ) : undefined;
			const id = editor?.getCurrentPostId?.();
			return {
				// Templates, template parts and patterns are not a page.
				postId: type?.viewable && Number.isInteger( id ) ? id : 0,
				link: type?.viewable ? editor.getPermalink?.() : undefined,
				taxonomies: templateSlug
					? core.getTaxonomies( { per_page: -1 } )
					: undefined,
				viewable: templateSlug
					? ( core.getPostTypes( { per_page: -1 } ) ?? [] )
							.filter( ( entry ) => entry.viewable )
							.map( ( entry ) => entry.slug )
							.join( ',' )
					: '',
			};
		},
		[ templateSlug ]
	);

	return useMemo(
		() =>
			pageContext( {
				postId,
				link,
				templateSlug,
				taxonomies: taxonomies ?? [],
				isListable: ( slug ) => viewable.split( ',' ).includes( slug ),
				home: `${ window.location.origin }/`,
			} ),
		[ postId, link, templateSlug, taxonomies, viewable ]
	);
}
