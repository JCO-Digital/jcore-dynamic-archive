import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fetchRendered, extractRecords } from './support/expect';
import { closeWelcomeGuide, logIn, openEditor } from './support/editor';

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
	 * Found while building 1.2, not one of the defects: the notice about blocks that could not be
	 * registered was printed in English only. It now goes through the plugin's translations.
	 */
	test( 'the notice about blocks that could not be registered is translated', async ( { request } ) => {
		const response = await request.get( '/?rest_route=/jcore-da-fixture/v1/registration-notice' );
		expect( response.ok() ).toBe( true );
		const { html } = ( await response.json() ) as { html: string };
		expect( html ).toContain( 'notice' );
		expect( html ).not.toContain( 'Dynamic Archive blocks could not be registered.' );
		expect( html ).toContain( 'Dynamic Archive -lohkojen rekisteröinti epäonnistui.' );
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
		 * Found while building 1.2, not one of the defects: the Dynamic Archive editor wrote the
		 * site's posts-per-page number into every block that had none, so opening such a post
		 * marked it as changed and a new block stored a number the site setting should decide.
		 * The other blocks' editors open clean too, and Latest posts still lists the taxonomies of
		 * its post types.
		 */
		test( 'opening a post never writes a per-page number, and the other editors open clean', async ( { page } ) => {
			const isDirty = () => page.evaluate( () => ( window as unknown as { wp: any } ).wp.data.select( 'core/editor' ).isEditedPostDirty() );
			const perPages = () =>
				page.evaluate( () =>
					( window as unknown as { wp: any } ).wp.data
						.select( 'core/block-editor' )
						.getBlocks()
						.filter( ( block: { name: string } ) => block.name === 'jcore/dynamic-archive' )
						.map( ( block: { attributes: { perPage?: number } } ) => block.attributes.perPage ?? null )
				);

			await logIn( page );
			// faceted.html has a Dynamic Archive block without a per-page number.
			await openEditor( page, 906, 'jcore/dynamic-archive', 1 );
			expect( await perPages() ).toEqual( [ null ] );
			expect( await isDirty() ).toBe( false );
			await page.evaluate( () => {
				const wp = ( window as unknown as { wp: any } ).wp;
				wp.data.dispatch( 'core/block-editor' ).insertBlock( wp.blocks.createBlock( 'jcore/dynamic-archive' ) );
			} );
			await expect.poll( async () => ( await perPages() ).length ).toBe( 2 );
			await page.waitForTimeout( 1000 );
			expect( await perPages() ).toEqual( [ null, null ] );

			await openEditor( page, 908, 'jcore/latest-posts', 4 );
			expect( await isDirty() ).toBe( false );
			await closeWelcomeGuide( page );
			await page.evaluate( () => {
				const wp = ( window as unknown as { wp: any } ).wp;
				const block = wp.data
					.select( 'core/block-editor' )
					.getBlocks()
					.find( ( candidate: { name: string } ) => candidate.name === 'jcore/latest-posts' );
				wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
				wp.data.dispatch( 'core/edit-post' ).openGeneralSidebar( 'edit-post/block' );
			} );
			const sidebar = page.locator( '.interface-complementary-area' );
			const filters = sidebar.locator( '.components-panel__body-toggle', { hasText: /^\s*Filters\s*$/ } );
			if ( ( await filters.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
				await filters.click();
			}
			await expect( sidebar.getByText( /Show only items with selected: Tags/i ) ).toBeVisible();

			await openEditor( page, 909, 'jcore/post-picker', 3 );
			expect( await isDirty() ).toBe( false );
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

		/*
		 * Not a defect: the "More filters" settings add, edit, reorder and remove entries of the
		 * `filters` attribute. An entry's id is made once, is unique in the block and stays through
		 * every edit, a save and a reload. /editor-filters/ (page 916) is used by this test only;
		 * the test empties its `filters` first, so it can run again on the same site.
		 */
		test( 'the editor adds, edits, reorders and removes filters, and their ids stay after a save', async ( { page } ) => {
			const sidebar = page.locator( '.interface-complementary-area' );
			const readFilters = () =>
				page.evaluate( () => {
					const wp = ( window as unknown as { wp: any } ).wp;
					return wp.data
						.select( 'core/block-editor' )
						.getBlocks()
						.find( ( block: { name: string } ) => block.name === 'jcore/dynamic-archive' ).attributes.filters;
				} );
			const openSettings = async () => {
				await openEditor( page, 916, 'jcore/dynamic-archive', 1 );
				await closeWelcomeGuide( page );
				await page.evaluate( () => {
					const wp = ( window as unknown as { wp: any } ).wp;
					const block = wp.data
						.select( 'core/block-editor' )
						.getBlocks()
						.find( ( candidate: { name: string } ) => candidate.name === 'jcore/dynamic-archive' );
					wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
					wp.data.dispatch( 'core/edit-post' ).openGeneralSidebar( 'edit-post/block' );
				} );
				// The panel's toggle has an icon, so it is found by its text rather than its name.
				const panel = sidebar.locator( '.components-panel__body-toggle', { hasText: /^\s*Filters\s*$/ } );
				if ( ( await panel.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
					await panel.click();
				}
			};
			const save = async () => {
				await page.evaluate( () => ( window as unknown as { wp: any } ).wp.data.dispatch( 'core/editor' ).savePost() );
				await expect
					.poll( () =>
						page.evaluate( () => {
							const editor = ( window as unknown as { wp: any } ).wp.data.select( 'core/editor' );
							return ! editor.isSavingPost() && ! editor.isEditedPostDirty();
						} )
					)
					.toBe( true );
			};
			const entry = ( id: string ) => sidebar.locator( `.jcore-source-filter[data-filter-id="${ id }"]` );
			const add = async () => {
				await sidebar.getByLabel( 'Filter source', { exact: true } ).selectOption( 'author' );
				await sidebar.getByRole( 'button', { name: 'Add filter', exact: true } ).click();
			};

			await logIn( page );
			await openSettings();
			// Start from an empty list, whatever an earlier run left.
			await page.evaluate( () => {
				const wp = ( window as unknown as { wp: any } ).wp;
				const block = wp.data
					.select( 'core/block-editor' )
					.getBlocks()
					.find( ( candidate: { name: string } ) => candidate.name === 'jcore/dynamic-archive' );
				wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( block.clientId, { filters: [] } );
			} );
			await expect( sidebar.locator( '.jcore-source-filter' ) ).toHaveCount( 0 );

			// The source list offers the registered sources but not the taxonomy source.
			const sources = await sidebar.getByLabel( 'Filter source', { exact: true } ).locator( 'option' ).evaluateAll( ( options ) => options.map( ( option ) => ( option as HTMLOptionElement ).value ) );
			expect( sources ).toContain( 'author' );
			expect( sources ).not.toContain( 'taxonomy' );

			await add();
			await add();
			await expect.poll( readFilters ).toEqual( [
				{ id: 'author', source: 'author', control: 'checkbox' },
				{ id: 'author-2', source: 'author', control: 'checkbox' },
			] );

			await entry( 'author-2' ).getByLabel( 'Label', { exact: true } ).fill( 'Writer' );
			await entry( 'author-2' ).getByLabel( 'Filter type', { exact: true } ).selectOption( 'dropdown' );
			await entry( 'author-2' ).getByRole( 'button', { name: 'Move up' } ).click();
			await add();
			await expect.poll( readFilters ).toEqual( [
				{ id: 'author-2', source: 'author', control: 'dropdown', label: 'Writer' },
				{ id: 'author', source: 'author', control: 'checkbox' },
				{ id: 'author-3', source: 'author', control: 'checkbox' },
			] );
			await entry( 'author-3' ).getByRole( 'button', { name: 'Remove filter' } ).click();
			// An emptied label is removed from the entry, not stored as ''.
			await entry( 'author' ).getByLabel( 'Label', { exact: true } ).fill( 'Organiser' );
			await entry( 'author' ).getByLabel( 'Label', { exact: true } ).fill( '' );
			const edited = [
				{ id: 'author-2', source: 'author', control: 'dropdown', label: 'Writer' },
				{ id: 'author', source: 'author', control: 'checkbox' },
			];
			await expect.poll( readFilters ).toEqual( edited );

			await save();
			await openSettings();
			expect( await readFilters() ).toEqual( edited );
			await expect( sidebar.locator( '.jcore-source-filter' ) ).toHaveCount( 2 );
			expect( await sidebar.locator( '.jcore-source-filter' ).evaluateAll( ( entries ) => entries.map( ( element ) => element.getAttribute( 'data-filter-id' ) ) ) ).toEqual( [ 'author-2', 'author' ] );
			await expect( entry( 'author-2' ).getByLabel( 'Label', { exact: true } ) ).toHaveValue( 'Writer' );
			await expect( entry( 'author-2' ).getByLabel( 'Filter type', { exact: true } ) ).toHaveValue( 'dropdown' );
			// A filter added after the reload does not reuse an id that is in use.
			await add();
			await expect.poll( async () => ( await readFilters() ).map( ( filter: { id: string } ) => filter.id ) ).toEqual( [ 'author-2', 'author', 'author-3' ] );

			// A date filter shows years, months or a range; the filter types follow what it shows.
			await sidebar.getByLabel( 'Filter source', { exact: true } ).selectOption( 'date' );
			await sidebar.getByRole( 'button', { name: 'Add filter', exact: true } ).click();
			const date = entry( 'date' );
			const controlsOf = () => date.getByLabel( 'Filter type', { exact: true } ).locator( 'option' ).evaluateAll( ( options ) => options.map( ( option ) => ( option as HTMLOptionElement ).value ) );
			await expect( date.getByLabel( 'Show', { exact: true } ) ).toHaveValue( 'year' );
			expect( await controlsOf() ).not.toContain( 'range' );
			await date.getByLabel( 'Show', { exact: true } ).selectOption( 'month' );
			await date.getByLabel( 'Filter type', { exact: true } ).selectOption( 'radio' );
			await expect.poll( async () => ( await readFilters() )[ 3 ] ).toEqual( { id: 'date', source: 'date', control: 'radio', granularity: 'month' } );
			await date.getByLabel( 'Show', { exact: true } ).selectOption( 'range' );
			await expect.poll( async () => ( await readFilters() )[ 3 ] ).toEqual( { id: 'date', source: 'date', control: 'range' } );
			expect( await controlsOf() ).toEqual( [ 'range' ] );

			// A meta filter takes its key as text; the help names the allow-list filter.
			await sidebar.getByLabel( 'Filter source', { exact: true } ).selectOption( 'meta' );
			await sidebar.getByRole( 'button', { name: 'Add filter', exact: true } ).click();
			const meta = entry( 'meta' );
			await meta.getByLabel( 'Meta key', { exact: true } ).fill( 'fixture_city' );
			await expect( meta ).toContainText( 'jcore_dynamic_archive_filterable_meta_keys' );
			await expect.poll( async () => ( await readFilters() )[ 4 ] ).toEqual( { id: 'meta', source: 'meta', control: 'checkbox', key: 'fixture_city' } );

			// The saved page shows the two filters in their order with their ids in the URL names.
			await page.goto( '/editor-filters/' );
			const filters = page.locator( '.wp-block-jcore-dynamic-archive__filters' );
			await expect( filters.locator( 'select option[data-taxonomy="author-2"]' ).first() ).toBeAttached();
			await expect( filters.locator( 'input[type="checkbox"][data-taxonomy="author"]' ).first() ).toBeAttached();
			const order = await filters.locator( '[data-taxonomy]' ).evaluateAll( ( elements ) => [ ...new Set( elements.map( ( element ) => element.getAttribute( 'data-taxonomy' ) ) ) ] );
			expect( order ).toEqual( [ 'author-2', 'author' ] );
		} );

		/*
		 * Not a defect: the options of a meta filter are cached for a day, and a change to a value
		 * of an allowed key invalidates them at once, while a write to a key no filter may use
		 * leaves the cache alone. /meta-cache/ (page 921, projects) is used by this test only; the
		 * fixture plugin's project-meta route writes the meta, and the test puts the value back.
		 * Here so its login runs after the other editor tests.
		 */
		test( 'a change to an allowed meta value invalidates the meta filter options, other meta does not', async ( { page } ) => {
			await logIn( page );
			const nonce = await ( await page.request.get( '/wp-admin/admin-ajax.php?action=rest-nonce' ) ).text();
			const write = async ( key: string, value: string ): Promise< number > => {
				const response = await page.request.post( '/?rest_route=/jcore-da-fixture/v1/project-meta', {
					headers: { 'X-WP-Nonce': nonce },
					data: { post: 214, key, value },
				} );
				expect( response.status() ).toBe( 200 );
				return ( await response.json() ).version;
			};
			const version = async (): Promise< number > => ( await ( await page.request.get( '/?rest_route=/jcore-da-fixture/v1/filter-cache-version' ) ).json() ).version;
			const places = async () => {
				await page.goto( '/meta-cache/' );
				return ( await page.locator( '.taxonomy-type-place .wp-block-jcore-dynamic-archive-filters__radio' ).allTextContents() ).map( ( text ) => text.trim() );
			};

			try {
				expect( await places() ).toEqual( [ 'Show all', 'Eastvale', 'Northport', 'Southby' ] );
				/*
				 * The version belongs to the whole site: a post or a user that another test saves
				 * at the same moment moves it too. So these checks run until they see a stretch
				 * in which nothing else wrote. A write here that moves the version does so every
				 * time, and still fails.
				 */
				let start = 0;
				await expect( async () => {
					start = await version();
					// A page view reads the cache and changes nothing.
					await places();
					expect( await version() ).toBe( start );

					// A key no filter may use: the cache stays.
					expect( await write( 'fixture_note', 'Note' ) ).toBe( start );
					expect( await write( 'fixture_note', '' ) ).toBe( start );
				} ).toPass( { timeout: 30_000 } );

				// An allowed key: the new value is offered on the next view.
				expect( await write( 'fixture_city', 'Westport' ) ).toBeGreaterThan( start );
				expect( await places() ).toEqual( [ 'Show all', 'Eastvale', 'Northport', 'Southby', 'Westport' ] );
			} finally {
				// Bridge railings (214) is in Eastvale in the seed.
				await write( 'fixture_city', 'Eastvale' );
			}
			expect( await places() ).toEqual( [ 'Show all', 'Eastvale', 'Northport', 'Southby' ] );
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
