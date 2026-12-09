import { test, expect, type Page } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fetchRendered, extractRecords } from './support/expect';

/*
 * Known defects from docs/design.md section 2 that are not front-end interactions. Each test
 * asserts the correct behaviour. Defects 1 and 2 are covered in two-archives.spec.ts and
 * filters.spec.ts.
 */

const repoRoot = resolve( import.meta.dirname, '../..' );

async function logIn( page: Page ): Promise< void > {
	await page.goto( '/wp-login.php' );
	await page.locator( '#user_login' ).fill( 'admin' );
	await page.locator( '#user_pass' ).fill( 'password' );
	await page.locator( '#wp-submit' ).click();
	await page.waitForURL( /\/wp-admin\/?/ );
}

/**
 * Opens a post in the block editor and waits until the given number of blocks of one type are
 * rendered in the canvas, so their edit() has run. (wp-admin never reaches network idle: the
 * heartbeat keeps polling admin-ajax.php.)
 */
async function openEditor( page: Page, postId: number, blockName: string, count: number ): Promise< void > {
	await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
	await page.waitForFunction( () => !! ( window as unknown as { wp?: any } ).wp?.data?.select( 'core/block-editor' )?.getBlocks()?.length );
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	await expect( canvas.locator( `[data-type="${ blockName }"]` ) ).toHaveCount( count, { timeout: 30_000 } );
	await page.waitForTimeout( 500 );
}

