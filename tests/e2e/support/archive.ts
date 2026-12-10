import { expect, test as base, type Page, type Locator, type Request } from '@playwright/test';

/**
 * URL parameter name of one archive instance, as the plugin builds it.
 */
export const param = ( instanceId: string, name: string ): string => `dynamic-archive-${ instanceId }-${ name }`;

/**
 * The router region of one archive instance.
 */
export const region = ( page: Page, instanceId: string ): Locator =>
	page.locator( `[data-wp-router-region="dynamic-archive-${ instanceId }"]` );

/**
 * Opens a fixture page and waits until the view module has loaded and hydrated.
 */
export async function open( page: Page, path: string ): Promise< void > {
	await page.goto( path, { waitUntil: 'networkidle' } );
}

/**
 * Marks the current document, so a later check can tell a client-side navigation (marker kept)
 * from a full page load (marker gone).
 */
export async function markDocument( page: Page ): Promise< void > {
	await page.evaluate( () => {
		( window as unknown as { jcoreDaMarker: boolean } ).jcoreDaMarker = true;
	} );
}

export async function expectSameDocument( page: Page, cause = '' ): Promise< void > {
	const kept = await page.evaluate( () => ( window as unknown as { jcoreDaMarker?: boolean } ).jcoreDaMarker === true );
	expect( kept, `expected a client-side (router) navigation, got a full page load.${ cause }` ).toBe( true );
}

/**
 * WordPress's router gives the next page this long to arrive. After that it stops waiting and
 * loads the page as a full page.
 */
const ROUTER_TIMEOUT = 10_000;

/**
 * Runs an action that should navigate the archive client-side, and waits until the router has
 * updated the URL and the archive is no longer loading.
 *
 * A full page load fails the check. When the server took about ROUTER_TIMEOUT to answer the
 * router, the full load is what WordPress does by design, and the failure says so.
 */
export async function navigateBy(
	page: Page,
	instanceId: string,
	action: () => Promise< unknown >,
	urlMatches: ( url: URL ) => boolean
): Promise< void > {
	await markDocument( page );
	// When each fetch of the router began and ended.
	const fetches = new Map< Request, { start: number; end?: number } >();
	const began = ( request: Request ) => {
		if ( request.resourceType() === 'fetch' ) {
			fetches.set( request, { start: Date.now() } );
		}
	};
	const ended = ( request: Request ) => {
		const times = fetches.get( request );
		if ( times ) {
			times.end ??= Date.now();
		}
	};
	page.on( 'request', began );
	page.on( 'requestfinished', ended );
	page.on( 'requestfailed', ended );
	try {
		await action();
		await page.waitForURL( urlMatches );
		await expect( region( page, instanceId ) ).not.toHaveClass( /(^|\s)is-loading(\s|$)/ );
		await page.waitForLoadState( 'networkidle' );
		// A hover before the click starts a prefetch that can resolve after the navigation.
		await expect( region( page, instanceId ) ).not.toHaveClass( /(^|\s)is-prefetching(\s|$)/ );
	} finally {
		page.off( 'request', began );
		page.off( 'requestfinished', ended );
		page.off( 'requestfailed', ended );
	}
	const now = Date.now();
	const slowest = Math.max( 0, ...[ ...fetches.values() ].map( ( times ) => ( times.end ?? now ) - times.start ) );
	// Says so when the server was the cause, which no change to the plugin can fix.
	const cause =
		slowest >= ROUTER_TIMEOUT - 500
			? ` The server took ${ slowest } ms to answer the router, which loads the page in full after ${ ROUTER_TIMEOUT } ms: another test kept Playground busy.`
			: '';
	await expectSameDocument( page, cause );
}

/**
 * The query parameters of the current page, decoded, in order.
 */
export const searchParams = ( page: Page ): [ string, string ][] => [ ...new URL( page.url() ).searchParams.entries() ];

/**
 * Values of every parameter whose decoded name starts with the given prefix,
 * e.g. `dynamic-archive-all-taxonomy[post_tag]`.
 */
export const paramValues = ( page: Page, prefix: string ): string[] =>
	searchParams( page )
		.filter( ( [ key ] ) => key.startsWith( prefix ) )
		.map( ( [ , value ] ) => value );

export interface Tease {
	id: number;
	title: string;
	type: string;
	sticky: boolean;
	terms: Record< string, string[] >;
}

/**
 * The posts shown by one archive, read from the fixture theme's tease markup.
 */
export async function teases( scope: Locator ): Promise< Tease[] > {
	return scope.locator( '.fixture-tease' ).evaluateAll( ( elements ) =>
		elements.map( ( element ) => {
			const terms: Record< string, string[] > = {};
			element.querySelectorAll( '.fixture-tease__terms li' ).forEach( ( li ) => {
				const taxonomy = li.getAttribute( 'data-taxonomy' ) ?? '';
				( terms[ taxonomy ] ??= [] ).push( ( li.textContent ?? '' ).trim() );
			} );
			return {
				id: Number( element.getAttribute( 'data-post-id' ) ),
				title: ( element.querySelector( '.fixture-tease__title' )?.textContent ?? '' ).trim(),
				type: ( element.querySelector( '.fixture-tease__type' )?.textContent ?? '' ).trim(),
				sticky: element.classList.contains( 'is-sticky' ),
				terms,
			};
		} )
	);
}

export const ids = async ( scope: Locator ): Promise< number[] > => ( await teases( scope ) ).map( ( tease ) => tease.id );

/**
 * Test fixture that fails a test when the page logs a console error or throws.
 */
export const test = base.extend< { pageErrors: string[] } >( {
	pageErrors: [
		async ( { page }, use ) => {
			const errors: string[] = [];
			page.on( 'pageerror', ( error ) => errors.push( `pageerror: ${ error.message }` ) );
			page.on( 'console', ( message ) => {
				if ( message.type() === 'error' ) {
					errors.push( `console.error: ${ message.text() }` );
				}
			} );
			await use( errors );
			expect( errors, 'console errors or uncaught exceptions on the page' ).toEqual( [] );
		},
		{ auto: true },
	],
} );

export { expect };

/**
 * The label of a filter input. The plugin hides the inputs themselves (opacity 0, no pointer
 * events), so visitors click the labels.
 */
export const labelFor = ( scope: Locator, inputId: string ): Locator => scope.locator( `label[for="${ inputId }"]` );

/**
 * Marks a test that asserts the correct behaviour for one of the known defects in
 * docs/design.md section 2. The test is expected to fail until the defect is fixed; when the fix
 * lands, Playwright reports it as "expected to fail, but passed" and the call is removed.
 *
 * JCORE_DA_SHOW_DEFECTS=1 runs these tests as ordinary tests, to see the actual failures.
 */
export function knownDefect( defect: number, description: string ): void {
	test.fail( ! process.env.JCORE_DA_SHOW_DEFECTS, `Defect ${ defect } (docs/design.md section 2): ${ description }` );
}

/**
 * Marks a test that asserts the correct behaviour for a bug found while building this suite,
 * which is not one of the six defects in docs/design.md. Expected to fail until fixed.
 * JCORE_DA_SHOW_DEFECTS=1 runs it as an ordinary test.
 */
export function knownFinding( description: string ): void {
	test.fail( ! process.env.JCORE_DA_SHOW_DEFECTS, `Finding (not in docs/design.md): ${ description }` );
}
