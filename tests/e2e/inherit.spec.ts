import { test, expect, open, region, navigateBy, param, paramValues, teases, labelFor } from './support/archive';

/*
 * The fixture theme renders an inheriting archive (instance "cat") on every archive page. Its
 * filters come from the jcore_dynamic_archive_taxonomies_inherit hook in the fixture mu-plugin:
 * post_tag checkboxes and a material dropdown.
 */
const ID = 'cat';
const NEWS_FAMILY = [ 'news', 'news-local', 'news-world' ];
const inNews = ( categories: string[] = [] ) => categories.some( ( slug ) => NEWS_FAMILY.includes( slug ) );

test.describe( 'inherit on a category archive', () => {
	test( 'shows only posts of the queried category (with its children)', async ( { page } ) => {
		await open( page, '/category/news/' );
		const shown = await teases( region( page, ID ) );
		expect( shown ).toHaveLength( 3 );
		for ( const tease of shown ) {
			expect( inNews( tease.terms.category ), tease.title ).toBe( true );
		}
	} );

	test( 'inherited filters narrow within the category', async ( { page } ) => {
		await open( page, '/category/news/' );
		const archive = region( page, ID );
		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-post_tag-21` ).click(), ( url ) => url.search.includes( 'post_tag' ) );
		expect( paramValues( page, `${ param( ID, 'taxonomy' ) }[post_tag]` ) ).toEqual( [ '21' ] );
		const shown = await teases( archive );
		expect( shown.length ).toBeGreaterThan( 0 );
		for ( const tease of shown ) {
			expect( inNews( tease.terms.category ), tease.title ).toBe( true );
			expect( tease.terms.post_tag, tease.title ).toContain( 'beta' );
		}

		await navigateBy(
			page,
			ID,
			() => archive.locator( 'select.taxonomy-type-material__dropdown' ).selectOption( '41' ),
			( url ) => url.search.includes( 'material' )
		);
		for ( const tease of await teases( archive ) ) {
			expect( inNews( tease.terms.category ), tease.title ).toBe( true );
			expect( tease.terms.material, tease.title ).toContain( 'steel' );
		}
	} );

	test( 'pagination and sort stay inside the category', async ( { page } ) => {
		await open( page, '/category/news/' );
		const archive = region( page, ID );
		await navigateBy( page, ID, () => archive.locator( '[data-page="2"]' ).click(), ( url ) => url.searchParams.get( param( ID, 'archive-paged' ) ) === '2' );
		for ( const tease of await teases( archive ) ) {
			expect( inNews( tease.terms.category ), tease.title ).toBe( true );
		}
		await navigateBy(
			page,
			ID,
			() => archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'title-ASC' ),
			( url ) => url.search.includes( 'sort=title-ASC' )
		);
		const titles = ( await teases( archive ) ).map( ( tease ) => tease.title );
		expect( titles ).toEqual( [ ...titles ].sort( ( a, b ) => a.localeCompare( b ) ) );
	} );

	test( 'inherit follows the queried object on tag, author and post type archives', async ( { page } ) => {
		await open( page, '/tag/alpha/' );
		for ( const tease of await teases( region( page, ID ) ) ) {
			expect( tease.terms.post_tag ).toContain( 'alpha' );
		}
		await open( page, '/projects/' );
		for ( const tease of await teases( region( page, ID ) ) ) {
			expect( tease.type ).toBe( 'project' );
		}
		await open( page, '/author/ben/' );
		const byBen = await page.locator( '.fixture-tease__author' ).allTextContents();
		expect( byBen.length ).toBeGreaterThan( 0 );
		expect( new Set( byBen.map( ( name ) => name.trim() ) ) ).toEqual( new Set( [ 'Ben Fixture' ] ) );
	} );
} );