test.describe( 'known defects outside the front end', () => {
	/*
	 * Defect 3: includes/blocks.php (blocks/dynamic-archive.php in 1.1.1) checks is_a( $block, WP_Block_Type::class ) inside a
	 * namespace, so the class resolves to Jcore\DynamicArchive\Blocks\WP_Block_Type, the check is
	 * always false and the plugin's own wp_set_script_translations() never runs.
	 *
	 * Not reproduced as a visible failure: core already calls wp_set_script_translations() for
	 * block.json scripts with a textdomain, and the textdomain registry (fed by the plugin's
	 * load_plugin_textdomain() call) points at the plugin's languages/ directory. So the bundled
	 * JSON translations load anyway. This test guards that outcome. Fixed in 1.2: the check uses
	 * \WP_Block_Type, so the plugin's own call runs too.
	 */
	test( 'editor scripts load their translations from the plugin languages directory (defect 3)', async ( { request } ) => {
		const response = await request.get( '/wp-json/jcore-da-fixture/v1/block-scripts' );
		expect( response.ok() ).toBe( true );
		const blocks = ( await response.json() ) as Record< string, Record< string, { textdomain: string; fi_translations: boolean; fi_files: string[] } > >;
		expect( Object.keys( blocks ).sort() ).toEqual( [ 'jcore/dynamic-archive', 'jcore/latest-posts', 'jcore/post-picker' ] );
		for ( const [ block, handles ] of Object.entries( blocks ) ) {
			expect( Object.keys( handles ).length, block ).toBeGreaterThan( 0 );
			for ( const [ handle, info ] of Object.entries( handles ) ) {
				expect( info.textdomain, handle ).toBe( 'jcore-dynamic-archive' );
				expect( info.fi_translations, handle ).toBe( true );
				expect( info.fi_files, handle ).toEqual( [ expect.stringMatching( /^wp-content\/plugins\/jcore-dynamic-archive\/languages\/jcore-dynamic-archive-fi-[0-9a-f]{32}\.json$/ ) ] );
			}
		}
	} );

	/*
	 * The editor tests log in as the same user. WordPress keeps a user's login sessions in one
	 * user meta value, so two logins at the same moment can overwrite each other's session and one
	 * browser is sent back to the login form. Run them one after another.
	 */
	test.describe( 'in the editor', () => {
		test.describe.configure( { mode: 'default' } );

		/*
		 * Defect 4: edit.js calls setAttributes( { instanceId } ) during render with a per-session
		 * counter (useInstanceId). Opening a post rewrites stored ids and marks the post dirty.
		 * Correct: an existing instanceId is never rewritten and opening a post changes nothing.
		 * Fixed in 1.2: a stored id is kept; only an empty id or a later duplicate gets a new one.
		 */
		test( 'opening a post in the editor keeps stored instance ids and leaves the post clean (defect 4)', async ( { page } ) => {
			await logIn( page );
			await openEditor( page, 902, 'jcore/dynamic-archive', 2 );
			const state = await page.evaluate( () => {
				const wp = ( window as unknown as { wp: any } ).wp;
				return {
					instanceIds: wp.data
						.select( 'core/block-editor' )
						.getBlocks()
						.filter( ( block: { name: string } ) => block.name === 'jcore/dynamic-archive' )
						.map( ( block: { attributes: { instanceId: string } } ) => block.attributes.instanceId ),
					dirty: wp.data.select( 'core/editor' ).isEditedPostDirty(),
				};
			} );
			expect( state ).toEqual( { instanceIds: [ 'first', 'second' ], dirty: false } );
		} );

		/*
		 * Defect 4, the other half: a block without an id gets a short random id once, and a copy of a
		 * block (same id) gets a new id while the original keeps its own.
		 */
		test( 'a new block gets a short id and a duplicated block gets a new id of its own (defect 4)', async ( { page } ) => {
			await logIn( page );
			await openEditor( page, 902, 'jcore/dynamic-archive', 2 );
			await page.evaluate( () => {
				const wp = ( window as unknown as { wp: any } ).wp;
				const editor = wp.data.dispatch( 'core/block-editor' );
				const first = wp.data
					.select( 'core/block-editor' )
					.getBlocks()
					.find( ( block: { name: string } ) => block.name === 'jcore/dynamic-archive' );
				editor.duplicateBlocks( [ first.clientId ], false );
				editor.insertBlock( wp.blocks.createBlock( 'jcore/dynamic-archive' ) );
			} );
			const instanceIds = () =>
				page.evaluate( () =>
					( window as unknown as { wp: any } ).wp.data
						.select( 'core/block-editor' )
						.getBlocks()
						.filter( ( block: { name: string } ) => block.name === 'jcore/dynamic-archive' )
						.map( ( block: { attributes: { instanceId: string } } ) => block.attributes.instanceId )
				);
			await expect.poll( async () => ( await instanceIds() ).every( ( id ) => id !== '' ) ).toBe( true );
			await expect.poll( async () => new Set( await instanceIds() ).size ).toBe( 4 );
			// Order in the post: first, its copy, second, the new block.
			const [ first, copy, second, added ] = await instanceIds();
			expect( [ first, second ] ).toEqual( [ 'first', 'second' ] );
			expect( copy ).toMatch( /^[a-z0-9]{8}$/ );
			expect( added ).toMatch( /^[a-z0-9]{8}$/ );
			// The ids settle: nothing rewrites them again.
			await page.waitForTimeout( 1000 );
			expect( await instanceIds() ).toEqual( [ first, copy, second, added ] );
		} );
	} );

	/*
	 * Defect 5: composer.json autoloads Jcore\DynamicArchive\ from classes/, which does not exist.
	 * Static check of the repository; runs in one project only. Fixed in 1.2: the entry is gone;
	 * the plugin's own autoloader in the main file loads includes/.
	 */
	test( 'every Composer autoload path exists (defect 5)', async ( {}, testInfo ) => {
		test.skip( testInfo.project.name !== 'wp-7.2', 'static repository check, run once' );
		const composer = JSON.parse( readFileSync( resolve( repoRoot, 'composer.json' ), 'utf8' ) );
		const paths = Object.values( composer.autoload?.[ 'psr-4' ] ?? {} ).flat() as string[];
		const missing = paths.filter( ( path ) => ! existsSync( resolve( repoRoot, path ) ) );
		expect( missing ).toEqual( [] );
	} );

	/*
	 * Defect 6: render.php and build_dynamic_archive_block_base_args() read
	 * get_site_option( 'posts_per_page' ), the network option, so on multisite a block without
	 * perPage ignores the site's "Blog pages show at most" setting. ($final_posts in render.php is
	 * never defined; `$final_posts ?? $timber_posts` always picks $timber_posts, so that half has
	 * no observable effect.)
	 *
	 * The fixture site is single-site, where get_site_option() falls back to get_option(), so the
	 * suite cannot show it. The test is kept as a fixme until a multisite fixture project exists.
	 * Fixed in 1.2 (get_option, and $final_posts is gone), but not covered by the suite.
	 */
	test.fixme( 'on multisite a block without perPage uses the site posts_per_page (defect 6)', async () => {} );

	/*
	 * Defect 11 (found while building the suite, not in design.md): has_active_child() in
	 * includes/helpers.php reads $term->parent from get_term(), which gives null or a WP_Error when
	 * a filter value names no term of the taxonomy: text, an unknown id, a term of another taxonomy
	 * or (in slug mode) an unknown slug. Every such request logged an "Undefined property" warning.
	 */
	test( 'filter values that name no term of the taxonomy render without PHP warnings (defect 11)', async ( { request } ) => {
		const paths = [
			'/all-controls/?dynamic-archive-all-taxonomy[category][]=abc',
			'/all-controls/?dynamic-archive-all-taxonomy[category][]=999',
			'/all-controls/?dynamic-archive-all-taxonomy[category][]=20',
			'/slug-mode/?dynamic-archive-slug-taxonomy[category][]=missing',
		];
		for ( const path of paths ) {
			const rendered = await fetchRendered( request, path );
			expect( rendered.status, path ).toBe( 200 );
			expect( extractRecords( rendered.html ).phpErrors, path ).toEqual( [] );
		}
	} );
} );
