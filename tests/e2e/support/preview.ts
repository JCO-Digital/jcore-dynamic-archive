import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
	APIRequestContext,
	APIResponse,
	Playwright,
} from '@playwright/test';

/*
 * Helpers for the preview route (`POST jcore-dynamic-archive/v1/preview`): a logged-in REST
 * session for one fixture user, and the block attributes stored in a fixture page.
 */

export const PREVIEW_ROUTE = '/?rest_route=/jcore-dynamic-archive/v1/preview';

/** Asks the fixture theme for a site without Timber (see its functions.php). */
export const NO_TIMBER = { 'X-Jcore-Da-No-Timber': '1' };

export interface Session {
	request: APIRequestContext;
	nonce: string;
}

/**
 * Logs a fixture user in with a request context of its own and fetches a REST nonce.
 * Every fixture user but admin has the password `fixture-password`.
 * @param playwright
 * @param baseURL
 * @param user
 */
export async function logInSession(
	playwright: Playwright,
	baseURL: string,
	user: string
): Promise< Session > {
	const request = await playwright.request.newContext( { baseURL } );
	// Sets the test cookie wp-login.php checks for.
	await request.get( '/wp-login.php' );
	const login = await request.post( '/wp-login.php', {
		form: {
			log: user,
			pwd: 'fixture-password',
			testcookie: '1',
			'wp-submit': 'Log In',
		},
		maxRedirects: 0,
	} );
	if ( login.status() !== 302 ) {
		throw new Error(
			`Logging in as ${ user } failed with status ${ login.status() }`
		);
	}
	const nonce = (
		await (
			await request.get( '/wp-admin/admin-ajax.php?action=rest-nonce' )
		).text()
	).trim();
	if ( ! /^[0-9a-f]{10}$/.test( nonce ) ) {
		throw new Error( `No REST nonce for ${ user }: ${ nonce }` );
	}
	return { request, nonce };
}

export interface PreviewBody {
	block: string;
	attributes?: Record< string, unknown >;
	state?: Record< string, unknown >;
	context?: Record< string, unknown >;
}

/**
 * Calls the preview route. Without a session the request carries no login (anonymous).
 * @param request
 * @param body
 * @param nonce
 * @param headers More request headers.
 */
export function preview(
	request: APIRequestContext,
	body: PreviewBody | Record< string, unknown >,
	nonce?: string,
	headers: Record< string, string > = {}
): Promise< APIResponse > {
	return request.post( PREVIEW_ROUTE, {
		headers: { ...headers, ...( nonce ? { 'X-WP-Nonce': nonce } : {} ) },
		data: body,
	} );
}

const pagesDir = resolve( import.meta.dirname, '../../fixtures/pages' );

/**
 * The attributes of every block of one name in a fixture page, in page order (the block
 * comments of tests/fixtures/pages/<slug>.html).
 * @param slug
 * @param blockName
 */
export function pageBlockAttributes(
	slug: string,
	blockName: string
): Record< string, unknown >[] {
	const markup = readFileSync(
		resolve( pagesDir, `${ slug }.html` ),
		'utf8'
	);
	const pattern = new RegExp(
		`<!-- wp:${ blockName.replace( '/', '\\/' ) } (\\{.*?\\}) /-->`,
		'g'
	);
	return [ ...markup.matchAll( pattern ) ].map(
		( match ) => JSON.parse( match[ 1 ] ) as Record< string, unknown >
	);
}
