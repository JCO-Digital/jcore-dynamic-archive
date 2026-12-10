import type { Locator, Page } from '@playwright/test';
import { test, expect, open, region, navigateBy, param, paramValues, labelFor, knownFinding } from './support/archive';

/*
 * The filters of the block's `filters` attribute (author, date and meta), in the browser: a
 * click writes `dynamic-archive-{id}-filter[{filter id}]`, the archive shows the matching posts,
 * and the URL carries the state through a reload and back and forward.
 */

interface Shown {
	id: number;
	author: string;
	date: string;
	type: string;
}

/** The posts an archive shows, with the author and date the fixture teaser prints. */
const shown = ( scope: Locator ): Promise< Shown[] > =>
	scope.locator( '.fixture-tease' ).evaluateAll( ( elements ) =>
		elements.map( ( element ) => ( {
			id: Number( element.getAttribute( 'data-post-id' ) ),
			author: ( element.querySelector( '.fixture-tease__author' )?.textContent ?? '' ).trim(),
			date: element.querySelector( 'time' )?.getAttribute( 'datetime' ) ?? '',
			type: ( element.querySelector( '.fixture-tease__type' )?.textContent ?? '' ).trim(),
		} ) )
	);

const filterParam = ( instanceId: string, filterId: string ) => `${ param( instanceId, 'filter' ) }[${ filterId }]`;

/** Goes back or forward and waits until the archive shows the given posts. */
async function step( page: Page, direction: 'back' | 'forward', url: string, scope: Locator, posts: number[] ): Promise< void > {
	await ( direction === 'back' ? page.goBack() : page.goForward() );
	await page.waitForURL( url );
	await page.waitForLoadState( 'networkidle' );
	// Going back past a reload loads a document again; read once the page has settled.
	await expect
		.poll( async () => ( await shown( scope ).catch( () => [] ) ).map( ( post ) => post.id ), { message: `after going ${ direction }` } )
		.toEqual( posts );
}

test.describe( 'author filter', () => {
	const ID = 'auth';

	test( 'a checkbox filters by author, and the URL keeps it through reload, back and forward', async ( { page } ) => {
		await open( page, '/author-filter/' );
		const archive = region( page, ID );
		const start = page.url();
		const all = ( await shown( archive ) ).map( ( post ) => post.id );

		// Only the authors of published events: Ada and Ben (Cy has no events, Dee only a draft).
		expect( ( await archive.locator( '.wp-block-jcore-dynamic-archive-filters__checkbox' ).allTextContents() ).map( ( text ) => text.trim() ) ).toEqual( [
			'Ada Fixture',
			'Ben Fixture',
		] );

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-author-3` ).click(), () => paramValues( page, filterParam( ID, 'author' ) ).length === 1 );
		expect( new URL( page.url() ).search ).toBe( `?${ param( ID, 'sort' ) }=&${ param( ID, 'filter' ) }[author][0]=3` );
		const ben = await shown( archive );
		expect( ben.length ).toBeGreaterThan( 0 );
		for ( const post of ben ) {
			expect( post.author, String( post.id ) ).toBe( 'Ben Fixture' );
		}
		await expect( archive.locator( `#taxonomy-${ ID }-author-3` ) ).toBeChecked();
		const benUrl = page.url();

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-author-2` ).click(), () => paramValues( page, filterParam( ID, 'author' ) ).length === 2 );
		expect( paramValues( page, filterParam( ID, 'author' ) ) ).toEqual( [ '3', '2' ] );
		const both = ( await shown( archive ) ).map( ( post ) => post.id );
		expect( both ).toEqual( all );
		const bothUrl = page.url();

		await page.reload( { waitUntil: 'networkidle' } );
		expect( ( await shown( archive ) ).map( ( post ) => post.id ) ).toEqual( both );
		await expect( archive.locator( `#taxonomy-${ ID }-author-2` ) ).toBeChecked();
		await expect( archive.locator( `#taxonomy-${ ID }-author-3` ) ).toBeChecked();

		await step( page, 'back', benUrl, archive, ben.map( ( post ) => post.id ) );
		await expect( archive.locator( `#taxonomy-${ ID }-author-2` ) ).not.toBeChecked();
		await step( page, 'back', start, archive, all );
		await step( page, 'forward', benUrl, archive, ben.map( ( post ) => post.id ) );
		await step( page, 'forward', bothUrl, archive, both );
	} );

	test( 'a faceted multiselect offers only the authors left, and narrows the taxonomy filter', async ( { page } ) => {
		const FACET = 'authf';
		await open( page, '/author-filter/' );
		const archive = region( page, FACET );
		const options = () => archive.locator( '.jcore-multiselect__option' ).evaluateAll( ( elements ) => elements.map( ( element ) => element.textContent?.trim() ) );
		expect( await options() ).toEqual( [ 'Ada Fixture', 'Ben Fixture', 'Cy Fixture' ] );

		await archive.locator( '.jcore-multiselect__selection' ).click();
		await navigateBy(
			page,
			FACET,
			() => archive.locator( '.jcore-multiselect__option[data-term="4"]' ).click(),
			() => paramValues( page, filterParam( FACET, 'writer' ) ).length === 1
		);
		for ( const post of await shown( archive ) ) {
			expect( post.author ).toBe( 'Cy Fixture' );
		}
		// The active author stays offered, so it can be switched off again.
		expect( await options() ).toContain( 'Cy Fixture' );
		// The other archive on the page is untouched.
		expect( paramValues( page, filterParam( 'auth', 'author' ) ) ).toEqual( [] );
	} );
} );

