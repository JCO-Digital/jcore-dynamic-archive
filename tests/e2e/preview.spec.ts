import { test, expect, type APIResponse, type Route } from '@playwright/test';
import { logIn, openEditor } from './support/editor';
import { requestState } from '../../src/dynamic-archive/view/url-state';
import {
	extractBlocks,
	fetchRendered,
	normalize,
	tidyHtml,
} from './support/expect';
import {
	NO_TIMBER,
	logInSession,
	pageBlockAttributes,
	preview,
	type Session,
} from './support/preview';

/*
 * The editor preview route, `POST jcore-dynamic-archive/v1/preview`, without a browser: who may
 * call it, what it accepts, that it never lists what a visitor could not see, and that it renders
 * exactly what the front end renders for the same block and query string.
 *
 * Users: ada (author, id 2), sam (subscriber, id 6) and eve (editor, id 7). Nothing else logs in
 * as them, so these logins never overlap with the admin logins of the editor tests.
 */

test.describe.configure( { mode: 'default' } );

let ada: Session;
let sam: Session;
let eve: Session;

test.beforeAll( async ( { playwright }, testInfo ) => {
	const baseURL = String( testInfo.project.use.baseURL );
	ada = await logInSession( playwright, baseURL, 'ada' );
	sam = await logInSession( playwright, baseURL, 'sam' );
	eve = await logInSession( playwright, baseURL, 'eve' );
} );

test.afterAll( async () => {
	await Promise.all(
		[ ada, sam, eve ]
			.filter( Boolean )
			.map( ( session ) => session.request.dispose() )
	);
} );

const archive = (
	attributes: Record< string, unknown > = {},
	context: Record< string, unknown > = {}
) => ( {
	block: 'jcore/dynamic-archive',
	attributes: {
		instanceId: 'prev',
		postType: 'event',
		perPage: 20,
		...attributes,
	},
	context,
} );

async function expectInvalid(
	response: APIResponse,
	param: string
): Promise< string > {
	expect( response.status() ).toBe( 400 );
	const body = await response.json();
	expect( body.code ).toBe( 'rest_invalid_param' );
	expect( Object.keys( body.data.params ) ).toEqual( [ param ] );
	return JSON.stringify( body );
}

test.describe( 'preview route permissions', () => {
	test( 'refuses a visitor who is not logged in (401)', async ( {
		request,
	} ) => {
		const response = await preview( request, archive() );
		expect( response.status() ).toBe( 401 );
		expect( ( await response.json() ).code ).toBe( 'rest_forbidden' );
	} );

	test( 'refuses a user who cannot edit posts (403)', async () => {
		const response = await preview( sam.request, archive(), sam.nonce );
		expect( response.status() ).toBe( 403 );
		expect( ( await response.json() ).code ).toBe( 'rest_forbidden' );
	} );

	test( 'tells a user who may not preview nothing about registered post types and taxonomies', async ( {
		request,
	} ) => {
		// fixture_note is a registered post type that is not public, nav_menu a taxonomy that is
		// not publicly queryable: the answer must be the same as for names that do not exist.
		const bodies = [
			archive( { postType: 'fixture_note' } ),
			archive( { postType: 'no_such_type' } ),
			archive( { inherit: true }, { inherited: { post_type: 'fixture_note' } } ),
			archive(
				{ inherit: true },
				{
					inherited: {
						tax_query: [ { taxonomy: 'nav_menu', terms: [ 1 ] } ],
					},
				}
			),
		];
		for ( const body of bodies ) {
			const anonymous = await preview( request, body );
			expect( anonymous.status() ).toBe( 401 );
			expect( ( await anonymous.json() ).code ).toBe( 'rest_forbidden' );
			const subscriber = await preview( sam.request, body, sam.nonce );
			expect( subscriber.status() ).toBe( 403 );
			expect( ( await subscriber.json() ).code ).toBe( 'rest_forbidden' );
		}
	} );

	test( 'refuses a post the user cannot edit, and renders for one they can', async () => {
		// Post 101 belongs to ben; 103 to ada. Authors cannot edit other authors' posts.
		const denied = await preview(
			ada.request,
			archive( {}, { post_id: 101, singular: true } ),
			ada.nonce
		);
		expect( denied.status() ).toBe( 403 );
		const own = await preview(
			ada.request,
			archive( {}, { post_id: 103, singular: true } ),
			ada.nonce
		);
		expect( own.status() ).toBe( 200 );
		expect( ( await own.json() ).html ).toContain( 'Spring fair' );
	} );

	test( 'sends a response no shared cache may store', async () => {
		const response = await preview( ada.request, archive(), ada.nonce );
		expect( response.status() ).toBe( 200 );
		const cacheControl = response.headers()[ 'cache-control' ] ?? '';
		expect( cacheControl ).toContain( 'no-store' );
		expect( cacheControl ).toContain( 'private' );
	} );
} );

