import { test, expect, type APIResponse } from '@playwright/test';
import { requestState } from '../../src/dynamic-archive/view/url-state';
import {
	extractBlocks,
	fetchRendered,
	normalize,
	tidyHtml,
} from './support/expect';
import {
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