test.describe( 'date filter', () => {
	const dates = async ( scope: Locator ) => ( await shown( scope ) ).map( ( post ) => post.date.slice( 0, 10 ) );
	const postIds = async ( scope: Locator ) => ( await shown( scope ) ).map( ( post ) => post.id );

	test( 'a year radio filters by year and the URL keeps it through reload, back and forward', async ( { page } ) => {
		const ID = 'year';
		await open( page, '/date-filter/' );
		const archive = region( page, ID );
		const start = page.url();
		const all = await postIds( archive );

		// The years with published events, newest first; the draft's 2023 is not offered.
		expect( ( await archive.locator( '.wp-block-jcore-dynamic-archive-filters__radio' ).allTextContents() ).map( ( text ) => text.trim() ) ).toEqual( [ 'Show all', '2026', '2025', '2024' ] );

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-year-2025` ).click(), () => paramValues( page, filterParam( ID, 'year' ) ).length === 1 );
		expect( new URL( page.url() ).search ).toBe( `?${ param( ID, 'sort' ) }=&${ param( ID, 'filter' ) }[year][0]=2025` );
		const in2025 = await dates( archive );
		expect( in2025.length ).toBeGreaterThan( 0 );
		for ( const date of in2025 ) {
			expect( date.startsWith( '2025-' ), date ).toBe( true );
		}
		const url2025 = page.url();
		const ids2025 = await postIds( archive );

		// A radio replaces the year.
		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-year-2024` ).click(), () => paramValues( page, filterParam( ID, 'year' ) ).join() === '2024' );
		for ( const date of await dates( archive ) ) {
			expect( date.startsWith( '2024-' ), date ).toBe( true );
		}
		const url2024 = page.url();
		const ids2024 = await postIds( archive );

		await page.reload( { waitUntil: 'networkidle' } );
		expect( await postIds( archive ) ).toEqual( ids2024 );
		await expect( archive.locator( `#taxonomy-${ ID }-year-2024` ) ).toBeChecked();

		await step( page, 'back', url2025, archive, ids2025 );
		await expect( archive.locator( `#taxonomy-${ ID }-year-2025` ) ).toBeChecked();
		await step( page, 'back', start, archive, all );
		await step( page, 'forward', url2025, archive, ids2025 );
		await step( page, 'forward', url2024, archive, ids2024 );
	} );

	test( 'month checkboxes filter by any of the chosen months', async ( { page } ) => {
		const ID = 'month';
		await open( page, '/date-filter/' );
		const archive = region( page, ID );
		const start = page.url();
		const all = await postIds( archive );
		expect( ( await archive.locator( '.wp-block-jcore-dynamic-archive-filters__checkbox' ).allTextContents() ).map( ( text ) => text.trim() ) ).toEqual( [ 'April 2025', 'March 2025', 'February 2025', 'January 2025' ] );

		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-month-2025-02` ).click(), () => paramValues( page, filterParam( ID, 'month' ) ).length === 1 );
		for ( const date of await dates( archive ) ) {
			expect( date.startsWith( '2025-02-' ), date ).toBe( true );
		}
		const febUrl = page.url();
		const feb = await postIds( archive );
		await navigateBy( page, ID, () => labelFor( archive, `taxonomy-${ ID }-month-2025-04` ).click(), () => paramValues( page, filterParam( ID, 'month' ) ).length === 2 );
		expect( paramValues( page, filterParam( ID, 'month' ) ) ).toEqual( [ '2025-02', '2025-04' ] );
		const both = await dates( archive );
		// Newest first: April comes before February.
		expect( both[ 0 ].startsWith( '2025-04-' ), both[ 0 ] ).toBe( true );
		for ( const date of both ) {
			expect( /^2025-0[24]-/.test( date ), date ).toBe( true );
		}
		const bothIds = await postIds( archive );
		const bothUrl = page.url();

		await page.reload( { waitUntil: 'networkidle' } );
		expect( await postIds( archive ) ).toEqual( bothIds );
		await step( page, 'back', febUrl, archive, feb );
		await step( page, 'back', start, archive, all );
		await step( page, 'forward', febUrl, archive, feb );
		await step( page, 'forward', bothUrl, archive, bothIds );
	} );

	test( 'a range filters between two dates, both inclusive, and the URL keeps the ends', async ( { page } ) => {
		const ID = 'range';
		await open( page, '/date-filter/' );
		const archive = region( page, ID );
		const start = page.url();
		const all = await postIds( archive );
		const from = archive.locator( `#taxonomy-${ ID }-when-from` );
		const to = archive.locator( `#taxonomy-${ ID }-when-to` );
		await expect( from ).toHaveAttribute( 'min', '2024-04-12' );
		await expect( to ).toHaveAttribute( 'max', '2026-03-21' );

		await navigateBy( page, ID, () => from.fill( '2025-01-01' ), () => paramValues( page, filterParam( ID, 'when' ) ).length === 1 );
		expect( new URL( page.url() ).search ).toBe( `?${ param( ID, 'sort' ) }=&${ param( ID, 'filter' ) }[when][from]=2025-01-01` );
		for ( const date of await dates( archive ) ) {
			expect( date >= '2025-01-01', date ).toBe( true );
		}
		const fromUrl = page.url();
		const fromIds = await postIds( archive );

		// Garden day is on 2025-06-15 at 11:00: the end day counts in full.
		await navigateBy( page, ID, () => to.fill( '2025-06-15' ), () => paramValues( page, filterParam( ID, 'when' ) ).length === 2 );
		expect( new URL( page.url() ).search ).toBe( `?${ param( ID, 'sort' ) }=&${ param( ID, 'filter' ) }[when][from]=2025-01-01&${ param( ID, 'filter' ) }[when][to]=2025-06-15` );
		const between = await dates( archive );
		expect( between ).toEqual( [ '2025-06-15', '2025-02-22', '2025-02-08' ] );
		const rangeUrl = page.url();
		const rangeIds = await postIds( archive );

		await page.reload( { waitUntil: 'networkidle' } );
		expect( await postIds( archive ) ).toEqual( rangeIds );
		await expect( from ).toHaveValue( '2025-01-01' );
		await expect( to ).toHaveValue( '2025-06-15' );

		await step( page, 'back', fromUrl, archive, fromIds );
		await expect( to ).toHaveValue( '' );
		await step( page, 'back', start, archive, all );
		await expect( from ).toHaveValue( '' );
		await step( page, 'forward', fromUrl, archive, fromIds );
		await step( page, 'forward', rangeUrl, archive, rangeIds );

		// Emptying both inputs clears the filter.
		await navigateBy( page, ID, () => to.fill( '' ), () => paramValues( page, filterParam( ID, 'when' ) ).length === 1 );
		await navigateBy( page, ID, () => from.fill( '' ), () => paramValues( page, filterParam( ID, 'when' ) ).length === 0 );
		expect( await postIds( archive ) ).toEqual( all );
	} );
} );