test.describe( 'preview route input', () => {
	test( 'renders only the plugin’s own blocks', async () => {
		await expectInvalid(
			await preview(
				ada.request,
				{ block: 'core/paragraph', attributes: {} },
				ada.nonce
			),
			'block'
		);
		await expectInvalid(
			await preview(
				ada.request,
				{ block: 'jcore/unknown', attributes: {} },
				ada.nonce
			),
			'block'
		);
		const missing = await preview(
			ada.request,
			{ attributes: {} },
			ada.nonce
		);
		expect( missing.status() ).toBe( 400 );
		expect( ( await missing.json() ).code ).toBe(
			'rest_missing_callback_param'
		);
	} );

	test( 'checks attributes against the block type’s attribute schema', async () => {
		const unknown = await expectInvalid(
			await preview(
				ada.request,
				archive( { notAnAttribute: true } ),
				ada.nonce
			),
			'attributes'
		);
		expect( unknown ).toContain( 'notAnAttribute' );
		await expectInvalid(
			await preview(
				ada.request,
				archive( { perPage: 'many' } ),
				ada.nonce
			),
			'attributes'
		);
		await expectInvalid(
			await preview(
				ada.request,
				archive( { filters: { id: 'author' } } ),
				ada.nonce
			),
			'attributes'
		);
		await expectInvalid(
			await preview(
				ada.request,
				archive( { sticky: 'sometimes' } ),
				ada.nonce
			),
			'attributes'
		);
	} );

	test( 'accepts only the documented state and page context keys', async () => {
		await expectInvalid(
			await preview(
				ada.request,
				{ ...archive(), state: { posts_per_page: 100 } },
				ada.nonce
			),
			'state'
		);
		await expectInvalid(
			await preview(
				ada.request,
				{
					...archive(),
					state: { taxonomy: { category: [ { x: 1 } ] } },
				},
				ada.nonce
			),
			'state'
		);
		await expectInvalid(
			await preview(
				ada.request,
				archive( {}, { post_status: 'draft' } ),
				ada.nonce
			),
			'context'
		);
		await expectInvalid(
			await preview(
				ada.request,
				archive( {}, { url: 'javascript:alert(1)' } ),
				ada.nonce
			),
			'context'
		);
	} );

	for ( const [ key, value ] of Object.entries( {
		post_status: 'draft',
		post__in: [ 310 ],
		meta_query: [ { key: 'event_city', value: 'Hidden' } ],
		fields: 'ids',
		suppress_filters: true,
	} ) ) {
		test( `refuses the inherited query arg ${ key }`, async () => {
			const body = await expectInvalid(
				await preview(
					ada.request,
					archive(
						{ inherit: true },
						{ inherited: { post_type: 'event', [ key ]: value } }
					),
					ada.nonce
				),
				'context'
			);
			expect( body ).toContain( key );
		} );
	}

	test( 'refuses a malformed inherited tax_query and a taxonomy that is not public', async () => {
		await expectInvalid(
			await preview(
				ada.request,
				archive(
					{ inherit: true },
					{
						inherited: {
							tax_query: [
								{
									taxonomy: 'category',
									terms: [ 10 ],
									operator: 'NOT IN',
								},
							],
						},
					}
				),
				ada.nonce
			),
			'context'
		);
		await expectInvalid(
			await preview(
				ada.request,
				archive(
					{ inherit: true },
					{
						inherited: {
							tax_query: [
								{
									taxonomy: 'nav_menu',
									field: 'id',
									terms: [ 1 ],
								},
							],
						},
					}
				),
				ada.nonce
			),
			'context'
		);
	} );
} );

