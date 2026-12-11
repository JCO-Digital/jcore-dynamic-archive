/**
 * The store's low-level actions for custom controls, applyFilter and
 * navigateWith, run against a stand-in for the Interactivity API and the
 * router.
 */
import type { ArchiveContext } from '../types';
import { plain } from './helpers';

const mockNavigate = jest.fn( () => Promise.resolve() );
const mockScope: { context: Partial< ArchiveContext > } = { context: {} };
const mockRouterState: { navigating?: boolean; initiator?: string | null } = {};
let mockStore: any;

// Virtual: both packages are ESM only, which Jest cannot resolve here.
jest.mock(
	'@wordpress/interactivity',
	() => ( {
		getContext: () => mockScope.context,
		getElement: () => ( { ref: null, attributes: {} } ),
		getServerContext: () => ( {} ),
		splitTask: () => Promise.resolve(),
		withScope: ( callback: unknown ) => callback,
		store: ( namespace: string, definition: unknown ) => {
			if ( namespace === 'jcore/dynamic-archive' ) {
				mockStore = definition;
			}
			return definition ?? { state: mockRouterState };
		},
	} ),
	{ virtual: true }
);
jest.mock(
	'@wordpress/interactivity-router',
	() => ( {
		actions: { navigate: mockNavigate, prefetch: jest.fn() },
	} ),
	{ virtual: true }
);

beforeAll( async () => {
	// Loaded here, after the stand-ins above exist: it defines the store.
	await import( '../../view' );
} );

/**
 * Runs a generator action the way the Interactivity API does: every yielded
 * promise is awaited and its value sent back.
 *
 * @param action The action's generator.
 */
const run = async ( action: Generator< unknown, void, unknown > ) => {
	let step = action.next();
	while ( ! step.done ) {
		step = action.next( await step.value );
	}
};

const prefix = 'dynamic-archive-ext';

/**
 * The context of an archive on /extensions/, nothing selected.
 *
 * @param extra Context entries to add or replace.
 * @return The context.
 */
const archive = ( extra: Partial< ArchiveContext > = {} ) => ( {
	currentPage: 1,
	isInfiniteScroll: false,
	filters: { [ `${ prefix }-taxonomy` ]: [], [ `${ prefix }-sort` ]: '' },
	currentSort: '',
	paramPrefix: prefix,
	blockId: 'ext',
	terms: {},
	...extra,
} );

/**
 * Runs one action on an archive context.
 *
 * @param name    The action.
 * @param href    The page the visitor is on.
 * @param context The archive's context.
 * @param args    The action's argument.
 * @return The URL it navigated to (or null) and the context after.
 */
const act = async (
	name: string,
	href: string,
	context: Partial< ArchiveContext >,
	args: unknown
) => {
	window.history.replaceState( null, '', href );
	mockScope.context = context;
	mockNavigate.mockReset();
	const loading: unknown[] = [];
	mockNavigate.mockImplementation( () => {
		loading.push( context.isLoading );
		return Promise.resolve();
	} );
	await run( mockStore.actions[ name ]( args ) );
	const calls = mockNavigate.mock.calls as unknown as unknown[][];
	return {
		url:
			( calls[ 0 ]?.[ 0 ] as string | undefined )?.replace(
				'http://localhost',
				''
			) ?? null,
		options: calls[ 0 ]?.[ 1 ],
		loadingWhileNavigating: loading[ 0 ],
		isLoading: context.isLoading,
		filters: plain( context.filters ),
	};
};

