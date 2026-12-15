import type { Page, Route } from '@playwright/test';
import { test, expect, open, region, labelFor, param, paramValues } from './support/archive';

/*
 * The loading class (is-loading on the archive). archive.twig binds it to state.isLoading:
 * the block's own context.isLoading, which the actions set on every WordPress version, or, on
 * WordPress 7.2 and later, a navigation the core/router store reports for the block's region
 * (state.navigating with state.initiator).
 *
 * The archive's page requests are held back here, so the tests can look at the archive while
 * a navigation is in flight.
 */
const ID = 'all';
const PAGE = '/all-controls/';
const tagParam = `${ param( ID, 'taxonomy' ) }[post_tag]`;
const LOADING = /(^|\s)is-loading(\s|$)/;

/** How many tags a request for the archive filters by. */
const tagCount = ( url: string ): number =>
	[ ...new URL( url ).searchParams.keys() ].filter( ( key ) => key.startsWith( tagParam ) ).length;

/**
 * Holds every request that filters by tags until released, keyed by the number of tags.
 */
async function holdTagRequests( page: Page ) {
	const held = new Map< number, Route[] >();
	await page.route(
		( url ) => tagCount( url.href ) > 0,
		( route ) => {
			const count = tagCount( route.request().url() );
			held.set( count, [ ...( held.get( count ) ?? [] ), route ] );
		}
	);
	return {
		held,
		release: async ( count: number ) => {
			const routes = held.get( count ) ?? [];
			held.delete( count );
			await Promise.all( routes.map( ( route ) => route.continue() ) );
		},
	};
}

/** Whether the project's WordPress has the 7.2 router navigation state. */
const routerReportsNavigation = ( wp: unknown ): boolean => wp === 'nightly' || Number.parseFloat( String( wp ) ) >= 7.2;

test.describe( 'loading class', () => {
	test.beforeEach( async ( { page } ) => {
		await open( page, PAGE );
	} );

	test( 'is on while a filter navigation is in flight and off after it', async ( { page } ) => {
		const archive = region( page, ID );
		const requests = await holdTagRequests( page );
		await expect( archive ).not.toHaveClass( LOADING );

		await labelFor( archive, `taxonomy-${ ID }-post_tag-20` ).click();
		await expect( archive ).toHaveClass( LOADING );
		await expect.poll( () => requests.held.has( 1 ) ).toBe( true );

		await requests.release( 1 );
		await page.waitForURL( () => paramValues( page, tagParam ).length === 1 );
		await expect( archive ).not.toHaveClass( LOADING );
		expect( paramValues( page, tagParam ) ).toEqual( [ '20' ] );
	} );

	test( 'stays on while a newer navigation of the same archive is in flight', async ( { page }, testInfo ) => {
		test.skip(
			! routerReportsNavigation( testInfo.project.metadata.wp ),
			'Needs the core/router navigation state of WordPress 7.2; before it the class follows context.isLoading alone, covered above.'
		);
		const archive = region( page, ID );
		const requests = await holdTagRequests( page );

		// First navigation: one tag. Second, before the first has loaded: two tags.
		await labelFor( archive, `taxonomy-${ ID }-post_tag-20` ).click();
		await expect.poll( () => requests.held.has( 1 ) ).toBe( true );
		await labelFor( archive, `taxonomy-${ ID }-post_tag-21` ).click();
		await expect.poll( () => requests.held.has( 2 ) ).toBe( true );

		// The first page arrives: the router abandons that navigation for the newer one, and the
		// first action clears context.isLoading. The newer navigation is still in flight.
		const firstLoaded = page.waitForResponse( ( response ) => tagCount( response.url() ) === 1 );
		await requests.release( 1 );
		await firstLoaded;
		await page.evaluate( () => new Promise( ( resolve ) => setTimeout( resolve, 500 ) ) );
		await expect( archive ).toHaveClass( LOADING, { timeout: 1_000 } );
		expect( paramValues( page, tagParam ) ).toEqual( [] );

		await requests.release( 2 );
		await page.waitForURL( () => paramValues( page, tagParam ).length === 2 );
		await expect( archive ).not.toHaveClass( LOADING );
		expect( paramValues( page, tagParam ) ).toEqual( [ '20', '21' ] );
	} );
} );
