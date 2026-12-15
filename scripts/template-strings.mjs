#!/usr/bin/env node
/**
 * Writes a POT file with the texts of the Twig templates.
 *
 * `wp i18n make-pot` reads PHP, JavaScript and block.json, but not Twig. Without this
 * step the texts in templates/ are missing from the generated POT, and updating a .po
 * file from that POT removes their translations. `pnpm make-pot` runs this first and
 * merges the result in with --merge.
 *
 * Usage: node scripts/template-strings.mjs <output.pot>
 *
 * Only the plain forms are read: __( 'Text', 'jcore-dynamic-archive' ) and the same
 * with _e. Anything else (another function, a text that is not a literal, another
 * text domain) stops the script with the file and line, so that no text is left out
 * without anyone noticing.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );
const TEMPLATES = join( ROOT, 'templates' );
const DOMAIN = 'jcore-dynamic-archive';

// Every gettext function Timber gives to Twig. Only the first two are read.
const CALL = /(?<![\w.])(__|_e|_x|_ex|_n|_nx|_n_noop|_nx_noop)\s*\(/g;
const READABLE = new Set( [ '__', '_e' ] );
const LITERAL = String.raw`'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"`;
const ARGUMENTS = new RegExp( String.raw`^\s*(?:${ LITERAL })\s*,\s*(?:${ LITERAL })\s*\)` );

/**
 * @param {string} directory
 * @return {string[]} The Twig files below the directory, sorted.
 */
function twigFiles( directory ) {
	return readdirSync( directory, { withFileTypes: true, recursive: true } )
		.filter( ( entry ) => entry.isFile() && entry.name.endsWith( '.twig' ) )
		.map( ( entry ) => join( entry.parentPath, entry.name ) )
		.sort();
}

/**
 * @param {string} literal The inside of a quoted Twig string.
 * @return {string} The text it stands for.
 */
function unescape( literal ) {
	return literal.replace( /\\(.)/g, '$1' );
}

/**
 * @return {Map<string, string[]>} Each text with the places it is used, as file:line.
 */
function templateStrings() {
	const strings = new Map();
	for ( const file of twigFiles( TEMPLATES ) ) {
		const source = readFileSync( file, 'utf8' );
		const name = relative( ROOT, file ).split( '\\' ).join( '/' );
		for ( const call of source.matchAll( CALL ) ) {
			const line = source.slice( 0, call.index ).split( '\n' ).length;
			const where = `${ name }:${ line }`;
			if ( ! READABLE.has( call[ 1 ] ) ) {
				throw new Error( `${ where }: ${ call[ 1 ] }() is not read by scripts/template-strings.mjs. Add it there before using it in a template.` );
			}
			const args = ARGUMENTS.exec( source.slice( call.index + call[ 0 ].length ) );
			if ( ! args ) {
				throw new Error( `${ where }: ${ call[ 1 ] }() needs a literal text and a literal text domain, and nothing else.` );
			}
			const text = unescape( args[ 1 ] ?? args[ 2 ] );
			const domain = unescape( args[ 3 ] ?? args[ 4 ] );
			if ( domain !== DOMAIN ) {
				throw new Error( `${ where }: the text domain is "${ domain }", not "${ DOMAIN }".` );
			}
			strings.set( text, [ ...( strings.get( text ) ?? [] ), where ] );
		}
	}
	return strings;
}

/**
 * @param {string} text
 * @return {string} The text as a quoted PO string.
 */
function quote( text ) {
	return '"' + text.replace( /\\/g, '\\\\' ).replace( /"/g, '\\"' ).replace( /\n/g, '\\n' ) + '"';
}

const output = process.argv[ 2 ];
if ( ! output ) {
	process.stderr.write( 'Usage: node scripts/template-strings.mjs <output.pot>\n' );
	process.exit( 1 );
}

const strings = templateStrings();
const entries = [ ...strings ].map(
	( [ text, places ] ) => [ ...places.map( ( place ) => `#: ${ place }` ), `msgid ${ quote( text ) }`, 'msgstr ""' ].join( '\n' )
);
const header = [ 'msgid ""', 'msgstr ""', '"Content-Type: text/plain; charset=UTF-8\\n"', `"X-Domain: ${ DOMAIN }\\n"` ].join( '\n' );

mkdirSync( dirname( resolve( output ) ), { recursive: true } );
writeFileSync( output, [ header, ...entries ].join( '\n\n' ) + '\n' );
process.stdout.write( `${ strings.size } template texts written to ${ output }\n` );