describe( 'actions.applyFilter', () => {
	it( 'toggles a value and navigates like a checkbox', async () => {
		expect(
			await act( 'applyFilter', '/extensions/', archive(), {
				name: 'post_tag',
				value: '21',
				mode: 'toggle',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-sort": "",
    "dynamic-archive-ext-taxonomy": {
      "Array": [],
      "post_tag": [
        "21",
      ],
    },
  },
  "isLoading": false,
  "loadingWhileNavigating": true,
  "options": {
    "initiator": "dynamic-archive-ext",
  },
  "url": "/extensions/?dynamic-archive-ext-taxonomy[post_tag][0]=21&dynamic-archive-ext-sort=",
}
` );
	} );

	it( 'takes the mode of a control type', async () => {
		expect(
			await act(
				'applyFilter',
				`/extensions/?${ prefix }-taxonomy[category][0]=10&${ prefix }-sort=`,
				archive( {
					filters: {
						[ `${ prefix }-taxonomy` ]: { category: [ '10' ] },
						[ `${ prefix }-sort` ]: '',
					},
				} ),
				{ name: 'category', value: '13', type: 'radio' }
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-sort": "",
    "dynamic-archive-ext-taxonomy": {
      "category": [
        "13",
      ],
    },
  },
  "isLoading": false,
  "loadingWhileNavigating": true,
  "options": {
    "initiator": "dynamic-archive-ext",
  },
  "url": "/extensions/?dynamic-archive-ext-taxonomy[category][0]=13&dynamic-archive-ext-sort=",
}
` );
	} );

	it( 'takes the mode of a control registered in PHP', async () => {
		mockStore.state.controlModes = { chips: 'single' };
		const result = await act(
			'applyFilter',
			'/extensions/',
			archive( {
				filters: {
					[ `${ prefix }-taxonomy` ]: { material: [ '41' ] },
					[ `${ prefix }-sort` ]: '',
				},
			} ),
			{ name: 'material', value: '42', type: 'chips' }
		);
		delete mockStore.state.controlModes;
		expect( result ).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-sort": "",
    "dynamic-archive-ext-taxonomy": {
      "material": [
        "42",
      ],
    },
  },
  "isLoading": false,
  "loadingWhileNavigating": true,
  "options": {
    "initiator": "dynamic-archive-ext",
  },
  "url": "/extensions/?dynamic-archive-ext-taxonomy[material][0]=42&dynamic-archive-ext-sort=",
}
` );
	} );

	it( 'writes to the parameter a filter source names in context.terms', async () => {
		const { url, filters } = await act(
			'applyFilter',
			'/extensions/',
			archive( {
				terms: { city: { name: 'city', param: 'filter' } },
			} ),
			{ name: 'city', value: 'Turku', mode: 'toggle' }
		);
		expect( { url, filters } ).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-filter": {
      "city": [
        "Turku",
      ],
    },
    "dynamic-archive-ext-sort": "",
    "dynamic-archive-ext-taxonomy": [],
  },
  "url": "/extensions/?dynamic-archive-ext-sort=&dynamic-archive-ext-filter[city][0]=Turku",
}
` );
	} );

	it( 'keeps the page with load more', async () => {
		expect(
			await act(
				'applyFilter',
				`/extensions/?${ prefix }-archive-paged=2`,
				archive( { isInfiniteScroll: true, currentPage: 2 } ),
				{ name: 'post_tag', value: '20', mode: 'single' }
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-sort": "",
    "dynamic-archive-ext-taxonomy": {
      "Array": [],
      "post_tag": [
        "20",
      ],
    },
  },
  "isLoading": false,
  "loadingWhileNavigating": true,
  "options": {
    "initiator": "dynamic-archive-ext",
  },
  "url": "/extensions/?dynamic-archive-ext-archive-paged=2&dynamic-archive-ext-taxonomy[post_tag][0]=20&dynamic-archive-ext-sort=",
}
` );
	} );

	it( 'does nothing without a filter name, or when bound to an event', async () => {
		expect( [
			await act( 'applyFilter', '/extensions/', archive(), {
				value: '1',
				mode: 'toggle',
			} ),
			await act(
				'applyFilter',
				'/extensions/',
				archive(),
				new Event( 'click' )
			),
		] ).toMatchInlineSnapshot( `
[
  {
    "filters": {
      "dynamic-archive-ext-sort": "",
      "dynamic-archive-ext-taxonomy": [],
    },
    "isLoading": undefined,
    "loadingWhileNavigating": undefined,
    "options": undefined,
    "url": null,
  },
  {
    "filters": {
      "dynamic-archive-ext-sort": "",
      "dynamic-archive-ext-taxonomy": [],
    },
    "isLoading": undefined,
    "loadingWhileNavigating": undefined,
    "options": undefined,
    "url": null,
  },
]
` );
	} );
} );

describe( 'actions.navigateWith', () => {
	it( 'sets the sort and keeps the page and everything else', async () => {
		expect(
			await act(
				'navigateWith',
				`/extensions/?foo=bar&${ prefix }-taxonomy[post_tag][0]=21&${ prefix }-sort=&${ prefix }-archive-paged=3`,
				archive( {
					filters: {
						[ `${ prefix }-taxonomy` ]: { post_tag: [ '21' ] },
						[ `${ prefix }-sort` ]: '',
					},
				} ),
				{ sort: 'fixture_rating-DESC' }
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-sort": "fixture_rating-DESC",
    "dynamic-archive-ext-taxonomy": {
      "post_tag": [
        "21",
      ],
    },
  },
  "isLoading": false,
  "loadingWhileNavigating": true,
  "options": {
    "initiator": "dynamic-archive-ext",
  },
  "url": "/extensions/?foo=bar&dynamic-archive-ext-taxonomy[post_tag][0]=21&dynamic-archive-ext-sort=fixture_rating-DESC&dynamic-archive-ext-archive-paged=3",
}
` );
	} );

	it( 'replaces a group and removes parameters given as undefined or []', async () => {
		expect(
			await act(
				'navigateWith',
				`/extensions/?${ prefix }-taxonomy[post_tag][0]=21&${ prefix }-sort=title-ASC&${ prefix }-search=x&${ prefix }-archive-paged=3`,
				archive( {
					filters: {
						[ `${ prefix }-taxonomy` ]: { post_tag: [ '21' ] },
						[ `${ prefix }-sort` ]: 'title-ASC',
					},
				} ),
				{
					taxonomy: { material: [ '42' ] },
					search: [],
					'archive-paged': undefined,
				}
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-archive-paged": undefined,
    "dynamic-archive-ext-search": [],
    "dynamic-archive-ext-sort": "title-ASC",
    "dynamic-archive-ext-taxonomy": {
      "material": [
        "42",
      ],
    },
  },
  "isLoading": false,
  "loadingWhileNavigating": true,
  "options": {
    "initiator": "dynamic-archive-ext",
  },
  "url": "/extensions/?dynamic-archive-ext-taxonomy[material][0]=42&dynamic-archive-ext-sort=title-ASC",
}
` );
	} );

	it( 'does nothing when bound to an event', async () => {
		expect(
			await act(
				'navigateWith',
				'/extensions/',
				archive(),
				new Event( 'click' )
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ext-sort": "",
    "dynamic-archive-ext-taxonomy": [],
  },
  "isLoading": undefined,
  "loadingWhileNavigating": undefined,
  "options": undefined,
  "url": null,
}
` );
	} );
} );

