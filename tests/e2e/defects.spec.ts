import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fetchRendered, extractRecords } from './support/expect';
import { logIn, openEditor } from './support/editor';

/*
 * Known defects from docs/design.md section 2 that are not front-end interactions. Each test
 * asserts the correct behaviour. Defects 1 and 2 are covered in two-archives.spec.ts and
 * filters.spec.ts.
 */

const repoRoot = resolve( import.meta.dirname, '../..' );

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

		/*
		 * Not a defect: the editor offers the controls and sort options registered on
		 * jcore_dynamic_archive_register (the fixture plugin adds "pills" and "Rating ↓") after the
		 * plugin's own, in the same order as before. It is here so its login runs after the others.
		 */
		test( 'the editor offers the registered filter controls and sort options', async ( { page } ) => {
			/** Selects the archive block and shows its settings. */
			const selectArchive = () =>
				page.evaluate( () => {
					const wp = ( window as unknown as { wp: any } ).wp;
					const block = wp.data
						.select( 'core/block-editor' )
						.getBlocks()
						.find( ( candidate: { name: string } ) => candidate.name === 'jcore/dynamic-archive' );
					wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
					wp.data.dispatch( 'core/edit-post' ).openGeneralSidebar( 'edit-post/block' );
				} );
			const isDirty = () => page.evaluate( () => ( window as unknown as { wp: any } ).wp.data.select( 'core/editor' ).isEditedPostDirty() );
			const sidebar = page.locator( '.interface-complementary-area' );

			await logIn( page );

			// /registered-sort/ offers date-DESC, fixture_rating-DESC and title-ASC.
			await openEditor( page, 914, 'jcore/dynamic-archive', 1 );
			await selectArchive();
			const sortList = sidebar.locator( 'p', { hasText: 'Options to show in dropdown' } ).locator( 'xpath=..' );
			const readSortLabels = async () => ( await sortList.locator( 'label' ).allTextContents() ).map( ( text ) => text.trim() );
			// The taxonomy options follow once the post type's taxonomies have loaded.
			await expect.poll( readSortLabels ).toEqual( expect.arrayContaining( [ 'Categories ↑', 'Categories ↓', 'Tags ↑', 'Tags ↓' ] ) );
			const sortLabels = await readSortLabels();
			expect( sortLabels.slice( 0, 5 ) ).toEqual( [ 'Date ↓', 'Date ↑', 'Title ↑', 'Title ↓', 'Rating ↓' ] );
			const checked = await sortList.locator( 'label' ).evaluateAll( ( labels ) =>
				( labels as HTMLLabelElement[] )
					.filter( ( label ) => ( document.getElementById( label.htmlFor ) as HTMLInputElement | null )?.checked )
					.map( ( label ) => label.textContent?.trim() )
			);
			expect( checked ).toEqual( [ 'Date ↓', 'Title ↑', 'Rating ↓' ] );
			expect( await isDirty() ).toBe( false );

			// /extensions/ filters material ("chips", not registered) and post_tag ("pills").
			await openEditor( page, 913, 'jcore/dynamic-archive', 1 );
			await selectArchive();
			const filterTypes = sidebar.getByLabel( 'Filter type', { exact: true } );
			await expect( filterTypes ).toHaveCount( 2 );
			for ( const select of await filterTypes.all() ) {
				expect( ( await select.locator( 'option' ).allTextContents() ).map( ( text ) => text.trim() ) ).toEqual( [ 'Checkbox', 'Radio', 'Dropdown', 'Multiselect', 'Pills' ] );
			}
			expect( await filterTypes.evaluateAll( ( selects ) => selects.map( ( select ) => ( select as HTMLSelectElement ).value ) ) ).toContain( 'pills' );
			expect( await isDirty() ).toBe( false );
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
