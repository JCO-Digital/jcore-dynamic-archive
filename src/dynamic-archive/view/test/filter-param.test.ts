/**
 * The URLs of the filters in the block's `filters` attribute (author, date and
 * meta), which keep their values in `dynamic-archive-{id}-filter[{filter id}]`
 * next to the unchanged taxonomy parameter. New in 1.2; the taxonomy URLs in
 * url-state.test.ts stay as 1.1 wrote them.
 */
import { readControl } from '../filters';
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

	it( 'writes a date range with named ends and drops the page (date-filter: range)', () => {
		const range = 'dynamic-archive-range';
		expect(
			filterUrl( {
				href: `/date-filter/?${ range }-sort=&${ range }-archive-paged=2`,
				prefix: range,
				filters: {
					[ `${ range }-taxonomy` ]: [],
					[ `${ range }-sort` ]: '',
					[ `${ range }-filter` ]: [],
				},
				type: 'range',
				taxonomy: 'when',
				value: { from: '2025-01-01', to: '' },
				paramName: 'filter',
			} )
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-range-filter": {
      "Array": [],
      "when": {
        "from": "2025-01-01",
      },
    },
    "dynamic-archive-range-sort": "",
    "dynamic-archive-range-taxonomy": [],
  },
  "url": "/date-filter/?dynamic-archive-range-sort=&dynamic-archive-range-filter[when][from]=2025-01-01",
}
` );
	} );

	it( 'replaces both ends of a range, and clears the range when both inputs are empty', () => {
		const range = 'dynamic-archive-range';
		const filters = {
			[ `${ range }-sort` ]: '',
			[ `${ range }-filter` ]: {
				when: { from: '2025-01-01', to: '2025-06-30' },
			},
		};
		const href = `/date-filter/?${ range }-sort=&${ range }-filter[when][from]=2025-01-01&${ range }-filter[when][to]=2025-06-30`;
		expect(
			filterUrl( {
				href,
				prefix: range,
				filters,
				type: 'range',
				taxonomy: 'when',
				value: { from: '2024-09-01', to: '2025-06-30' },
				paramName: 'filter',
			} ).url
		).toMatchInlineSnapshot(
			`"/date-filter/?dynamic-archive-range-sort=&dynamic-archive-range-filter[when][from]=2024-09-01&dynamic-archive-range-filter[when][to]=2025-06-30"`
		);
		expect(
			filterUrl( {
				href,
				prefix: range,
				filters,
				type: 'range',
				taxonomy: 'when',
				value: { from: '', to: '' },
				paramName: 'filter',
			} ).url
		).toMatchInlineSnapshot(
			`"/date-filter/?dynamic-archive-range-sort="`
		);
	} );

	it( 'keeps a range next to list filters, taxonomy, sort and search in one URL', () => {
		expect(
			filterUrl( {
				href: `/mixed-filters/?${ mix }-taxonomy[category][0]=13&${ mix }-sort=title-ASC&${ mix }-search=notes&${ mix }-filter[author][0]=3`,
				prefix: mix,
				filters: {
					[ `${ mix }-taxonomy` ]: { category: [ '13' ] },
					[ `${ mix }-sort` ]: 'title-ASC',
					[ `${ mix }-search` ]: 'notes',
					[ `${ mix }-filter` ]: { author: [ '3' ] },
				},
				type: 'range',
				taxonomy: 'when',
				value: { from: '', to: '2025-12-31' },
				paramName: 'filter',
			} ).url
		).toMatchInlineSnapshot(
			`"/mixed-filters/?dynamic-archive-mix-taxonomy[category][0]=13&dynamic-archive-mix-sort=title-ASC&dynamic-archive-mix-search=notes&dynamic-archive-mix-filter[author][0]=3&dynamic-archive-mix-filter[when][to]=2025-12-31"`
		);
	} );
} );

describe( 'reading a range control', () => {
	/**
	 * A range control as filter-range.twig prints it.
	 *
	 * @param from The value of the first input.
	 * @param to   The value of the second input.
	 * @return The two inputs.
	 */
	const rangeControl = ( from: string, to: string ) => {
		document.body.innerHTML = `
			<div data-range>
				<input type="date" data-range-end="from" data-taxonomy="when" data-filter-type="range" value="${ from }">
				<input type="date" data-range-end="to" data-taxonomy="when" data-filter-type="range" value="${ to }">
			</div>`;
		return Array.from(
			document.querySelectorAll< HTMLInputElement >( 'input' )
		);
	};
	const attributesOf = ( input: HTMLInputElement ) =>
		Object.fromEntries(
			input
				.getAttributeNames()
				.map( ( name ) => [ name, input.getAttribute( name ) ] )
		);
	const changeOn = ( input: HTMLInputElement ) => {
		const event = new Event( 'change' );
		Object.defineProperty( event, 'target', { value: input } );
		return readControl( event, attributesOf( input ) );
	};

	it( 'reads both ends from either input', () => {
		const [ from, to ] = rangeControl( '2025-01-01', '2025-06-30' );
		const expected = {
			type: 'range',
			name: 'when',
			value: { from: '2025-01-01', to: '2025-06-30' },
			isChild: undefined,
		};
		expect( changeOn( from ) ).toEqual( expected );
		expect( changeOn( to ) ).toEqual( expected );
	} );

	it( 'gives an empty end for an empty input', () => {
		const [ from ] = rangeControl( '', '2025-06-30' );
		expect( changeOn( from ).value ).toEqual( {
			from: '',
			to: '2025-06-30',
		} );
	} );
} );
