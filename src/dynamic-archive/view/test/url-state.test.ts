/**
 * The URLs the archive builds. The URL format is public (docs/design.md
 * section 3): these expectations were recorded from the 1.1 code, and
 * tests/expect/navigation.spec.ts/*-urls.txt hold the same URLs as the
 * browser produced them.
 */
// The helpers first: they mock the Interactivity API the modules import.
import {
	emptyFilters,
	filterUrl,
	fixtureTerms as terms,
	sortUrl,
} from './helpers';
import { buildParamName } from '../url-state';

const all = 'dynamic-archive-all';

describe( 'buildParamName', () => {
	it( 'appends the name to the prefix', () => {
		expect( buildParamName( all, 'taxonomy' ) ).toMatchInlineSnapshot(
			`"dynamic-archive-all-taxonomy"`
		);
	} );

	it( 'returns the prefix alone for an empty name', () => {
		expect( buildParamName( all, '' ) ).toMatchInlineSnapshot(
			`"dynamic-archive-all"`
		);
	} );
} );

describe( 'filter URLs', () => {
	it( 'writes indexed brackets and an empty sort (all-controls: radio parent)', () => {
		expect(
			filterUrl( {
				href: '/all-controls/',
				prefix: all,
				filters: emptyFilters( all ),
				terms,
				type: 'radio',
				taxonomy: 'category',
				value: '10',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "Array": [],
      "category": [
        "10",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'adds a child term to its parent (all-controls: child checkbox)', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-taxonomy[category][0]=10&${ all }-sort=`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: { category: [ '10' ] },
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'checkbox',
				taxonomy: 'category',
				value: '11',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "category": [
        "10",
        "11",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-taxonomy[category][1]=11&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'adds a second taxonomy after the first (all-controls: checkbox tag)', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-taxonomy[category][0]=10&${ all }-taxonomy[category][1]=11&${ all }-sort=`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: { category: [ '10', '11' ] },
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '21',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "category": [
        "10",
        "11",
      ],
      "post_tag": [
        "21",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-taxonomy[category][1]=11&dynamic-archive-all-taxonomy[post_tag][0]=21&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'clears a radio group with "Show all" (all-controls: radio Show all)', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-taxonomy[category][0]=10&${ all }-taxonomy[category][1]=11&${ all }-taxonomy[post_tag][0]=21&${ all }-sort=`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: {
						category: [ '10', '11' ],
						post_tag: [ '21' ],
					},
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'radio',
				taxonomy: 'category',
				value: '',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "category": [],
      "post_tag": [
        "21",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[post_tag][0]=21&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'drops the cleared group from the URL even when the query string still has it', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-taxonomy[category][0]=10&${ all }-sort=`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: { category: [ '10' ] },
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'checkbox',
				taxonomy: 'category',
				value: '10',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "category": [],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-sort=",
}
` );
	} );

	it( 'sets a dropdown value (all-controls: dropdown topic)', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-taxonomy[post_tag][0]=21&${ all }-sort=`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: { post_tag: [ '21' ] },
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'dropdown',
				taxonomy: 'topic',
				value: '33',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "post_tag": [
        "21",
      ],
      "topic": [
        "33",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[post_tag][0]=21&dynamic-archive-all-taxonomy[topic][0]=33&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'toggles a multiselect pill (all-controls: multiselect material)', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-taxonomy[post_tag][0]=21&${ all }-taxonomy[topic][0]=33&${ all }-sort=`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: {
						post_tag: [ '21' ],
						topic: [ '33' ],
					},
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'multiselect-pill',
				taxonomy: 'material',
				value: '41',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "material": [
        "41",
      ],
      "post_tag": [
        "21",
      ],
      "topic": [
        "33",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[post_tag][0]=21&dynamic-archive-all-taxonomy[topic][0]=33&dynamic-archive-all-taxonomy[material][0]=41&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'keeps the current sort in filter URLs', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-sort=title-ASC`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: [],
					[ `${ all }-sort` ]: 'title-ASC',
				},
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '20',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "title-ASC",
    "dynamic-archive-all-taxonomy": {
      "Array": [],
      "post_tag": [
        "20",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-sort=title-ASC&dynamic-archive-all-taxonomy[post_tag][0]=20",
}
` );
	} );

	it( 'writes slugs in slug mode, and adds a child slug to its parent', () => {
		const slug = 'dynamic-archive-slug';
		expect(
			filterUrl( {
				href: `/slug-mode/?${ slug }-taxonomy[category][0]=news&${ slug }-sort=`,
				prefix: slug,
				filters: {
					[ `${ slug }-taxonomy` ]: { category: [ 'news' ] },
					[ `${ slug }-sort` ]: '',
				},
				terms,
				type: 'radio',
				taxonomy: 'category',
				value: 'news-world',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-slug-sort": "",
    "dynamic-archive-slug-taxonomy": {
      "category": [
        "news",
        "news-world",
      ],
    },
  },
  "url": "/slug-mode/?dynamic-archive-slug-taxonomy[category][0]=news&dynamic-archive-slug-taxonomy[category][1]=news-world&dynamic-archive-slug-sort=",
}
` );
	} );

	it( 'keeps archive-paged with load more when a filter changes', () => {
		const more = 'dynamic-archive-more';
		expect(
			filterUrl( {
				href: `/load-more/?${ more }-archive-paged=2`,
				prefix: more,
				filters: emptyFilters( more ),
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '22',
				isInfiniteScroll: true,
				currentPage: 2,
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-more-sort": "",
    "dynamic-archive-more-taxonomy": {
      "Array": [],
      "post_tag": [
        "22",
      ],
    },
  },
  "url": "/load-more/?dynamic-archive-more-archive-paged=2&dynamic-archive-more-taxonomy[post_tag][0]=22&dynamic-archive-more-sort=",
}
` );
	} );

	it( 'adds archive-paged with load more even when the URL has none', () => {
		const more = 'dynamic-archive-more';
		expect(
			filterUrl( {
				href: '/load-more/',
				prefix: more,
				filters: emptyFilters( more ),
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '22',
				isInfiniteScroll: true,
				currentPage: '3',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-more-sort": "",
    "dynamic-archive-more-taxonomy": {
      "Array": [],
      "post_tag": [
        "22",
      ],
    },
  },
  "url": "/load-more/?dynamic-archive-more-taxonomy[post_tag][0]=22&dynamic-archive-more-sort=&dynamic-archive-more-archive-paged=3",
}
` );
	} );

	it( 'drops archive-paged with load more on page 1', () => {
		const more = 'dynamic-archive-more';
		expect(
			filterUrl( {
				href: `/load-more/?${ more }-archive-paged=1`,
				prefix: more,
				filters: emptyFilters( more ),
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '22',
				isInfiniteScroll: true,
				currentPage: 1,
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-more-sort": "",
    "dynamic-archive-more-taxonomy": {
      "Array": [],
      "post_tag": [
        "22",
      ],
    },
  },
  "url": "/load-more/?dynamic-archive-more-taxonomy[post_tag][0]=22&dynamic-archive-more-sort=",
}
` );
	} );

	it( 'drops archive-paged with numbered pagination', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-archive-paged=3`,
				prefix: all,
				filters: emptyFilters( all ),
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '20',
				currentPage: 3,
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "Array": [],
      "post_tag": [
        "20",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[post_tag][0]=20&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'leaves the other archive on the page alone', () => {
		const first = 'dynamic-archive-first';
		const second = 'dynamic-archive-second';
		expect(
			filterUrl( {
				href: `/two-archives/?${ first }-taxonomy[category][0]=10&${ first }-sort=&${ first }-archive-paged=2`,
				prefix: second,
				filters: emptyFilters( second ),
				terms,
				type: 'radio',
				taxonomy: 'topic',
				value: '30',
				isInfiniteScroll: true,
				currentPage: 1,
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-second-sort": "",
    "dynamic-archive-second-taxonomy": {
      "Array": [],
      "topic": [
        "30",
      ],
    },
  },
  "url": "/two-archives/?dynamic-archive-first-taxonomy[category][0]=10&dynamic-archive-first-sort=&dynamic-archive-first-archive-paged=2&dynamic-archive-second-taxonomy[topic][0]=30&dynamic-archive-second-sort=",
}
` );
	} );

	it( 'keeps unrelated query arguments and re-indexes empty brackets', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?foo=bar&${ all }-taxonomy[category][]=10&list[]=a&list[]=b`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: { category: [ '10' ] },
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '21',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "category": [
        "10",
      ],
      "post_tag": [
        "21",
      ],
    },
  },
  "url": "/all-controls/?foo=bar&dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-taxonomy[post_tag][0]=21&list[0]=a&list[1]=b&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'decodes encoded brackets and writes them unencoded', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-taxonomy%5Bcategory%5D%5B0%5D=10&q=a%20b`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: { category: [ '10' ] },
					[ `${ all }-sort` ]: '',
				},
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '21',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "category": [
        "10",
      ],
      "post_tag": [
        "21",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-taxonomy[post_tag][0]=21&q=a%20b&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'keeps the hash', () => {
		expect(
			filterUrl( {
				href: '/all-controls/#archive',
				prefix: all,
				filters: emptyFilters( all ),
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '21',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "Array": [],
      "post_tag": [
        "21",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[post_tag][0]=21&dynamic-archive-all-sort=#archive",
}
` );
	} );

	it( 'creates the taxonomy group when the context has none', () => {
		expect(
			filterUrl( {
				href: '/all-controls/',
				prefix: all,
				filters: {},
				terms,
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '21',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-taxonomy": {
      "post_tag": [
        "21",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[post_tag][0]=21",
}
` );
	} );

	it( 'ignores an unknown filter type but still sets up its group', () => {
		expect(
			filterUrl( {
				href: '/all-controls/',
				prefix: all,
				filters: emptyFilters( all ),
				terms,
				type: 'pills',
				taxonomy: 'post_tag',
				value: '21',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "Array": [],
      "post_tag": [],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-sort=",
}
` );
	} );
} );

describe( 'search URLs', () => {
	it( 'adds the search after the sort (all-controls: search)', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-sort=tax:category-DESC`,
				prefix: all,
				filters: {
					[ `${ all }-taxonomy` ]: [],
					[ `${ all }-sort` ]: 'tax:category-DESC',
				},
				type: 'text',
				value: 'lighthouse',
				paramName: 'search',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-search": "lighthouse",
    "dynamic-archive-all-sort": "tax:category-DESC",
    "dynamic-archive-all-taxonomy": [],
  },
  "url": "/all-controls/?dynamic-archive-all-sort=tax:category-DESC&dynamic-archive-all-search=lighthouse",
}
` );
	} );

	it( 'removes the search when the field is emptied', () => {
		expect(
			filterUrl( {
				href: `/all-controls/?${ all }-sort=&${ all }-search=lighthouse`,
				prefix: all,
				filters: emptyFilters( all ),
				type: 'text',
				value: '',
				paramName: 'search',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-search": [],
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": [],
  },
  "url": "/all-controls/?dynamic-archive-all-sort=",
}
` );
	} );

	it( 'writes the search text unencoded', () => {
		expect(
			filterUrl( {
				href: '/all-controls/',
				prefix: all,
				filters: emptyFilters( all ),
				type: 'text',
				value: 'a b&c=d',
				paramName: 'search',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-search": "a b&c=d",
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": [],
  },
  "url": "/all-controls/?dynamic-archive-all-sort=&dynamic-archive-all-search=a%20b&c=d",
}
` );
	} );

	it( 'keeps archive-paged with load more', () => {
		const more = 'dynamic-archive-more';
		expect(
			filterUrl( {
				href: `/load-more/?${ more }-archive-paged=2`,
				prefix: more,
				filters: emptyFilters( more ),
				type: 'text',
				value: 'gamma',
				paramName: 'search',
				isInfiniteScroll: true,
				currentPage: 2,
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-more-search": "gamma",
    "dynamic-archive-more-sort": "",
    "dynamic-archive-more-taxonomy": [],
  },
  "url": "/load-more/?dynamic-archive-more-archive-paged=2&dynamic-archive-more-sort=&dynamic-archive-more-search=gamma",
}
` );
	} );
} );

describe( 'sort URLs', () => {
	it( 'sets the sort (all-controls: sort title ascending)', () => {
		expect(
			sortUrl(
				`/all-controls/?${ all }-taxonomy[post_tag][0]=21&${ all }-taxonomy[topic][0]=33&${ all }-taxonomy[material][0]=41&${ all }-sort=`,
				all,
				{
					[ `${ all }-taxonomy` ]: {
						post_tag: [ '21' ],
						topic: [ '33' ],
						material: [ '41' ],
					},
					[ `${ all }-sort` ]: '',
				},
				'title-ASC'
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "title-ASC",
    "dynamic-archive-all-taxonomy": {
      "material": [
        "41",
      ],
      "post_tag": [
        "21",
      ],
      "topic": [
        "33",
      ],
    },
  },
  "url": "/all-controls/?dynamic-archive-all-taxonomy[post_tag][0]=21&dynamic-archive-all-taxonomy[topic][0]=33&dynamic-archive-all-taxonomy[material][0]=41&dynamic-archive-all-sort=title-ASC",
}
` );
	} );

	it( 'writes an empty sort for "Order by"', () => {
		expect(
			sortUrl(
				`/all-controls/?${ all }-sort=title-ASC`,
				all,
				{
					[ `${ all }-taxonomy` ]: [],
					[ `${ all }-sort` ]: 'title-ASC',
				},
				''
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": [],
  },
  "url": "/all-controls/?dynamic-archive-all-sort=",
}
` );
	} );

	it( 'drops archive-paged, with load more too', () => {
		const more = 'dynamic-archive-more';
		expect(
			sortUrl(
				`/load-more/?${ more }-archive-paged=2`,
				more,
				emptyFilters( more ),
				'tax:category-DESC'
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-more-sort": "tax:category-DESC",
    "dynamic-archive-more-taxonomy": [],
  },
  "url": "/load-more/?dynamic-archive-more-sort=tax:category-DESC",
}
` );
	} );

	it( 'leaves the other archive on the page alone', () => {
		const first = 'dynamic-archive-first';
		const second = 'dynamic-archive-second';
		expect(
			sortUrl(
				`/two-archives/?${ first }-sort=title-ASC&${ first }-archive-paged=2`,
				second,
				emptyFilters( second ),
				'date-ASC'
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-second-sort": "date-ASC",
    "dynamic-archive-second-taxonomy": [],
  },
  "url": "/two-archives/?dynamic-archive-first-sort=title-ASC&dynamic-archive-first-archive-paged=2&dynamic-archive-second-sort=date-ASC",
}
` );
	} );
} );
