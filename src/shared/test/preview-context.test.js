import { inheritedQuery, pageContext } from '../preview-context';

const taxonomies = [
	{ slug: 'category', types: [ 'post' ] },
	{ slug: 'post_tag', types: [ 'post' ] },
	{ slug: 'project-type', types: [ 'project', 'internal' ] },
	{ slug: 'project', types: [ 'project' ] },
];
const isListable = ( type ) => type !== 'internal';
const home = 'https://example.test/';

describe( 'inheritedQuery', () => {
	it( 'inherits nothing in a post or a singular template', () => {
		expect( inheritedQuery( undefined, taxonomies ) ).toBeUndefined();
		expect( inheritedQuery( 'single', taxonomies ) ).toBeUndefined();
		expect( inheritedQuery( 'page', taxonomies ) ).toBeUndefined();
	} );

	it( 'gives the post type of a post type archive', () => {
		expect( inheritedQuery( 'archive-event', taxonomies ) ).toEqual( {
			post_type: 'event',
		} );
	} );

	it( 'gives the term and the listable post types of a term template', () => {
		expect( inheritedQuery( 'category-news', taxonomies ) ).toEqual( {
			post_type: [ 'post' ],
			tax_query: [
				{ taxonomy: 'category', field: 'slug', terms: [ 'news' ] },
			],
		} );
		expect( inheritedQuery( 'tag', taxonomies ) ).toEqual( {
			post_type: [ 'post' ],
		} );
		// The longest taxonomy name that fits wins, and unlisted types drop out.
		expect(
			inheritedQuery(
				'taxonomy-project-type-design',
				taxonomies,
				isListable
			)
		).toEqual( {
			post_type: [ 'project' ],
			tax_query: [
				{
					taxonomy: 'project-type',
					field: 'slug',
					terms: [ 'design' ],
				},
			],
		} );
	} );

	it( 'falls back to posts for other archive templates', () => {
		expect( inheritedQuery( 'taxonomy-unknown-term', taxonomies ) ).toEqual(
			{ post_type: 'post' }
		);
		for ( const slug of [ 'index', 'home', 'search', 'author', 'date' ] ) {
			expect( inheritedQuery( slug, taxonomies ) ).toEqual( {
				post_type: 'post',
			} );
		}
	} );
} );

describe( 'pageContext', () => {
	it( 'puts the block on the edited post', () => {
		expect(
			pageContext( {
				postId: 12,
				link: 'https://example.test/hello/',
				home,
			} )
		).toEqual( {
			post_id: 12,
			singular: true,
			url: 'https://example.test/hello/',
		} );
	} );

	it( 'uses the home URL without a usable permalink', () => {
		expect( pageContext( { postId: 12, link: '/?p=12', home } ).url ).toBe(
			home
		);
	} );

	it( 'stands in for the inherited query in an archive template', () => {
		expect(
			pageContext( {
				templateSlug: 'archive-event',
				taxonomies,
				isListable,
				home,
			} )
		).toEqual( {
			singular: false,
			inherited: { post_type: 'event' },
			url: home,
		} );
		expect(
			pageContext( { templateSlug: 'single', taxonomies, home } )
		).toEqual( { singular: true, url: home } );
	} );
} );
