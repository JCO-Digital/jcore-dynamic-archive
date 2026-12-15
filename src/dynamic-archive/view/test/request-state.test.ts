/**
 * The filter state the editor preview sends to the preview route, read from
 * the query string the front end would have.
 */
import { requestState } from '../url-state';

const prefix = 'dynamic-archive-all';

describe( 'requestState', () => {
	it( 'reads the block’s own parameters and leaves other blocks’ out', () => {
		expect(
			requestState(
				'?dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-taxonomy[category][1]=12&dynamic-archive-all-sort=title-ASC&dynamic-archive-all-search=lighthouse&dynamic-archive-all-archive-paged=2&dynamic-archive-other-taxonomy[category][0]=13',
				prefix
			)
		).toMatchInlineSnapshot( `
{
  "page": 2,
  "search": "lighthouse",
  "sort": "title-ASC",
  "taxonomy": {
    "category": [
      "10",
      "12",
    ],
  },
}
` );
	} );

	it( 'decodes filter values and keeps ranges', () => {
		expect(
			requestState(
				'dynamic-archive-all-filter[place][0]=Port%20%26%20Bay&dynamic-archive-all-filter[when][from]=2025-01-01&dynamic-archive-all-filter[when][to]=2025-06-30',
				prefix
			)
		).toMatchInlineSnapshot( `
{
  "filter": {
    "place": [
      "Port & Bay",
    ],
    "when": {
      "from": "2025-01-01",
      "to": "2025-06-30",
    },
  },
}
` );
	} );

	it( 'keeps an empty sort and reads the page as PHP’s absint() does', () => {
		expect(
			requestState(
				'dynamic-archive-all-sort=&dynamic-archive-all-archive-paged=-3',
				prefix
			)
		).toMatchInlineSnapshot( `
{
  "page": 3,
  "sort": "",
}
` );
		expect(
			requestState( 'dynamic-archive-all-archive-paged=abc', prefix )
		).toMatchInlineSnapshot( `{}` );
	} );

	it( 'leaves out parameters in a shape the server ignores', () => {
		expect(
			requestState(
				'dynamic-archive-all-taxonomy=10&dynamic-archive-all-sort[0]=x&dynamic-archive-all-taxonomy2=1&dynamic-archive-all-filter[a][0][b]=1&dynamic-archive-all-filter[r][from]=1&dynamic-archive-all-filter[r][x]=2',
				prefix
			)
		).toMatchInlineSnapshot( `
{
  "filter": {},
}
` );
	} );

	it( 'reads more than 20 values of one filter as a list', () => {
		const search = Array.from(
			{ length: 25 },
			( _, index ) =>
				`${ prefix }-taxonomy[post_tag][${ index }]=${ index }`
		).join( '&' );
		expect(
			requestState( search, prefix ).taxonomy?.post_tag
		).toHaveLength( 25 );
	} );
} );