test.describe( 'preview route content', () => {
	test( 'lists no drafts and no private posts, not even the user’s own', async () => {
		// Event 310 is a draft, 311 a private event of ada's: a logged-in WP_Query would show her 311.
		const archiveResponse = await preview(
			ada.request,
			archive(),
			ada.nonce
		);
		const latestResponse = await preview(
			ada.request,
			{
				block: 'jcore/latest-posts',
				attributes: { postTypes: [ 'event' ], postsPerPage: 20 },
			},
			ada.nonce
		);
		for ( const response of [ archiveResponse, latestResponse ] ) {
			expect( response.status() ).toBe( 200 );
			const { html } = await response.json();
			expect( html ).toContain( 'Spring fair' );
			expect( html ).not.toContain( 'Draft gala' );
			expect( html ).not.toContain( 'Private briefing' );
		}
	} );

	test( 'refuses a post type that is not public, as attribute or inherited', async () => {
		const attempts = [
			archive( { postType: 'fixture_note' } ),
			archive(
				{ inherit: true },
				{ inherited: { post_type: 'fixture_note' } }
			),
			archive(
				{ inherit: true },
				{ inherited: { post_type: [ 'event', 'fixture_note' ] } }
			),
			{
				block: 'jcore/latest-posts',
				attributes: { postTypes: [ 'post', 'fixture_note' ] },
			},
		];
		for ( const body of attempts ) {
			const response = await preview( ada.request, body, ada.nonce );
			expect( response.status(), JSON.stringify( body ) ).toBe( 400 );
			expect( await response.text() ).not.toContain( 'Secret note' );
		}
	} );
} );

/*
 * The preview of a fixture page's block, with the state read from a query string by the same
 * function the editor uses, equals the block the front end renders for that page and query
 * string, normalized as the expect snapshots are.
 *
 * One more normalization: on the front end the block is part of the post content, and the
 * `the_content` filters (wptexturize) turn "..." in its text into "&#8230;". The preview renders
 * the block alone, as the editor shows it.
 */
const untexturized = ( html: string ): string =>
	html.replaceAll( '&#8230;', '...' );
test.describe( 'preview equals the front end', () => {
	const cases: Array< { slug: string; postId: number; query: string } > = [
		{ slug: 'all-controls', postId: 901, query: '' },
		{
			slug: 'all-controls',
			postId: 901,
			query: '?dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-taxonomy[category][1]=11&dynamic-archive-all-taxonomy[material][0]=41&dynamic-archive-all-sort=title-ASC&dynamic-archive-all-archive-paged=2',
		},
		{
			slug: 'all-controls',
			postId: 901,
			query: '?dynamic-archive-all-search=lighthouse',
		},
		{
			slug: 'author-filter',
			postId: 915,
			query: '?dynamic-archive-auth-filter[author][0]=2&dynamic-archive-authf-filter[writer][0]=3&dynamic-archive-authf-taxonomy[post_tag][0]=21',
		},
		{ slug: 'date-filter', postId: 917, query: '' },
		{
			slug: 'meta-filter',
			postId: 918,
			query: '?dynamic-archive-city-filter[place][0]=Port%20%26%20Bay',
		},
	];

	for ( const { slug, postId, query } of cases ) {
		test( `${ slug }${
			query ? ' with ' + query.slice( 0, 60 ) : ''
		}`, async ( { request }, testInfo ) => {
			const baseURL = String( testInfo.project.use.baseURL );
			const path = `/${ slug }/${ query }`;
			const page = await fetchRendered( request, path );
			expect( page.status ).toBe( 200 );
			const rendered = extractBlocks( page.html ).filter(
				( block ) => block.name === 'jcore/dynamic-archive'
			);
			const blocks = pageBlockAttributes( slug, 'jcore/dynamic-archive' );
			expect( rendered.length ).toBe( blocks.length );
			expect( blocks.length ).toBeGreaterThan( 0 );

			for ( const [ index, attributes ] of blocks.entries() ) {
				const response = await preview(
					eve.request,
					{
						block: 'jcore/dynamic-archive',
						attributes,
						state: requestState(
							query,
							`dynamic-archive-${ attributes.instanceId }`
						),
						context: {
							post_id: postId,
							singular: true,
							url: baseURL + path,
						},
					},
					eve.nonce
				);
				expect( response.status(), await response.text() ).toBe( 200 );
				const { html } = await response.json();
				expect( tidyHtml( normalize( html, baseURL ) ) ).toBe(
					tidyHtml(
						normalize(
							untexturized( rendered[ index ].html ),
							baseURL
						)
					)
				);
			}
		} );
	}
} );