test.describe( 'meta filter', () => {
	const postIds = async ( scope: Locator ) => ( await shown( scope ) ).map( ( post ) => post.id );
	const optionTexts = ( select: Locator ) => select.locator( 'option' ).evaluateAll( ( options ) => options.map( ( option ) => option.textContent?.trim() ) );

	test( 'a dropdown filters by a stored value, encoded in the URL, through reload, back and forward', async ( { page } ) => {
		const ID = 'city';
		await open( page, '/meta-filter/' );
		const archive = region( page, ID );
		const start = page.url();
		const all = await postIds( archive );
		const select = archive.locator( 'select[class*="taxonomy-type-city__dropdown"]' );

		// The values of published events, sorted by value, with the labels the fixture's label
		// filter gives; the draft's value, the HTML value and the serialized value are not offered.
		expect( await optionTexts( select ) ).toEqual( [ 'Select', 'Eastvale', 'North Port', 'Port & Bay <Harbour>' ] );

		await navigateBy( page, ID, () => select.selectOption( 'Port & Bay' ), () => paramValues( page, filterParam( ID, 'city' ) ).length === 1 );
		expect( new URL( page.url() ).search ).toBe( `?${ param( ID, 'sort' ) }=&${ param( ID, 'filter' ) }[city][0]=Port%20%26%20Bay` );
		expect( paramValues( page, filterParam( ID, 'city' ) ) ).toEqual( [ 'Port & Bay' ] );
		const bay = await postIds( archive );
		expect( [ ...bay ].sort() ).toEqual( [ 303, 306 ] );
		const bayUrl = page.url();

		await navigateBy( page, ID, () => select.selectOption( 'Northport' ), () => paramValues( page, filterParam( ID, 'city' ) ).join() === 'Northport' );
		const north = await postIds( archive );
		expect( [ ...north ].sort() ).toEqual( [ 301, 304, 307 ] );
		const northUrl = page.url();

		await page.reload( { waitUntil: 'networkidle' } );
		expect( await postIds( archive ) ).toEqual( north );
		await expect( select ).toHaveValue( 'Northport' );

		await step( page, 'back', bayUrl, archive, bay );
		await expect( select ).toHaveValue( 'Port & Bay' );
		await step( page, 'back', start, archive, all );
		await step( page, 'forward', bayUrl, archive, bay );
		await step( page, 'forward', northUrl, archive, north );
	} );

	test( 'a faceted radio offers only the values left, and narrows the taxonomy filter', async ( { page } ) => {
		const FACET = 'cityf';
		await open( page, '/meta-filter/' );
		const archive = region( page, FACET );
		const places = async () => ( await archive.locator( '.taxonomy-type-place .wp-block-jcore-dynamic-archive-filters__radio' ).allTextContents() ).map( ( text ) => text.trim() );
		const materials = () => archive.locator( '.taxonomy-type-material .wp-block-jcore-dynamic-archive-filters__checkbox' );
		expect( await places() ).toEqual( [ 'Show all', 'Eastvale', 'Northport', 'Southby' ] );
		await expect( materials() ).toHaveCount( 4 );

		// The Northport posts have no material, so the material filter goes away.
		await navigateBy( page, FACET, () => labelFor( archive, `taxonomy-${ FACET }-place-Northport` ).click(), () => paramValues( page, filterParam( FACET, 'place' ) ).length === 1 );
		expect( paramValues( page, filterParam( FACET, 'place' ) ) ).toEqual( [ 'Northport' ] );
		await expect( materials() ).toHaveCount( 0 );
		expect( await places() ).toEqual( [ 'Show all', 'Eastvale', 'Northport', 'Southby' ] );

		// A material leaves only the places that have it.
		await navigateBy( page, FACET, () => labelFor( archive, `taxonomy-${ FACET }-place-` ).click(), () => paramValues( page, filterParam( FACET, 'place' ) ).length === 0 );
		await navigateBy( page, FACET, () => labelFor( archive, `taxonomy-${ FACET }-material-41` ).click(), () => paramValues( page, `${ param( FACET, 'taxonomy' ) }[material]` ).length === 1 );
		expect( await places() ).toEqual( [ 'Show all', 'Eastvale', 'Southby' ] );
		// The other archives on the page are untouched.
		expect( paramValues( page, filterParam( 'city', 'city' ) ) ).toEqual( [] );
	} );

	/*
	 * Found while building these tests; not specific to meta filters. In faceted mode a filter
	 * group with no options left is left out (Facets drops empty entries for every source,
	 * taxonomies included). When a click brings such a group back in front of the clicked
	 * control, the router reuses the clicked input for the first input of the returning group
	 * and keeps its native checked state, because the old and new virtual nodes both lack
	 * `checked`. The server render has the box unchecked.
	 */
	test( 'a filter group that comes back in front of the clicked radio shows its boxes unchecked', async ( { page } ) => {
		knownFinding( 'a returning filter group takes over the checked state of the clicked input' );
		const FACET = 'cityf';
		await open( page, '/meta-filter/' );
		const archive = region( page, FACET );
		const materials = archive.locator( '.taxonomy-type-material input[type="checkbox"]' );
		await navigateBy( page, FACET, () => labelFor( archive, `taxonomy-${ FACET }-place-Northport` ).click(), () => paramValues( page, filterParam( FACET, 'place' ) ).length === 1 );
		await expect( materials ).toHaveCount( 0 );
		await navigateBy( page, FACET, () => labelFor( archive, `taxonomy-${ FACET }-place-` ).click(), () => paramValues( page, filterParam( FACET, 'place' ) ).length === 0 );
		await expect( materials ).toHaveCount( 4 );
		expect( await materials.evaluateAll( ( inputs ) => inputs.map( ( input ) => ( input as HTMLInputElement ).checked ) ) ).toEqual( [ false, false, false, false ] );
	} );
} );
