#!/usr/bin/env node
/**
 * Starts WordPress Playground with the plugin, the fixture themes, the fixture mu-plugin and the
 * seeded content from .wp/blueprint.json.
 *
 *   node tests/playground.mjs --wp=7.2 --php=8.4 --port=9472
 *
 * Every start is a fresh, in-memory site: the blueprint installs and seeds it again.
 * playwright.config.ts imports playgroundArgs() so the suite and `pnpm playground` boot the
 * exact same site.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );

/**
 * @param {{ wp: string, php: string, port: number|string }} options
 * @returns {string[]} Arguments for `wp-playground-cli`.
 */
export function playgroundArgs( { wp, php, port } ) {
	const fixtures = resolve( root, 'tests/fixtures' );
	return [
		'server',
		`--wp=${ wp }`,
		`--php=${ php }`,
		`--port=${ port }`,
		`--blueprint=${ resolve( root, '.wp/blueprint.json' ) }`,
		`--mount=${ root }:/wordpress/wp-content/plugins/jcore-dynamic-archive`,
		`--mount=${ fixtures }/themes/jcore-da-fixture:/wordpress/wp-content/themes/jcore-da-fixture`,
		`--mount=${ fixtures }/themes/jcore-da-fixture-override:/wordpress/wp-content/themes/jcore-da-fixture-override`,
		`--mount=${ fixtures }/mu-plugins/jcore-da-fixtures.php:/wordpress/wp-content/mu-plugins/jcore-da-fixtures.php`,
	];
}

/**
 * Fails early with a useful message when a build step was skipped.
 */
export function assertPrerequisites() {
	const missing = [
		[ 'blocks/build/dynamic-archive/block.json', 'make install && make build' ],
		[ 'tests/fixtures/themes/jcore-da-fixture/vendor/autoload.php', 'pnpm fixtures:install' ],
	].filter( ( [ file ] ) => ! existsSync( resolve( root, file ) ) );
	if ( missing.length ) {
		throw new Error(
			'Playground prerequisites missing:\n' +
				missing.map( ( [ file, fix ] ) => `  ${ file } (run: ${ fix })` ).join( '\n' )
		);
	}
}

const isMain = process.argv[ 1 ] && resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url );
if ( isMain ) {
	const options = { wp: '7.2', php: '8.4', port: 9472 };
	for ( const arg of process.argv.slice( 2 ) ) {
		const match = /^--(wp|php|port)=(.+)$/.exec( arg );
		if ( ! match ) {
			console.error( `Unknown argument ${ arg }. Use --wp=, --php= and --port=.` );
			process.exit( 2 );
		}
		options[ match[ 1 ] ] = match[ 2 ];
	}
	assertPrerequisites();
	const cli = resolve( root, 'node_modules/.bin/wp-playground-cli' );
	const child = spawn( cli, playgroundArgs( options ), { stdio: 'inherit', cwd: root } );
	child.on( 'exit', ( code ) => process.exit( code ?? 1 ) );
	for ( const signal of [ 'SIGINT', 'SIGTERM' ] ) {
		process.on( signal, () => child.kill( signal ) );
	}
}
