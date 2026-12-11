import { test, expect, open, region, navigateBy, param, paramValues, teases, labelFor } from './support/archive';

/*
 * /all-controls/ has one archive (instance "all") with every control type:
 * category = radio with checkbox children (hierarchical), post_tag = checkbox,
 * topic = dropdown, material = multiselect; plus sort and search.
 */
const ID = 'all';
const PAGE = '/all-controls/';
const taxParam = ( taxonomy: string ) => `${ param( ID, 'taxonomy' ) }[${ taxonomy }]`;
const NEWS_FAMILY = [ 'news', 'news-local', 'news-world' ];

test.describe( 'filter controls', () => {
	test.beforeEach( async ( { page } ) => {
		await open( page, PAGE );
	} );

	test( 'checkbox: toggling a tag filters, a second tag widens, unchecking clears', async ( { page } ) => {
		const archive = region( page, ID );
		const alpha = archive.locator( `#taxonomy-${ ID }-post_tag-20` );

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-post_tag-20` ).click(), ( url ) => url.search.includes( 'post_tag' ) );
		expect( paramValues( page, taxParam( 'post_tag' ) ) ).toEqual( [ '20' ] );
		await expect( alpha ).toBeChecked();
		const onlyAlpha = await teases( archive );
		expect( onlyAlpha.length ).toBeGreaterThan( 0 );
		for ( const tease of onlyAlpha ) {
			expect( tease.terms.post_tag, tease.title ).toContain( 'alpha' );
		}

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-post_tag-22` ).click(), () => paramValues( page, taxParam( 'post_tag' ) ).length === 2 );
		expect( paramValues( page, taxParam( 'post_tag' ) ).sort() ).toEqual( [ '20', '22' ] );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.post_tag.some( ( slug ) => [ 'alpha', 'gamma' ].includes( slug ) ), tease.title ).toBe( true );
		}

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-post_tag-20` ).click(), () => paramValues( page, taxParam( 'post_tag' ) ).length === 1 );
		expect( paramValues( page, taxParam( 'post_tag' ) ) ).toEqual( [ '22' ] );
		await expect( archive.locator( `#taxonomy-${ ID }-post_tag-20` ) ).not.toBeChecked();
	} );

	test( 'radio: choosing a parent filters to it and its children, "Show all" clears', async ( { page } ) => {
		const archive = region( page, ID );
		await navigateBy(
			page,
			ID,
			() => labelFor( archive, `taxonomy-${ ID }-category-10` ).click(),
			( url ) => url.search.includes( 'category' )
		);
		expect( paramValues( page, taxParam( 'category' ) ) ).toEqual( [ '10' ] );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.category.some( ( slug ) => NEWS_FAMILY.includes( slug ) ), tease.title ).toBe( true );
		}

		await navigateBy(
			page,
			ID,
			() => labelFor( archive, `taxonomy-${ ID }-category-` ).click(),
			() => paramValues( page, taxParam( 'category' ) ).length === 0
		);
		await expect( archive.locator( `#taxonomy-${ ID }-category-` ) ).toBeChecked();
	} );

	test( 'hierarchical: children appear under the chosen parent, a child narrows, another parent replaces both', async ( { page } ) => {
		const archive = region( page, ID );
		const children = archive.locator( '.taxonomy-type-category__children' );
		await expect( children ).toHaveCount( 0 );

		await navigateBy(
			page,
			ID,
			() => labelFor( archive, `taxonomy-${ ID }-category-10` ).click(),
			( url ) => url.search.includes( 'category' )
		);
		// News has two children; they render with the child filter type (checkbox).
		await expect( children.locator( 'input[type="checkbox"]' ) ).toHaveCount( 2 );

		await navigateBy(
			page,
			ID,
			() => labelFor( children, `taxonomy-${ ID }-category-11` ).click(),
			() => paramValues( page, taxParam( 'category' ) ).length === 2
		);
		expect( paramValues( page, taxParam( 'category' ) ) ).toEqual( [ '10', '11' ] );
		await expect( archive.locator( `#taxonomy-${ ID }-category-10` ) ).toBeChecked();
		await expect( children.locator( `#taxonomy-${ ID }-category-11` ) ).toBeChecked();
		// The parent stays in the URL, but the child narrows it: only posts in Local news are
		// listed, not the other posts in News (as 1.1.2 does it).
		const narrowed = await teases( archive );
		expect( narrowed.length ).toBeGreaterThan( 0 );
		for ( const tease of narrowed ) {
			expect( tease.terms.category, tease.title ).toContain( 'news-local' );
		}

		await navigateBy(
			page,
			ID,
			() => labelFor( archive, `taxonomy-${ ID }-category-13` ).click(),
			() => paramValues( page, taxParam( 'category' ) ).join() === '13'
		);
		await expect( children.locator( 'input' ) ).toHaveCount( 2 );
		await expect( children.locator( `#taxonomy-${ ID }-category-14` ) ).not.toBeChecked();
	} );

	// The placeholder option carries the active term's value, so choosing it toggles that term off.
	test( 'dropdown: selecting a term filters, the placeholder option clears', async ( { page } ) => {
		const archive = region( page, ID );
		const select = archive.locator( 'select.taxonomy-type-topic__dropdown' );

		await navigateBy( page, ID, () => select.selectOption( '33' ), ( url ) => url.search.includes( 'topic' ) );
		expect( paramValues( page, taxParam( 'topic' ) ) ).toEqual( [ '33' ] );
		await expect( archive.locator( 'select.taxonomy-type-topic__dropdown' ) ).toHaveValue( '33' );
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.topic.some( ( slug ) => slug.startsWith( 'engineering' ) ), tease.title ).toBe( true );
		}

		await navigateBy(
			page,
			ID,
			() => archive.locator( 'select.taxonomy-type-topic__dropdown' ).selectOption( { label: 'Select' } ),
			() => paramValues( page, taxParam( 'topic' ) ).length === 0
		);
		await expect( archive.locator( 'select.taxonomy-type-topic__dropdown option:checked' ) ).toHaveText( 'Select' );
	} );

	test( 'multiselect: options toggle terms, pills show the selection and remove it', async ( { page } ) => {
		const archive = region( page, ID );
		const multiselect = archive.locator( '.jcore-multiselect' );

		await multiselect.locator( '.jcore-multiselect__selection' ).click();
		await expect( multiselect ).toHaveClass( /is-open/ );
		await multiselect.locator( '.jcore-multiselect__search-input' ).fill( 'st' );
		await expect( multiselect.locator( '.jcore-multiselect__option[data-term="41"]' ) ).toBeVisible();
		await expect( multiselect.locator( '.jcore-multiselect__option[data-term="40"]' ) ).toBeHidden();
		await multiselect.locator( '.jcore-multiselect__search-input' ).fill( '' );

		await navigateBy(
			page,
			ID,
			() => multiselect.locator( '.jcore-multiselect__option[data-term="41"]' ).click(),
			( url ) => url.search.includes( 'material' )
		);
		expect( paramValues( page, taxParam( 'material' ) ) ).toEqual( [ '41' ] );
		await expect( multiselect.locator( '.jcore-multiselect__pill' ) ).toHaveText( [ /Steel/ ] );

		await navigateBy(
			page,
			ID,
			() => multiselect.locator( '.jcore-multiselect__option[data-term="42"]' ).click(),
			() => paramValues( page, taxParam( 'material' ) ).length === 2
		);
		for ( const tease of await teases( archive ) ) {
			expect( tease.terms.material.some( ( slug ) => [ 'steel', 'glass' ].includes( slug ) ), tease.title ).toBe( true );
		}

		await navigateBy(
			page,
			ID,
			() => multiselect.locator( '.jcore-multiselect__pill-remove[data-term="41"]' ).click(),
			() => paramValues( page, taxParam( 'material' ) ).length === 1
		);
		expect( paramValues( page, taxParam( 'material' ) ) ).toEqual( [ '42' ] );
		await expect( multiselect.locator( '.jcore-multiselect__pill' ) ).toHaveText( [ /Glass/ ] );
	} );

	/*
	 * Finding while building the suite: filter-multiselect.twig closes the dropdown with
	 * data-wp-on-async--click-away, but "click-away" is not a DOM event, so it never fires. The
	 * dropdown only closes by clicking its own toggle again. Fixed in 1.2: the store closes it on a
	 * click outside or on Escape, also for themes that still have the old template.
	 */
	test( 'multiselect: clicking outside closes the dropdown', async ( { page } ) => {
		const multiselect = region( page, ID ).locator( '.jcore-multiselect' );
		await multiselect.locator( '.jcore-multiselect__selection' ).click();
		await expect( multiselect ).toHaveClass( /is-open/ );
		await page.locator( 'h1' ).click();
		await expect( multiselect ).not.toHaveClass( /is-open/, { timeout: 2000 } );
	} );

	test( 'multiselect: Escape closes the dropdown and returns focus to its toggle', async ( { page } ) => {
		const multiselect = region( page, ID ).locator( '.jcore-multiselect' );
		const toggle = multiselect.locator( '.jcore-multiselect__selection' );
		await toggle.click();
		await expect( multiselect ).toHaveClass( /is-open/ );
		await multiselect.locator( '.jcore-multiselect__search-input' ).focus();
		await page.keyboard.press( 'Escape' );
		await expect( multiselect ).not.toHaveClass( /is-open/, { timeout: 2000 } );
		await expect( toggle ).toBeFocused();
		// It opens again after closing this way.
		await toggle.click();
		await expect( multiselect ).toHaveClass( /is-open/ );
	} );

	test( 'sort: choosing an option reorders, resets the page and keeps filters', async ( { page } ) => {
		const archive = region( page, ID );
		await navigateBy(
			page,
			ID,
			() => labelFor( archive, `taxonomy-${ ID }-post_tag-21` ).click(),
			( url ) => url.search.includes( 'post_tag' )
		);
		await navigateBy(
			page,
			ID,
			() => archive.locator( '[data-page="2"]' ).click(),
			( url ) => url.search.includes( 'archive-paged=2' )
		);

		const select = archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' );
		await navigateBy( page, ID, () => select.selectOption( 'title-ASC' ), ( url ) => url.search.includes( 'sort=title-ASC' ) );
		expect( paramValues( page, param( ID, 'archive-paged' ) ) ).toEqual( [] );
		expect( paramValues( page, taxParam( 'post_tag' ) ) ).toEqual( [ '21' ] );
		await expect( archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ) ).toHaveValue( 'title-ASC' );

		const shown = await teases( archive );
		// Sticky posts come first (WP_Query puts them on page one); the rest are in title order.
		const rest = shown.filter( ( tease ) => ! tease.sticky ).map( ( tease ) => tease.title );
		expect( rest ).toEqual( [ ...rest ].sort( ( a, b ) => a.localeCompare( b ) ) );
		for ( const tease of shown.filter( ( t ) => ! t.sticky ) ) {
			expect( tease.terms.post_tag, tease.title ).toContain( 'beta' );
		}

		await navigateBy( page, ID, () => select.selectOption( 'title-DESC' ), ( url ) => url.search.includes( 'sort=title-DESC' ) );
		const desc = ( await teases( archive ) ).filter( ( tease ) => ! tease.sticky ).map( ( tease ) => tease.title );
		expect( desc ).toEqual( [ ...desc ].sort( ( a, b ) => b.localeCompare( a ) ) );
	} );

	test( 'sort by taxonomy: tax:category-ASC groups posts by category name', async ( { page } ) => {
		const archive = region( page, ID );
		await navigateBy(
			page,
			ID,
			() => archive.locator( '.wp-block-jcore-dynamic-archive__filters__sort select' ).selectOption( 'tax:category-ASC' ),
			( url ) => url.search.includes( 'sort=tax:category-ASC' )
		);
		const names = ( await teases( archive ) ).filter( ( tease ) => ! tease.sticky );
		expect( names.length ).toBeGreaterThan( 0 );
		// "Advanced guides" is the alphabetically first category name.
		expect( names[ 0 ].terms.category ).toContain( 'guides-advanced' );
	} );

	test( 'search: typing filters by the search term and keeps it in the input', async ( { page } ) => {
		const archive = region( page, ID );
		const input = archive.locator( `#dynamic-archive-${ ID }-search-input` );
		await navigateBy(
			page,
			ID,
			() => input.pressSequentially( 'lighthouse', { delay: 30 } ),
			( url ) => url.searchParams.get( param( ID, 'search' ) ) === 'lighthouse'
		);
		// Let any trailing debounced navigation settle before reading the result.
		await page.waitForTimeout( 1500 );
		await page.waitForLoadState( 'networkidle' );
		expect( new URL( page.url() ).searchParams.get( param( ID, 'search' ) ) ).toBe( 'lighthouse' );
		await expect( region( page, ID ).locator( `#dynamic-archive-${ ID }-search-input` ) ).toHaveValue( 'lighthouse' );
		// Six fixture posts mention the lighthouse: four on page one, two on page two.
		await expect( region( page, ID ).locator( '.fixture-tease' ) ).toHaveCount( 4 );
		await expect( region( page, ID ).locator( '[data-page]' ) ).toHaveCount( 2 );
	} );

	/*
	 * Defect 2 (design.md section 2): searchInputChange builds a new debounced function on every
	 * keystroke, so every keystroke navigates 500 ms later. Correct behaviour: one navigation
	 * after typing stops. Fixed in 1.2 with one timer per archive.
	 */
	test( 'search is debounced: typing a word quickly navigates once', async ( { page } ) => {
		const searchFetches: string[] = [];
		page.on( 'request', ( request ) => {
			const url = new URL( request.url() );
			if ( url.pathname === PAGE && url.searchParams.has( param( ID, 'search' ) ) ) {
				searchFetches.push( url.searchParams.get( param( ID, 'search' ) ) ?? '' );
			}
		} );
		// Human typing speed (150 ms per key) is well inside the 500 ms debounce window.
		await region( page, ID ).locator( `#dynamic-archive-${ ID }-search-input` ).pressSequentially( 'lighthouse', { delay: 150 } );
		await page.waitForURL( ( url ) => url.searchParams.get( param( ID, 'search' ) ) === 'lighthouse' );
		await page.waitForTimeout( 1500 );
		await page.waitForLoadState( 'networkidle' );
		expect( searchFetches ).toEqual( [ 'lighthouse' ] );
	} );
} );
