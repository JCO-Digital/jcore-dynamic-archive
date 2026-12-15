#!/usr/bin/env node
/**
 * Runs Plugin Check on what ships, the way the check job of .github/workflows/release.yml does:
 * the tree minus .distignore in dist/jcore-dynamic-archive, with only the release's Composer
 * packages in vendor/, then `wp plugin check` in a throwaway WordPress Playground that installs
 * the latest Plugin Check from WordPress.org (.wp/plugin-check.blueprint.json).
 *
 *   pnpm plugin-check                     # the findings as a table
 *   pnpm plugin-check --format=json       # further arguments go to `wp plugin check`
 *
 * Needs `pnpm build` (and `pnpm i18n`, as CI runs it) first, and network access. Exits 1 when
 * Plugin Check reports anything.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { root } from './playground.mjs';

const slug = 'jcore-dynamic-archive';
const dist = resolve( root, 'dist', slug );

/**
 * Runs a command in the checkout and stops the script when it fails.
 *
 * @param {string}   command
 * @param {string[]} args
 */
function run( command, args ) {
	const result = spawnSync( command, args, { cwd: root, stdio: 'inherit' } );
	if ( result.status !== 0 ) {
		console.error( `${ command } ${ args.join( ' ' ) } failed.` );
		process.exit( result.status ?? 1 );
	}
}

if ( ! existsSync( resolve( root, 'build/blocks-manifest.php' ) ) ) {
	console.error( 'build/ is missing (run: pnpm build).' );
	process.exit( 1 );
}

// The same rsync as CI. vendor/ is left out and installed again without the development
// packages, instead of running `composer install --no-dev` in the checkout as CI does. In a git
// worktree .git is a file, which the `/.git/` line of .distignore does not match.
rmSync( dist, { recursive: true, force: true } );
mkdirSync( dist, { recursive: true } );
run( 'rsync', [ '-a', '--exclude-from=.distignore', '--exclude=.distignore', '--exclude=/dist', '--exclude=/vendor', '--exclude=/.git', './', `${ dist }/` ] );
copyFileSync( resolve( root, 'composer.lock' ), resolve( dist, 'composer.lock' ) );
run( 'composer', [ 'install', '--no-dev', '--no-interaction', '--prefer-dist', '--quiet', `--working-dir=${ dist }` ] );
rmSync( resolve( dist, 'composer.lock' ) );

// The arguments of WordPress/plugin-check-action with the inputs release.yml gives it.
const args = [
	'php',
	'--wp=7.2',
	'--php=8.2',
	`--blueprint=${ resolve( root, '.wp/plugin-check.blueprint.json' ) }`,
	`--mount=${ dist }:/wordpress/wp-content/plugins/${ slug }`,
	'--',
	'/tmp/wp-cli.phar',
	'--path=/wordpress',
	'plugin',
	'check',
	slug,
	'--exclude-directories=vendor',
	'--ignore-codes=plugin_header_requires_plugins_not_in_directory',
	'--require=/wordpress/wp-content/plugins/plugin-check/cli.php',
	...process.argv.slice( 2 ),
];

// `wp plugin check` exits 0 whatever it finds; every finding is listed under a `FILE:` line.
let output = '';
const child = spawn( resolve( root, 'node_modules/.bin/wp-playground-cli' ), args, { cwd: root, stdio: [ 'ignore', 'pipe', 'inherit' ] } );
child.stdout.on( 'data', ( chunk ) => {
	output += chunk;
	process.stdout.write( chunk );
} );
child.on( 'exit', ( code ) => process.exit( code || ( /^FILE: /m.test( output ) ? 1 : 0 ) ) );