/*
 * A Dynamic Archive block whose per-page setting is zero or less divided by zero when counting
 * its pages. Such a setting counts as not set: the site's reading setting (5 in the fixtures)
 * applies.
 */
test.describe( 'per-page setting', () => {
	for ( const perPage of [ 0, -3 ] ) {
		test( `${ perPage } lists the site's number of posts per page`, async () => {
			const response = await preview(
				eve.request,
				archive( {
					postType: 'post',
					perPage,
					showPagination: true,
					infiniteScroll: false,
					sticky: 'exclude',
				} ),
				eve.nonce
			);
			expect( response.status(), await response.text() ).toBe( 200 );
			const { html } = await response.json();
			expect( html.match( /class="fixture-tease[ "]/g ) ).toHaveLength(
				5
			);
			expect( html ).toContain(
				'wp-block-jcore-dynamic-archive__pagination'
			);
		} );
	}
} );

/*
 * Without Timber the blocks cannot render. The fixture theme leaves Timber out for a request that
 * sends NO_TIMBER.
 */
test.describe( 'without Timber', () => {
	test( 'the page renders without the blocks', async ( { request } ) => {
		for ( const path of [
			'/all-controls/',
			'/latest-posts/',
			'/post-picker/',
		] ) {
			const response = await request.get( path, { headers: NO_TIMBER } );
			expect( response.status(), path ).toBe( 200 );
			const html = await response.text();
			expect( html, path ).toContain( 'fixture-entry__content' );
			expect( html, path ).not.toMatch(
				/class="[^"]*wp-block-jcore-(dynamic-archive|latest-posts|post-picker)\b/
			);
		}
	} );

	test( 'the preview says why the block is missing', async () => {
		for ( const block of [
			'jcore/dynamic-archive',
			'jcore/latest-posts',
			'jcore/post-picker',
		] ) {
			const response = await preview(
				eve.request,
				{ block, attributes: {} },
				eve.nonce,
				NO_TIMBER
			);
			expect( response.status(), block ).toBe( 503 );
			const body = await response.json();
			expect( body.code ).toBe(
				'jcore_dynamic_archive_engine_unavailable'
			);
			expect( body.message ).toContain( 'Timber' );
		}
	} );
} );

/*
 * The live preview in the editor: the archive's filters and pagination work in the preview, the
 * last markup stays while the next one loads, and none of it touches the block or the post.
 * Logs in as eve in the browser; nothing else logs in as her at the same time.
 */
