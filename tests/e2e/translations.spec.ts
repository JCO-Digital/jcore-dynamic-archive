import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect, open, region, param } from './support/archive';

/*
 * The texts in the Twig templates (the "Load more" button, the pagination labels, the filter
 * placeholders) are translated in the plugin's own .po files. `wp i18n make-pot` does not read
 * Twig, so scripts/template-strings.mjs adds them to the POT. Without that step, updating the
 * .po files from the POT removes their translations: that happened once while 1.2 was built,
 * and Finnish and Swedish sites would have shown these texts in English.
 */

const LANGUAGES = resolve( import.meta.dirname, '../../languages' );
const DOMAIN = 'jcore-dynamic-archive';

type Entry = { text: string; translation: string; places: string[] };

/**
 * Reads the entries of a PO or POT file. Plural forms and contexts are not used by the plugin.
 * @param file
 */
function entries( file: string ): Entry[] {
	const quoted = ( lines: string ): string =>
		[ ...lines.matchAll( /"((?:[^"\\]|\\.)*)"/g ) ].map( ( match ) => match[ 1 ] ).join( '' ).replace( /\\(.)/g, ( _, char: string ) => ( char === 'n' ? '\n' : char ) );
	return readFileSync( resolve( LANGUAGES, file ), 'utf8' )
		.split( /\n\s*\n/ )
		.map( ( block ) => ( {
			text: quoted( /^msgid ((?:"(?:[^"\\]|\\.)*"\s*)+)/m.exec( block )?.[ 1 ] ?? '' ),
			translation: quoted( /^msgstr ((?:"(?:[^"\\]|\\.)*"\s*)+)/m.exec( block )?.[ 1 ] ?? '' ),
			places: [ ...block.matchAll( /^#: (.+)$/gm ) ].map( ( match ) => match[ 1 ] ),
		} ) )
		.filter( ( entry ) => entry.text !== '' );
}

/*
 * One line for each text in the templates: where a visitor meets it, and what it says in
 * Finnish and in Swedish. "Search..." is in two templates. WordPress turns three dots in a
 * text (not in an attribute) into an ellipsis.
 */
type Check = { text: string; fi: string; sv: string; id: string; selector: string; attribute?: string };
const PLAIN = '/all-controls/';
const PICKED = `/all-controls/?${ param( 'all', 'taxonomy' ) }[material][0]=41`;
const EMPTY = `/all-controls/?${ param( 'all', 'search' ) }=no-post-has-this-text`;
const SECOND = `/numbered/?${ param( 'paged', 'archive-paged' ) }=2`;
const CHECKS: Record< string, Check[] > = {
	[ PLAIN ]: [
		{ text: 'Show all', fi: 'Näytä kaikki', sv: 'Visa alla', id: 'all', selector: 'label[for="taxonomy-all-category-"]' },
		{ text: 'Select', fi: 'Valitse', sv: 'Välj', id: 'all', selector: 'option[data-taxonomy="topic"][value=""]' },
		{ text: 'Select...', fi: 'Valitse…', sv: 'Välj…', id: 'all', selector: '.jcore-multiselect__placeholder' },
		{ text: 'Search...', fi: 'Hae...', sv: 'Sök...', id: 'all', selector: '.jcore-multiselect__search-input', attribute: 'placeholder' },
		{ text: 'Search...', fi: 'Hae...', sv: 'Sök...', id: 'all', selector: '#dynamic-archive-all-search-input', attribute: 'placeholder' },
		{ text: 'Order by', fi: 'Järjestä', sv: 'Sortera', id: 'all', selector: '.wp-block-jcore-dynamic-archive__filters__sort option[value=""]' },
		{ text: 'Pagination', fi: 'Sivumerkinnät', sv: 'Paginering', id: 'all', selector: 'nav.wp-block-jcore-dynamic-archive__pagination', attribute: 'aria-label' },
	],
	[ PICKED ]: [
		// Term 41 is "Steel".
		{ text: 'Remove %s', fi: 'Poista Steel', sv: 'Ta bort Steel', id: 'all', selector: '.jcore-multiselect__pill-remove', attribute: 'aria-label' },
	],
	[ EMPTY ]: [
		{ text: 'No posts found', fi: 'Artikkeleita ei löytynyt', sv: 'Inga inlägg hittades', id: 'all', selector: '.wp-block-jcore-dynamic-archive-posts__empty' },
	],
	[ SECOND ]: [
		{ text: 'First page', fi: 'Ensimmäinen sivu', sv: 'Första sidan', id: 'paged', selector: '.wp-block-jcore-dynamic-archive__pagination__link-first' },
		{ text: 'Previous page', fi: 'Edellinen sivu', sv: 'Föregående sida', id: 'paged', selector: '.wp-block-jcore-dynamic-archive__pagination__link-previous' },
		{ text: 'Next page', fi: 'Seuraava sivu', sv: 'Nästa sida', id: 'paged', selector: '.wp-block-jcore-dynamic-archive__pagination__link-next' },
		{ text: 'Last page', fi: 'Viimeinen sivu', sv: 'Sista sidan', id: 'paged', selector: '.wp-block-jcore-dynamic-archive__pagination__link-last' },
	],
	'/load-more/': [
		{ text: 'Load more', fi: 'Lataa lisää', sv: 'Ladda mer', id: 'more', selector: '.wp-block-jcore-dynamic-archive-posts__load_more' },
	],
	'/date-filter/': [
		{ text: 'From', fi: 'Alkaen', sv: 'Från', id: 'range', selector: 'label[for$="-from"]' },
		{ text: 'To', fi: 'Päättyen', sv: 'Till', id: 'range', selector: 'label[for$="-to"]' },
	],
};

test.describe( 'translations of the template texts', () => {
	const inTemplates = entries( `${ DOMAIN }.pot` ).filter( ( entry ) => entry.places.some( ( place ) => place.startsWith( 'templates/' ) ) );

	test( 'every template text is in the POT, and this spec checks each of them', () => {
		const checked = new Set( Object.values( CHECKS ).flatMap( ( checks ) => checks.map( ( check ) => check.text ) ) );
		expect( inTemplates.map( ( entry ) => entry.text ).sort() ).toEqual( [ ...checked ].sort() );
	} );

	for ( const [ language, file ] of [ [ 'fi', 'fi' ], [ 'sv', 'sv_SE' ] ] as const ) {
		test( `every template text has a translation in the ${ file } .po file`, () => {
			const translated = new Map( entries( `${ DOMAIN }-${ file }.po` ).map( ( entry ) => [ entry.text, entry.translation ] ) );
			const missing = inTemplates.map( ( entry ) => entry.text ).filter( ( text ) => ! translated.get( text ) );
			expect( missing ).toEqual( [] );
		} );

		test( `a page in ${ file } shows the template texts in that language`, async ( { page } ) => {
			for ( const [ path, checks ] of Object.entries( CHECKS ) ) {
				await open( page, `${ path }${ path.includes( '?' ) ? '&' : '?' }jcore-da-locale=${ language }` );
				for ( const check of checks ) {
					const element = region( page, check.id ).locator( check.selector ).first();
					const message = `"${ check.text }" on ${ path }`;
					if ( check.attribute ) {
						await expect( element, message ).toHaveAttribute( check.attribute, check[ language ] );
					} else {
						await expect( element, message ).toHaveText( check[ language ] );
					}
				}
			}
		} );
	}

	test( 'the same pages are in English without the language switch', async ( { page } ) => {
		await open( page, '/load-more/' );
		await expect( region( page, 'more' ).locator( '.wp-block-jcore-dynamic-archive-posts__load_more' ) ).toHaveText( 'Load more' );
	} );
} );
