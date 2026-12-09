import type { Locator, Page } from '@playwright/test';
import { test, expect, open, region, navigateBy, param, paramValues, labelFor } from './support/archive';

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