describe( 'state.isLoading', () => {
	/**
	 * Reads the derived state for an archive context and a router state.
	 *
	 * @param context The archive's context.
	 * @param router  What the router reports (nothing on WordPress 7.0 and 7.1).
	 * @return The derived state.
	 */
	const isLoading = (
		context: Partial< ArchiveContext >,
		router: typeof mockRouterState
	) => {
		mockScope.context = context;
		delete mockRouterState.navigating;
		delete mockRouterState.initiator;
		Object.assign( mockRouterState, router );
		return mockStore.state.isLoading;
	};

	it( 'follows context.isLoading (WordPress 7.0 and 7.1)', () => {
		expect( [
			isLoading( archive( { isLoading: true } ), {} ),
			isLoading( archive( { isLoading: false } ), {} ),
			isLoading( archive(), {} ),
		] ).toMatchInlineSnapshot( `
[
  true,
  false,
  false,
]
` );
	} );

	it( 'is true while the router navigates for this block (WordPress 7.2)', () => {
		expect( [
			isLoading( archive( { isLoading: false } ), {
				navigating: true,
				initiator: 'dynamic-archive-ext',
			} ),
			isLoading( archive(), {
				navigating: false,
				initiator: 'dynamic-archive-ext',
			} ),
		] ).toMatchInlineSnapshot( `
[
  true,
  false,
]
` );
	} );

	it( 'ignores navigations of other regions and back/forward navigations', () => {
		expect( [
			isLoading( archive(), {
				navigating: true,
				initiator: 'dynamic-archive-other',
			} ),
			isLoading( archive(), { navigating: true, initiator: null } ),
			isLoading( archive( { blockId: undefined } ), {
				navigating: true,
				initiator: 'dynamic-archive-undefined',
			} ),
		] ).toMatchInlineSnapshot( `
[
  false,
  false,
  false,
]
` );
	} );
} );
