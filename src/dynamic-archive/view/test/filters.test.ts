/**
 * How each filter control changes the archive's filter state. Recorded from
 * the 1.1 code.
 */
import {
	emptyFilters,
	filterUrl,
	fixtureTerms,
	taxonomy,
	type FilterCase,
} from './helpers';

const p = 'dynamic-archive-all';
const key = `${ p }-taxonomy`;

/**
 * The filter state after one change.
 *
 * @param change The change, on the all-controls archive with its terms.
 * @return The new `context.filters`.
 */
const after = ( change: Partial< FilterCase > ) =>
	filterUrl( {
		href: '/all-controls/',
		prefix: p,
		filters: emptyFilters( p ),
		terms: fixtureTerms,
		type: 'checkbox',
		value: '',
		...change,
	} ).filters;

const selected = ( groups: Record< string, string[] > ) => ( {
	[ key ]: groups,
	[ `${ p }-sort` ]: '',
} );

describe( 'toggle controls (checkbox, multiselect pill)', () => {
	it( 'adds a value to an empty group', () => {
		expect(
			after( { type: 'checkbox', taxonomy: 'post_tag', value: '20' } )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "Array": [],
    "post_tag": [
      "20",
    ],
  },
}
` );
	} );

	it( 'adds a second value after the first', () => {
		expect(
			after( {
				filters: selected( { post_tag: [ '20' ] } ),
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '21',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "post_tag": [
      "20",
      "21",
    ],
  },
}
` );
	} );

	it( 'removes a value that is selected', () => {
		expect(
			after( {
				filters: selected( { post_tag: [ '20', '21' ] } ),
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: '20',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "post_tag": [
      "21",
    ],
  },
}
` );
	} );

	it( 'compares values strictly', () => {
		expect(
			after( {
				filters: selected( { post_tag: [ '20' ] } ),
				type: 'checkbox',
				taxonomy: 'post_tag',
				value: 20,
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "post_tag": [
      "20",
      20,
    ],
  },
}
` );
	} );

	it( 'toggles a multiselect pill like a checkbox', () => {
		expect(
			after( {
				filters: selected( { material: [ '41', '42' ] } ),
				type: 'multiselect-pill',
				taxonomy: 'material',
				value: '41',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "material": [
      "42",
    ],
  },
}
` );
	} );

	it( 'adds a parent and its child side by side', () => {
		expect(
			after( {
				filters: selected( { category: [ '10' ] } ),
				type: 'checkbox',
				taxonomy: 'category',
				value: '11',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [
      "10",
      "11",
    ],
  },
}
` );
	} );
} );

describe( 'set controls (native multiple select)', () => {
	it( 'replaces the group with the selected values', () => {
		expect(
			after( {
				filters: selected( { material: [ '41' ] } ),
				type: 'multiselect',
				taxonomy: 'material',
				value: [ '42' ],
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "material": [
      "42",
    ],
  },
}
` );
	} );

	it( 'keeps an empty selection as an empty group', () => {
		expect(
			after( {
				filters: selected( { material: [ '41' ] } ),
				type: 'multiselect',
				taxonomy: 'material',
				value: [],
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "material": [],
  },
}
` );
	} );
} );

