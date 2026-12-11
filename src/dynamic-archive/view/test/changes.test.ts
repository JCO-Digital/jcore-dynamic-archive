/**
 * The changes the store and the editor preview share: the state and URL after
 * a filter, sort or search change, from a URL passed in.
 */
import { filterChange, searchChange, sortChange } from '../changes';
import type { ArchiveContext } from '../types';

const prefix = 'dynamic-archive-ev';

const context = ( overrides: Partial< ArchiveContext > = {} ) =>
	( {
		currentPage: 3,
		isInfiniteScroll: false,
		currentSort: '',
		filters: {
			[ `${ prefix }-taxonomy` ]: [],
			[ `${ prefix }-sort` ]: '',
		},
		terms: {
			author: { param: 'filter', terms: [] },
			category: { hierarchical: false, terms: [] },
		},
		...overrides,
	} ) as ArchiveContext;

const href = `https://example.test/events/?${ prefix }-archive-paged=3&other=1`;

describe( 'archive changes', () => {
	it( 'puts a filter source’s value in its own parameter and goes back to page 1', () => {
		expect(
			filterChange(
				context(),
				prefix,
				{ name: 'author', value: '2', mode: 'toggle' },
				href
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ev-filter": {
      "author": [
        "2",
      ],
    },
    "dynamic-archive-ev-sort": "",
    "dynamic-archive-ev-taxonomy": [],
  },
  "key": "dynamic-archive-ev-filter",
  "url": "https://example.test/events/?other=1&dynamic-archive-ev-sort=&dynamic-archive-ev-filter[author][0]=2",
}
` );
	} );

	it( 'keeps the page with load more', () => {
		expect(
			filterChange(
				context( { isInfiniteScroll: true } ),
				prefix,
				{ name: 'category', value: '10', mode: 'toggle' },
				href
			).url
		).toMatchInlineSnapshot(
			`"https://example.test/events/?dynamic-archive-ev-archive-paged=3&other=1&dynamic-archive-ev-taxonomy[category][0]=10&dynamic-archive-ev-sort="`
		);
	} );

	it( 'sorts from page 1 and searches by the filter rule', () => {
		expect( sortChange( context(), prefix, 'title-ASC', href ) )
			.toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-ev-sort": "title-ASC",
    "dynamic-archive-ev-taxonomy": [],
  },
  "key": "dynamic-archive-ev-sort",
  "url": "https://example.test/events/?other=1&dynamic-archive-ev-sort=title-ASC",
}
` );
		expect(
			searchChange(
				context( { isInfiniteScroll: true } ),
				prefix,
				'fair',
				href
			).url
		).toMatchInlineSnapshot(
			`"https://example.test/events/?dynamic-archive-ev-archive-paged=3&other=1&dynamic-archive-ev-sort=&dynamic-archive-ev-search=fair"`
		);
	} );
} );
