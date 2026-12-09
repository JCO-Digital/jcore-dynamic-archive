import { test, expect, open, region, navigateBy, param, paramValues, ids, teases, labelFor, knownDefect } from './support/archive';

/*
 * /two-archives/: archive "first" (posts, category checkboxes, numbered pagination) and archive
 * "second" (projects, topic radios, load more, title sort), in that order on the page.
 */
const PAGE = '/two-archives/';

test.describe( 'two archives on one page', () => {
	test.beforeEach( async ( { page } ) => {
		await open( page, PAGE );
	} );

	/*
	 * Defect 1: render.php writes one global `state.prefix`, so the last block wins, and
	 * buildParamName() in view.js ignores its instanceId. A filter in the first archive is written
	 * under the second archive's prefix. Correct: each archive uses its own parameters.
	 */
	test( 'a filter in the first archive uses the first archive parameters and filters only it', async ( { page } ) => {
		knownDefect( 1, 'two archives on one page share one URL prefix (last block wins)' );
		const first = region( page, 'first' );
		const second = region( page, 'second' );
		const secondBefore = await ids( second );

		await navigateBy( page, 'first', () => labelFor( first, 'taxonomy-first-category-13' ).click(), ( url ) => url.search.includes( 'category' ) );
		expect( paramValues( page, `${ param( 'first', 'taxonomy' ) }[category]` ) ).toEqual( [ '13' ] );
		expect( paramValues( page, `${ param( 'second', 'taxonomy' ) }[category]` ) ).toEqual( [] );
		for ( const tease of await teases( first ) ) {
			expect( tease.terms.category.some( ( slug ) => slug.startsWith( 'guides' ) ), tease.title ).toBe( true );
		}
		expect( await ids( second ) ).toEqual( secondBefore );
	} );

	test( 'a filter in the second archive uses its own parameters and leaves the first alone', async ( { page } ) => {
		const first = region( page, 'first' );
		const second = region( page, 'second' );
		const firstBefore = await ids( first );

		await navigateBy( page, 'second', () => labelFor( second, 'taxonomy-second-topic-33' ).click(), ( url ) => url.search.includes( 'topic' ) );
		expect( paramValues( page, `${ param( 'second', 'taxonomy' ) }[topic]` ) ).toEqual( [ '33' ] );
		const projects = await teases( second );
		expect( projects.length ).toBeGreaterThan( 0 );
		for ( const tease of projects ) {
			expect( tease.type ).toBe( 'project' );
			expect( tease.terms.topic.some( ( slug ) => slug.startsWith( 'engineering' ) ), tease.title ).toBe( true );
		}
		expect( await ids( first ) ).toEqual( firstBefore );
	} );

	test( 'numbered pagination in one archive and load more in the other stay independent', async ( { page } ) => {
		const first = region( page, 'first' );
		const second = region( page, 'second' );
		const secondBefore = await ids( second );

		await navigateBy( page, 'first', () => first.locator( '[data-page="2"]' ).click(), ( url ) => url.searchParams.get( param( 'first', 'archive-paged' ) ) === '2' );
		await expect( first.locator( '[aria-current="page"]' ) ).toHaveText( '2' );
		expect( await ids( second ) ).toEqual( secondBefore );

		const firstPageTwo = await ids( first );
		await navigateBy(
			page,
			'second',
			() => second.locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ).click(),
			( url ) => url.searchParams.get( param( 'second', 'archive-paged' ) ) === '2'
		);
		expect( await ids( second ) ).toHaveLength( 6 );
		expect( await ids( first ) ).toEqual( firstPageTwo );
		expect( new URL( page.url() ).searchParams.get( param( 'first', 'archive-paged' ) ) ).toBe( '2' );
	} );

	test( 'hideChildren keeps child projects out of the second archive', async ( { page } ) => {
		await navigateBy(
			page,
			'second',
			() => region( page, 'second' ).locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'title-ASC' ),
			( url ) => url.search.includes( 'sort=title-ASC' )
		);
		const second = region( page, 'second' );
		for ( let next = 2; next <= 4; next++ ) {
			await navigateBy(
				page,
				'second',
				() => second.locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ).click(),
				( url ) => url.searchParams.get( param( 'second', 'archive-paged' ) ) === String( next )
			);
		}
		const shown = await ids( second );
		expect( shown ).toHaveLength( 12 );
		expect( shown ).not.toContain( 213 );
		expect( shown ).not.toContain( 214 );
	} );
} );
