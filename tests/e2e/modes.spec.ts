import { test, expect, open, region, navigateBy, param, paramValues, teases, labelFor, knownFinding } from './support/archive';

/*
 * Slug mode (jcore_dynamic_archive_taxonomy_field_type = slug) on /slug-mode/ (instance "slug":
 * category checkbox with radio children, post_tag radio, material dropdown), and faceted mode
 * (jcore_dynamic_archive_taxonomies_filter_query_aware) on /faceted/ (instance "facet": category
 * and post_tag checkboxes, material multiselect, topic dropdown with radio children), and post type
 * term usage (jcore_dynamic_archive_use_post_type_term_usage) on /term-usage/ (instance "usage":
 * posts with hierarchical topic and flat material checkboxes). All three are switched on by page
 * meta in the fixture mu-plugin.
 */

test.describe( 'slug mode', () => {
	const ID = 'slug';
	const taxParam = ( taxonomy: string ) => `${ param( ID, 'taxonomy' ) }[${ taxonomy }]`;

	test( 'filters write term slugs to the URL and filter by them', async ( { page } ) => {
		await open( page, '/slug-mode/' );
		const archive = region( page, ID );
		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-category-13` ).click(), ( url ) => url.search.includes( 'category' ) );
		expect( paramValues( page, taxParam( 'category' ) ) ).toEqual( [ 'guides' ] );
		await expect( archive.locator( `#taxonomy-${ ID }-category-13` ) ).toHaveAttribute( 'data-term', 'guides' );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.category.some( ( slug ) => slug.startsWith( 'guides' ) ), tease.title ).toBe( true );
		}

		await navigateBy(
			page,
			ID,
			() => archive.locator( 'select.taxonomy-type-material__dropdown' ).selectOption( 'steel' ),
			( url ) => url.search.includes( 'material' )
		);
		expect( paramValues( page, taxParam( 'material' ) ) ).toEqual( [ 'steel' ] );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.material ).toContain( 'steel' );
		}
	} );

	/*
	 * Finding while building the suite: handleRadio() in view.js decides whether a value is a child
	 * term with state.children, which holds numeric term ids. In slug mode the value is a slug, so
	 * a child radio is never recognised as a child: it replaces the parent instead of narrowing it,
	 * and the child list disappears (the parent is no longer active). In id mode the same click
	 * keeps the parent (see the faceted test below). Fixed in 1.2: the front end matches the value
	 * against the term ids and slugs in the context.
	 */
	test( 'a child radio under an active parent keeps the parent', async ( { page } ) => {
		await open( page, `/slug-mode/?${ taxParam( 'category' ) }[]=news` );
		const archive = region( page, ID );
		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-category-12-child` ).click(), ( url ) => url.search.includes( 'news-world' ) );
		expect( paramValues( page, taxParam( 'category' ) ) ).toEqual( [ 'news', 'news-world' ] );
		await expect( archive.locator( '.taxonomy-type-category__children' ) ).toHaveCount( 1 );
	} );
} );

test.describe( 'faceted mode', () => {
	const ID = 'facet';
	const taxParam = ( taxonomy: string ) => `${ param( ID, 'taxonomy' ) }[${ taxonomy }]`;

	test( 'choosing a term narrows the other filters to terms that still have posts', async ( { page } ) => {
		await open( page, '/faceted/' );
		const archive = region( page, ID );
		const tagLabels = () => archive.locator( '.taxonomy-type-post_tag label' ).allTextContents();
		expect( ( await tagLabels() ).map( ( text ) => text.trim() ) ).toEqual( [ 'Alpha', 'Beta', 'Delta', 'Gamma' ] );

		await archive.locator( '.jcore-multiselect__selection' ).click();
		await navigateBy(
			page,
			ID,
			() => archive.locator( '.jcore-multiselect__option[data-term="43"]' ).click(),
			( url ) => url.search.includes( 'material' )
		);
		// Every fixture post made of paper is tagged Delta.
		expect( ( await tagLabels() ).map( ( text ) => text.trim() ) ).toEqual( [ 'Delta' ] );
		// The multiselect's own options are not narrowed by its own selection.
		await expect( archive.locator( '.jcore-multiselect__option' ) ).toHaveCount( 4 );
	} );

	test( 'dropdown parent with radio children (id mode): a child narrows and keeps the parent', async ( { page } ) => {
		await open( page, `/faceted/?${ taxParam( 'topic' ) }[]=33` );
		const archive = region( page, ID );
		const children = archive.locator( '.taxonomy-type-topic__children' );
		await expect( children.locator( 'input[type="radio"][data-term]:not([data-term=""])' ) ).toHaveCount( 2 );

		await navigateBy( page, ID, () => labelFor( children, `taxonomy-${ ID }-topic-34-child` ).click(), ( url ) => url.search.includes( '34' ) );
		expect( paramValues( page, taxParam( 'topic' ) ) ).toEqual( [ '33', '34' ] );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.topic ).toContain( 'engineering-backend' );
		}
		await expect( archive.locator( 'select.taxonomy-type-topic__dropdown' ) ).toHaveValue( '33' );
	} );

	/*
	 * Finding while building the suite: in faceted mode the applicable terms are the terms attached
	 * directly to matching posts. A parent term whose posts all sit in its children is dropped, so a
	 * hierarchical filter whose posts are only in child terms offers no options at all. Without
	 * faceting, get_terms( hide_empty ) keeps such parents.
	 */
	test( 'parent terms whose posts are all in child terms stay available', async ( { page } ) => {
		knownFinding( 'faceted mode drops parent terms that have no posts of their own' );
		await open( page, '/faceted/' );
		const options = region( page, ID ).locator( 'select.taxonomy-type-topic__dropdown option' );
		await expect( options ).toContainText( [ 'Design', 'Engineering' ] );
	} );
} );

test.describe( 'post type term usage', () => {
	const ID = 'usage';

	/*
	 * Finding while building the suite: with term usage on, the options are the terms attached
	 * directly to posts of the block's post type. Fixture posts only use child topics (their
	 * parents 30 and 33 are used directly by projects alone), so the parents are dropped, and
	 * children only render under an active parent: the Topics filter is not rendered at all.
	 * Without term usage, get_terms( hide_empty ) keeps the parents (see all-controls).
	 */
	test( 'a hierarchical filter whose posts are all in child terms still offers options', async ( { page } ) => {
		knownFinding( 'post type term usage drops parent terms that the post type does not use directly' );
		await open( page, '/term-usage/' );
		const archive = region( page, ID );
		await expect( archive.locator( '.taxonomy-type-material label' ) ).toHaveCount( 4 );
		await expect( archive.locator( '.taxonomy-type-topic label' ) ).not.toHaveCount( 0 );
	} );
} );