describe( 'single controls (radio, dropdown) and the parent/child rule', () => {
	it( 'replaces the selection with a parent term', () => {
		expect(
			after( {
				filters: selected( { category: [ '13', '14' ] } ),
				type: 'radio',
				taxonomy: 'category',
				value: '10',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [
      "10",
    ],
  },
}
` );
	} );

	it( 'clears the group when the selected parent is chosen again', () => {
		expect(
			after( {
				filters: selected( { category: [ '10', '11' ] } ),
				type: 'radio',
				taxonomy: 'category',
				value: '10',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [],
  },
}
` );
	} );

	it( 'clears the group for an empty value ("Show all", "Select")', () => {
		expect(
			after( {
				filters: selected( { category: [ '10', '11' ] } ),
				type: 'dropdown',
				taxonomy: 'category',
				value: '',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [],
  },
}
` );
	} );

	it( 'adds a child term next to its parent', () => {
		expect(
			after( {
				filters: selected( { category: [ '10' ] } ),
				type: 'radio',
				taxonomy: 'category',
				value: '12',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [
      "10",
      "12",
    ],
  },
}
` );
	} );

	it( 'adds a second child of the same parent (the rule does not replace siblings)', () => {
		expect(
			after( {
				filters: selected( { category: [ '10', '11' ] } ),
				type: 'radio',
				taxonomy: 'category',
				value: '12',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [
      "10",
      "11",
      "12",
    ],
  },
}
` );
	} );

	it( 'removes only the child when the selected child is chosen again', () => {
		expect(
			after( {
				filters: selected( { category: [ '10', '12' ] } ),
				type: 'dropdown',
				taxonomy: 'category',
				value: '12',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [
      "10",
    ],
  },
}
` );
	} );

	it( 'recognizes a child term by its slug in slug mode', () => {
		expect(
			after( {
				filters: selected( { category: [ 'news' ] } ),
				type: 'radio',
				taxonomy: 'category',
				value: 'news-world',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [
      "news",
      "news-world",
    ],
  },
}
` );
	} );

	it( 'treats every term of a flat taxonomy as a parent', () => {
		expect(
			after( {
				filters: selected( { flat: [ '1' ] } ),
				terms: { flat: taxonomy( false, [ [ 2, 'two', true ] ] ) },
				type: 'radio',
				taxonomy: 'flat',
				value: '2',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "flat": [
      "2",
    ],
  },
}
` );
	} );

	it( 'treats a term the context does not list as a parent', () => {
		expect(
			after( {
				filters: selected( { category: [ '10' ] } ),
				terms: {},
				type: 'radio',
				taxonomy: 'category',
				value: '11',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "category": [
      "11",
    ],
  },
}
` );
	} );
} );

describe( 'search', () => {
	it( 'stores the search text under the search parameter', () => {
		expect( after( { type: 'text', value: 'hello', paramName: 'search' } ) )
			.toMatchInlineSnapshot( `
{
  "dynamic-archive-all-search": "hello",
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": [],
}
` );
	} );

	it( 'stores an emptied search as an empty array', () => {
		expect(
			after( {
				filters: { ...emptyFilters( p ), [ `${ p }-search` ]: 'hello' },
				type: 'text',
				value: '',
				paramName: 'search',
			} )
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-search": [],
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": [],
}
` );
	} );
} );

describe( 'modes of registered controls', () => {
	it( 'applies the mode a registered control declares', () => {
		expect(
			filterUrl(
				{
					href: '/extensions/',
					prefix: p,
					filters: selected( { post_tag: [ '20' ] } ),
					terms: fixtureTerms,
					type: 'pills',
					taxonomy: 'post_tag',
					value: '21',
				},
				{ pills: 'toggle' }
			).filters
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "post_tag": [
      "20",
      "21",
    ],
  },
}
` );
	} );

	it( 'keeps the built-in mode of a plugin control type', () => {
		expect(
			filterUrl(
				{
					href: '/extensions/',
					prefix: p,
					filters: selected( { post_tag: [ '20' ] } ),
					terms: fixtureTerms,
					type: 'checkbox',
					taxonomy: 'post_tag',
					value: '21',
				},
				{ checkbox: 'single' }
			).filters
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "post_tag": [
      "20",
      "21",
    ],
  },
}
` );
	} );
} );

describe( 'range controls', () => {
	it( 'stores the ends that are set', () => {
		expect(
			filterUrl(
				{
					href: '/extensions/',
					prefix: p,
					filters: emptyFilters( p ),
					type: 'years',
					taxonomy: 'year',
					value: { from: '2020', to: '' },
				},
				{ years: 'range' }
			)
		).toMatchInlineSnapshot( `
{
  "filters": {
    "dynamic-archive-all-sort": "",
    "dynamic-archive-all-taxonomy": {
      "Array": [],
      "year": {
        "from": "2020",
      },
    },
  },
  "url": "/extensions/?dynamic-archive-all-taxonomy[year][from]=2020&dynamic-archive-all-sort=",
}
` );
	} );

	it( 'clears the filter when no end is set', () => {
		expect(
			filterUrl(
				{
					href: '/extensions/',
					prefix: p,
					filters: selected( { year: [ '2020' ] } ),
					type: 'years',
					taxonomy: 'year',
					value: { from: null },
				},
				{ years: 'range' }
			).filters
		).toMatchInlineSnapshot( `
{
  "dynamic-archive-all-sort": "",
  "dynamic-archive-all-taxonomy": {
    "year": [],
  },
}
` );
	} );
} );
