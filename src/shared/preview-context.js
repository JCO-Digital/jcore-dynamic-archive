/**
 * The page context the editor sends to the preview route: where the block is
 * shown, standing in for the main query the front end reads.
 */
import getQueryContextFromTemplate from './useQueryContextFromTemplate';

/**
 * The query args a block that inherits the query takes over, for a template
 * slug: what the front end would inherit on a page that template renders,
 * without knowing which page that is. A term template (`category-news`,
 * `taxonomy-topic-design`) gives its term; a template for all terms of a
 * taxonomy, an author, a date, the blog, the search or the index gives the
 * post type only. Singular templates inherit nothing.
 *
 * @param {string|undefined} templateSlug The `templateSlug` block context.
 * @param {Array}            taxonomies   Taxonomy records (`slug`, `types`).
 * @param {Function}         isListable   Whether the preview may list a post type.
 * @return {Object|undefined} The inherited args, or undefined.
 */
export function inheritedQuery(
	templateSlug,
	taxonomies = [],
	isListable = () => true
) {
	if (
		! templateSlug ||
		getQueryContextFromTemplate( templateSlug ).isSingular
	) {
		return undefined;
	}
	if ( templateSlug.startsWith( 'archive-' ) ) {
		return { post_type: templateSlug.slice( 'archive-'.length ) };
	}

	const termArchive = ( taxonomy, term ) => {
		const record = taxonomies.find( ( entry ) => entry.slug === taxonomy );
		const types = ( record?.types ?? [] ).filter( isListable );
		const args = { post_type: types.length ? types : [ 'post' ] };
		if ( term ) {
			args.tax_query = [ { taxonomy, field: 'slug', terms: [ term ] } ];
		}
		return args;
	};

	const [ type ] = templateSlug.split( '-', 1 );
	const rest = templateSlug.slice( type.length + 1 );
	if ( type === 'category' ) {
		return termArchive( 'category', rest );
	}
	if ( type === 'tag' ) {
		return termArchive( 'post_tag', rest );
	}
	if ( type === 'taxonomy' ) {
		// The taxonomy name may hold dashes too: take the longest that fits.
		const taxonomy = taxonomies
			.map( ( entry ) => entry.slug )
			.filter(
				( slug ) => rest === slug || rest.startsWith( `${ slug }-` )
			)
			.sort( ( a, b ) => b.length - a.length )[ 0 ];
		return taxonomy
			? termArchive( taxonomy, rest.slice( taxonomy.length + 1 ) )
			: { post_type: 'post' };
	}
	return { post_type: 'post' };
}

/**
 * The page context of a block in the editor.
 *
 * In a post or page of a viewable post type, the block is on that post: its
 * id (so the route checks the user may edit it), singular, and its permalink.
 * In a template, the template decides: singular templates are singular
 * without a post, archive templates get a stand-in for the inherited query
 * (see inheritedQuery()).
 *
 * @param {Object}   args
 * @param {number}   args.postId       The edited post's id, when it is a post.
 * @param {string}   args.link         The edited post's permalink.
 * @param {string}   args.templateSlug The `templateSlug` block context.
 * @param {Array}    args.taxonomies   Taxonomy records.
 * @param {Function} args.isListable   Whether the preview may list a post type.
 * @param {string}   args.home         The URL to use without a permalink.
 * @return {Object} The context for the preview route.
 */
export function pageContext( {
	postId,
	link,
	templateSlug,
	taxonomies,
	isListable,
	home,
} ) {
	const url = /^https?:\/\//.test( link ?? '' ) ? link : home;
	if ( Number.isInteger( postId ) && postId > 0 ) {
		return { post_id: postId, singular: true, url };
	}
	const inherited = inheritedQuery( templateSlug, taxonomies, isListable );
	return {
		singular: !! templateSlug && ! inherited,
		...( inherited ? { inherited } : {} ),
		url,
	};
}
