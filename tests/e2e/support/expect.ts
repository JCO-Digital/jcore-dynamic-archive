import type { APIRequestContext } from '@playwright/test';

/*
 * Helpers for the expect (snapshot) tests: fetch a page without a browser, cut out the blocks,
 * and normalize what differs between runs or servers.
 *
 * Normalization, and nothing else:
 * - the server origin (scheme, host, port), also JSON-escaped and URL-encoded, becomes {origin};
 * - asset version query strings (ver=...) become ver={ver};
 * - nonces become {nonce} (none appear for anonymous visitors today; kept for safety);
 * - each line is trimmed and empty lines dropped, so template indentation is not part of the
 *   contract (text and attributes still are);
 * - data-wp-context JSON is pretty-printed so diffs show which key changed.
 */

export const EXPECT_HEADER = { 'X-Jcore-Da-Expect': '1' };

export interface RenderedPage {
	status: number;
	html: string;
}

export async function fetchRendered( request: APIRequestContext, path: string ): Promise< RenderedPage > {
	const response = await request.get( path, { headers: EXPECT_HEADER, maxRedirects: 0 } );
	return { status: response.status(), html: await response.text() };
}

export interface RenderedBlock {
	index: number;
	name: string;
	html: string;
}

/**
 * Blocks wrapped in marker comments by the fixture mu-plugin (only on requests carrying the
 * expect header).
 */
export function extractBlocks( html: string ): RenderedBlock[] {
	const blocks: RenderedBlock[] = [];
	const pattern = /<!-- jcore-da-block:start (\d+) (\S+) -->([\s\S]*?)<!-- jcore-da-block:end \1 -->/g;
	for ( const match of html.matchAll( pattern ) ) {
		blocks.push( { index: Number( match[ 1 ] ), name: match[ 2 ], html: match[ 3 ] } );
	}
	return blocks;
}

export interface Records {
	queries: { hook: string; instanceId: string | null; args: unknown }[];
	phpErrors: { type: number; message: string; file: string; line: number }[];
}

export function extractRecords( html: string ): Records {
	const match = /<script type="application\/json" id="jcore-da-fixture-records">([\s\S]*?)<\/script>/.exec( html );
	if ( ! match ) {
		throw new Error( 'No recorded query args in the page: is the fixture mu-plugin loaded?' );
	}
	return JSON.parse( match[ 1 ] ) as Records;
}

/**
 * The jcore/dynamic-archive part of the Interactivity API server state (where the global
 * `prefix` lives), or null when the page has none.
 */
export function extractInteractivityState( html: string ): unknown {
	const match = /<script\b[^>]*\bid="wp-script-module-data-@wordpress\/interactivity"[^>]*>([\s\S]*?)<\/script>/.exec( html );
	if ( ! match ) {
		return null;
	}
	const data = JSON.parse( match[ 1 ] ) as { state?: Record< string, unknown > };
	return data.state?.[ 'jcore/dynamic-archive' ] ?? null;
}

export function normalize( text: string, baseURL: string ): string {
	const { origin, host } = new URL( baseURL );
	let out = text;
	for ( const form of [ origin, origin.replaceAll( '/', '\\/' ), encodeURIComponent( origin ) ] ) {
		out = out.split( form ).join( '{origin}' );
	}
	out = out.split( host ).join( '{host}' );
	out = out.replace( /([?&](?:amp;|#038;)?ver=)[^"'&\s<>]+/g, '$1{ver}' );
	out = out.replace( /((?:_wpnonce|nonce)["']?\s*[:=]\s*["']?)[0-9a-f]{10}\b/gi, '$1{nonce}' );
	return out;
}

function prettyContext( html: string ): string {
	return html.replace( /data-wp-context='([^']*)'/g, ( whole, value: string ) => {
		const separator = value.indexOf( '::' );
		const hasNamespace = separator > 0 && /^[\w/-]+$/.test( value.slice( 0, separator ) );
		const namespace = hasNamespace ? value.slice( 0, separator + 2 ) : '';
		const json = hasNamespace ? value.slice( separator + 2 ) : value;
		try {
			return `data-wp-context='${ namespace }${ JSON.stringify( JSON.parse( json ), null, '\t' ) }'`;
		} catch {
			return whole;
		}
	} );
}

export function tidyHtml( html: string ): string {
	const lines = html
		.split( '\n' )
		.map( ( line ) => line.trim() )
		.filter( ( line ) => line !== '' );
	return prettyContext( lines.join( '\n' ) ) + '\n';
}

/**
 * The snapshot text of every jcore block on a page.
 */
export function blocksSnapshot( html: string, baseURL: string ): string {
	const blocks = extractBlocks( html );
	if ( ! blocks.length ) {
		return '<!-- no jcore blocks on this page -->\n';
	}
	return blocks
		.map( ( block ) => `<!-- block ${ block.index }: ${ block.name } -->\n${ tidyHtml( normalize( block.html, baseURL ) ) }` )
		.join( '\n' );
}

/**
 * The snapshot JSON of a page: HTTP status, WP_Query args per block, PHP errors raised from the
 * plugin's files, and the plugin's global Interactivity API state.
 */
export function recordsSnapshot( page: RenderedPage, baseURL: string ): string {
	const records = extractRecords( page.html );
	const snapshot = {
		status: page.status,
		queries: records.queries,
		phpErrors: records.phpErrors,
		interactivityState: extractInteractivityState( page.html ),
	};
	return normalize( JSON.stringify( snapshot, null, '\t' ), baseURL ) + '\n';
}