test.describe( 'live preview in the editor', () => {
	test( 'filters and pagination work in the preview and leave the post clean', async ( {
		page,
	} ) => {
		const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
		const preview = canvas.locator( '.jcore-block-preview' );
		const posts = preview.locator(
			'.wp-block-jcore-dynamic-archive-posts__inner'
		);
		const titles = () => posts.locator( 'h2, h3' ).allInnerTexts();
		const isPreview = ( url: string ) =>
			decodeURIComponent( url ).includes(
				'jcore-dynamic-archive/v1/preview'
			);
		const stored = () =>
			page.evaluate(
				() =>
					( window as unknown as { wp: any } ).wp.data
						.select( 'core/block-editor' )
						.getBlocks()
						.find(
							( block: { name: string } ) =>
								block.name === 'jcore/dynamic-archive'
						).attributes
			);
		const isDirty = () =>
			page.evaluate( () =>
				( window as unknown as { wp: any } ).wp.data
					.select( 'core/editor' )
					.isEditedPostDirty()
			);

		await logIn( page, 'eve', 'fixture-password' );
		await openEditor( page, 922, 'jcore/dynamic-archive', 1 );
		await page.evaluate( () =>
			( window as unknown as { wp: any } ).wp.data
				.dispatch( 'core/preferences' )
				.set( 'core/edit-post', 'welcomeGuide', false )
		);
		await expect(
			page.locator( '.components-modal__screen-overlay' )
		).toHaveCount( 0 );
		await expect( posts ).toBeVisible();
		const before = await titles();
		expect( before ).toHaveLength( 3 );
		const attributes = await stored();
		const editorUrl = page.url();

		// Hold back the preview that filters by a tag.
		const held: Route[] = [];
		await page.route( isPreview, async ( route ) => {
			const body = route.request().postDataJSON() ?? {};
			if ( body.state?.taxonomy?.post_tag?.length ) {
				held.push( route );
				return;
			}
			await route.continue();
		} );

		const alpha = preview.locator( '#taxonomy-live-post_tag-20' );
		await preview
			.locator( 'label[for="taxonomy-live-post_tag-20"]' )
			.click();
		await expect.poll( () => held.length ).toBe( 1 );
		// The old markup stays while the next one loads.
		await expect( preview ).toHaveClass( /is-busy/ );
		expect( await titles() ).toEqual( before );
		await held[ 0 ].continue();
		await expect( preview ).not.toHaveClass( /is-busy/ );
		await expect( alpha ).toBeChecked();
		const filtered = await titles();
		expect( filtered ).not.toEqual( before );
		await expect(
			posts.locator( 'li[data-taxonomy="post_tag"]', {
				hasText: /^alpha$/,
			} )
		).toHaveCount( filtered.length );
		await page.unroute( isPreview );

		// A page link loads the next page in the preview, not in the editor.
		await preview
			.locator( '.wp-block-jcore-dynamic-archive__pagination__link', {
				hasText: /^\s*2\s*$/,
			} )
			.click();
		await expect.poll( titles ).not.toEqual( filtered );
		await expect( alpha ).toBeChecked();
		expect( page.url() ).toBe( editorUrl );

		// Nothing of it reached the block or the post.
		expect( await stored() ).toEqual( attributes );
		expect( await isDirty() ).toBe( false );

		// Saving stores the block as it was.
		await page.evaluate( () =>
			( window as unknown as { wp: any } ).wp.data
				.dispatch( 'core/editor' )
				.savePost()
		);
		await expect
			.poll( () =>
				page.evaluate( () => {
					const editor = (
						window as unknown as { wp: any }
					 ).wp.data.select( 'core/editor' );
					return (
						! editor.isSavingPost() &&
						editor.didPostSaveRequestSucceed()
					);
				} )
			)
			.toBe( true );
		const saved = await page.evaluate( () =>
			( window as unknown as { wp: any } ).wp
				.apiFetch( { path: '/wp/v2/pages/922?context=edit' } )
				.then(
					( post: { content: { raw: string } } ) => post.content.raw
				)
		);
		const [ block ] = [
			...saved.matchAll(
				/<!-- wp:jcore\/dynamic-archive (\{.*\}) \/-->/g
			),
		].map( ( match ) => JSON.parse( match[ 1 ] ) );
		expect( block ).toEqual(
			pageBlockAttributes(
				'editor-preview',
				'jcore/dynamic-archive'
			)[ 0 ]
		);
	} );
} );
