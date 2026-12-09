/**
 * The URLs of the filters in the block's `filters` attribute (author, date and
 * meta), which keep their values in `dynamic-archive-{id}-filter[{filter id}]`
 * next to the unchanged taxonomy parameter. New in 1.2; the taxonomy URLs in
 * url-state.test.ts stay as 1.1 wrote them.
 */
import { filterUrl, sortUrl } from './helpers';

const mix = 'dynamic-archive-mix';
const auth = 'dynamic-archive-auth';

describe( 'filter parameter URLs', () => {
	it( 'writes an author checkbox to the filter parameter (author-filter: Ben)', () => {
		expect(
			filterUrl( {
				href: '/author-filter/',
				prefix: auth,
				filters: {
					[ `${ auth }-taxonomy` ]: [],
					[ `${ auth }-sort` ]: '',
					[ `${ auth }-filter` ]: [],
				},
				type: 'checkbox',
				taxonomy: 'author',
				value: '3',
				paramName: 'filter',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-auth-filter": {
      "Array": [],
      "author": [
        "3",
      ],
    },
    "dynamic-archive-auth-sort": "",
    "dynamic-archive-auth-taxonomy": [],
  },
  "url": "/author-filter/?dynamic-archive-auth-sort=&dynamic-archive-auth-filter[author][0]=3",
}
` );
	} );

	it( 'adds a second author and drops the page with numbered pagination', () => {
		expect(
			filterUrl( {
				href: `/author-filter/?${ auth }-sort=&${ auth }-filter[author][0]=3&${ auth }-archive-paged=2`,
				prefix: auth,
				filters: {
					[ `${ auth }-taxonomy` ]: [],
					[ `${ auth }-sort` ]: '',
					[ `${ auth }-filter` ]: { author: [ '3' ] },
				},
				type: 'checkbox',
				taxonomy: 'author',
				value: '2',
				paramName: 'filter',
			} ).url
		).toMatchInlineSnapshot(
			`"/author-filter/?dynamic-archive-auth-sort=&dynamic-archive-auth-filter[author][0]=3&dynamic-archive-auth-filter[author][1]=2"`
		);
	} );

	it( 'mixes taxonomy, filter, sort, search and paging in one URL, and keeps the taxonomy part as it was', () => {
		const href =
			`/mixed-filters/?${ mix }-taxonomy[category][0]=13&${ mix }-sort=title-ASC` +
			`&${ mix }-search=notes&${ mix }-filter[author][0]=3&${ mix }-archive-paged=2`;
		expect(
			filterUrl( {
				href,
				prefix: mix,
				filters: {
					[ `${ mix }-taxonomy` ]: { category: [ '13' ] },
					[ `${ mix }-sort` ]: 'title-ASC',
					[ `${ mix }-search` ]: 'notes',
					[ `${ mix }-filter` ]: { author: [ '3' ] },
				},
				type: 'radio',
				taxonomy: 'month',
				value: '2025-02',
				paramName: 'filter',
				isInfiniteScroll: true,
				currentPage: 2,
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-mix-filter": {
      "author": [
        "3",
      ],
      "month": [
        "2025-02",
      ],
    },
    "dynamic-archive-mix-search": "notes",
    "dynamic-archive-mix-sort": "title-ASC",
    "dynamic-archive-mix-taxonomy": {
      "category": [
        "13",
      ],
    },
  },
  "url": "/mixed-filters/?dynamic-archive-mix-taxonomy[category][0]=13&dynamic-archive-mix-sort=title-ASC&dynamic-archive-mix-search=notes&dynamic-archive-mix-filter[author][0]=3&dynamic-archive-mix-filter[month][0]=2025-02&dynamic-archive-mix-archive-paged=2",
}
` );
	} );

	it( 'leaves the taxonomy URL of the same block byte-identical when a taxonomy changes next to a filter', () => {
		expect(
			filterUrl( {
				href: `/mixed-filters/?${ mix }-filter[author][0]=3&${ mix }-sort=`,
				prefix: mix,
				filters: {
					[ `${ mix }-taxonomy` ]: [],
					[ `${ mix }-sort` ]: '',
					[ `${ mix }-filter` ]: { author: [ '3' ] },
				},
				type: 'checkbox',
				taxonomy: 'category',
				value: '13',
			} ).url
		).toMatchInlineSnapshot(
			`"/mixed-filters/?dynamic-archive-mix-filter[author][0]=3&dynamic-archive-mix-sort=&dynamic-archive-mix-taxonomy[category][0]=13"`
		);
	} );

	it( 'leaves the other archive on the page alone, its filter parameter included', () => {
		const other = 'dynamic-archive-authf';
		expect(
			filterUrl( {
				href: `/author-filter/?${ other }-filter[writer][0]=4&${ other }-taxonomy[post_tag][0]=20&${ other }-archive-paged=2`,
				prefix: auth,
				filters: {
					[ `${ auth }-taxonomy` ]: [],
					[ `${ auth }-sort` ]: '',
					[ `${ auth }-filter` ]: [],
				},
				type: 'checkbox',
				taxonomy: 'author',
				value: '2',
				paramName: 'filter',
			} ).url
		).toMatchInlineSnapshot(
			`"/author-filter/?dynamic-archive-authf-filter[writer][0]=4&dynamic-archive-authf-taxonomy[post_tag][0]=20&dynamic-archive-authf-archive-paged=2&dynamic-archive-auth-sort=&dynamic-archive-auth-filter[author][0]=2"`
		);
	} );

	it( 'percent-encodes free-text values, also the ones of the other archive, so they stay one parameter', () => {
		const other = 'dynamic-archive-other';
		expect(
			filterUrl( {
				href: `/meta-filter/?${ other }-filter[city][0]=Port%20%26%20Bay&${ other }-search=a b`,
				prefix: mix,
				filters: {
					[ `${ mix }-filter` ]: { city: [ 'Northport' ] },
				},
				type: 'checkbox',
				taxonomy: 'city',
				value: 'R&D #1 + 50%=x',
				paramName: 'filter',
			} ).url
		).toMatchInlineSnapshot(
			`"/meta-filter/?dynamic-archive-other-filter[city][0]=Port%20%26%20Bay&dynamic-archive-other-search=a%20b&dynamic-archive-mix-filter[city][0]=Northport&dynamic-archive-mix-filter[city][1]=R%26D%20%231%20%2B%2050%25%3Dx"`
		);
	} );

	it( 'removes the filter parameter when its last value is switched off', () => {
		expect(
			filterUrl( {
				href: `/author-filter/?${ auth }-sort=&${ auth }-filter[author][0]=3`,
				prefix: auth,
				filters: {
					[ `${ auth }-sort` ]: '',
					[ `${ auth }-filter` ]: { author: [ '3' ] },
				},
				type: 'checkbox',
				taxonomy: 'author',
				value: '3',
				paramName: 'filter',
			} ).url
		).toMatchInlineSnapshot(
			`"/author-filter/?dynamic-archive-auth-sort="`
		);
	} );

	it( 'keeps the filter parameter on a sort change and drops the page', () => {
		expect(
			sortUrl(
				`/mixed-filters/?${ mix }-filter[author][0]=3&${ mix }-archive-paged=3`,
				mix,
				{
					[ `${ mix }-sort` ]: '',
					[ `${ mix }-filter` ]: { author: [ '3' ] },
				},
				'title-ASC'
			).url
		).toMatchInlineSnapshot(
			`"/mixed-filters/?dynamic-archive-mix-filter[author][0]=3&dynamic-archive-mix-sort=title-ASC"`
		);
	} );
} );
