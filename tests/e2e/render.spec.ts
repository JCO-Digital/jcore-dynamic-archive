import { test, expect } from '@playwright/test';
import { fetchRendered, blocksSnapshot, recordsSnapshot } from './support/expect';

/*
 * Render expect tests. Each case is a fixture page plus a query string. The response is fetched
 * without a browser; the blocks and the recorded WP_Query args are normalized and compared with
 * the committed files under tests/expect/render.spec.ts/<group>/<case>.{html,json}.
 *
 * The baseline was recorded from the unmodified 1.1.1 code. A snapshot may only change in a
 * commit that fixes a defect or adds a feature, and that commit says why.
 */

interface Case {
	name: string;
	path: string;
}

/** Builds a query string for one archive instance: q( 'all', 'taxonomy[category][]=10', 'sort=title-ASC' ). */
const q = ( instanceId: string, ...pairs: string[] ): string =>
	'?' + pairs.map( ( pair ) => `dynamic-archive-${ instanceId }-${ pair }` ).join( '&' );

const groups: Record< string, Case[] > = {
	// One archive with every control type, sort and search (instance "all", 4 per page, numbered).
	'all-controls': [
		{ name: 'base', path: '/all-controls/' },
		{ name: 'radio-parent', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=10' ) },
		{ name: 'radio-parent-client-indices', path: '/all-controls/' + q( 'all', 'taxonomy[category][0]=10', 'sort=' ) },
		{ name: 'parent-and-child', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=10', 'taxonomy[category][]=11' ) },
		{ name: 'child-only', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=14' ) },
		{ name: 'checkbox-one', path: '/all-controls/' + q( 'all', 'taxonomy[post_tag][]=20' ) },
		{ name: 'checkbox-two', path: '/all-controls/' + q( 'all', 'taxonomy[post_tag][]=20', 'taxonomy[post_tag][]=22' ) },
		{ name: 'dropdown', path: '/all-controls/' + q( 'all', 'taxonomy[topic][]=33' ) },
		{ name: 'dropdown-child-term', path: '/all-controls/' + q( 'all', 'taxonomy[topic][]=34' ) },
		{ name: 'multiselect-one', path: '/all-controls/' + q( 'all', 'taxonomy[material][]=41' ) },
		{ name: 'multiselect-two', path: '/all-controls/' + q( 'all', 'taxonomy[material][]=40', 'taxonomy[material][]=43' ) },
		{
			name: 'combined-three-taxonomies',
			path: '/all-controls/' + q( 'all', 'taxonomy[category][]=13', 'taxonomy[post_tag][]=21', 'taxonomy[material][]=41' ),
		},
		{
			name: 'combined-all-four',
			path: '/all-controls/' + q( 'all', 'taxonomy[category][]=10', 'taxonomy[post_tag][]=20', 'taxonomy[topic][]=30', 'taxonomy[material][]=40' ),
		},
		{ name: 'combined-no-results', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=16', 'taxonomy[material][]=43', 'taxonomy[post_tag][]=23' ) },
		{ name: 'sort-date-desc', path: '/all-controls/' + q( 'all', 'sort=date-DESC' ) },
		{ name: 'sort-date-asc', path: '/all-controls/' + q( 'all', 'sort=date-ASC' ) },
		{ name: 'sort-title-asc', path: '/all-controls/' + q( 'all', 'sort=title-ASC' ) },
		{ name: 'sort-title-desc', path: '/all-controls/' + q( 'all', 'sort=title-DESC' ) },
		{ name: 'sort-tax-category-asc', path: '/all-controls/' + q( 'all', 'sort=tax:category-ASC' ) },
		{ name: 'sort-tax-category-desc', path: '/all-controls/' + q( 'all', 'sort=tax:category-DESC' ) },
		{ name: 'sort-tax-material-asc', path: '/all-controls/' + q( 'all', 'sort=tax:material-ASC' ) },
		{ name: 'sort-tax-not-offered', path: '/all-controls/' + q( 'all', 'sort=tax:post_tag-DESC' ) },
		{ name: 'sort-tax-no-direction', path: '/all-controls/' + q( 'all', 'sort=tax:category' ) },
		{ name: 'sort-tax-page-2', path: '/all-controls/' + q( 'all', 'sort=tax:category-ASC', 'archive-paged=2' ) },
		{ name: 'sort-with-filter', path: '/all-controls/' + q( 'all', 'taxonomy[post_tag][]=21', 'sort=title-ASC' ) },
		{ name: 'sort-lowercase-direction', path: '/all-controls/' + q( 'all', 'sort=title-asc' ) },
		{ name: 'sort-modified-no-direction', path: '/all-controls/' + q( 'all', 'sort=modified' ) },
		{ name: 'sort-unknown', path: '/all-controls/' + q( 'all', 'sort=foo-ASC' ) },
		{ name: 'order-orderby-params', path: '/all-controls/' + q( 'all', 'orderby=title', 'order=ASC' ) },
		{ name: 'orderby-not-allowed', path: '/all-controls/' + q( 'all', 'orderby=rand', 'order=sideways' ) },
		{ name: 'search', path: '/all-controls/' + q( 'all', 'search=lighthouse' ) },
		{ name: 'search-page-2', path: '/all-controls/' + q( 'all', 'search=lighthouse', 'archive-paged=2' ) },
		{ name: 'search-with-filter', path: '/all-controls/' + q( 'all', 'search=notes', 'taxonomy[category][]=13' ) },
		{ name: 'search-no-results', path: '/all-controls/' + q( 'all', 'search=nothing-matches-this' ) },
		{ name: 'search-markup', path: '/all-controls/' + q( 'all', 'search=%3Cb%3Ebold%3C%2Fb%3E%22quote' ) },
		{ name: 'page-2', path: '/all-controls/' + q( 'all', 'archive-paged=2' ) },
		{ name: 'page-3', path: '/all-controls/' + q( 'all', 'archive-paged=3' ) },
		{ name: 'page-5-middle', path: '/all-controls/' + q( 'all', 'archive-paged=5' ) },
		{ name: 'page-6-near-end', path: '/all-controls/' + q( 'all', 'archive-paged=6' ) },
		{ name: 'page-8-last', path: '/all-controls/' + q( 'all', 'archive-paged=8' ) },
		{ name: 'page-2-filtered', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=10', 'archive-paged=2' ) },
		// Malformed input.
		{ name: 'malformed-page-huge', path: '/all-controls/' + q( 'all', 'archive-paged=99999' ) },
		{ name: 'malformed-page-negative', path: '/all-controls/' + q( 'all', 'archive-paged=-2' ) },
		{ name: 'malformed-page-text', path: '/all-controls/' + q( 'all', 'archive-paged=abc' ) },
		{ name: 'malformed-page-array', path: '/all-controls/' + q( 'all', 'archive-paged[]=2' ) },
		{ name: 'malformed-taxonomy-scalar', path: '/all-controls/' + q( 'all', 'taxonomy=10' ) },
		{ name: 'malformed-terms-scalar', path: '/all-controls/' + q( 'all', 'taxonomy[category]=10' ) },
		{ name: 'malformed-terms-nested', path: '/all-controls/' + q( 'all', 'taxonomy[category][][x]=1' ) },
		{ name: 'malformed-taxonomy-unknown', path: '/all-controls/' + q( 'all', 'taxonomy[nope][]=1' ) },
		{ name: 'malformed-taxonomy-not-configured', path: '/all-controls/' + q( 'all', 'taxonomy[project_type][]=1' ) },
		{ name: 'malformed-term-text', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=abc' ) },
		{ name: 'malformed-term-unknown-id', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=999' ) },
		{ name: 'malformed-term-other-taxonomy', path: '/all-controls/' + q( 'all', 'taxonomy[category][]=20' ) },
		{ name: 'malformed-sort-array', path: '/all-controls/' + q( 'all', 'sort[]=title-ASC' ) },
		{ name: 'malformed-search-array', path: '/all-controls/' + q( 'all', 'search[]=lighthouse' ) },
		{ name: 'other-instance-ignored', path: '/all-controls/' + q( 'other', 'taxonomy[category][]=10', 'archive-paged=2', 'sort=title-ASC' ) },
		{ name: 'unrelated-query-args-kept', path: '/all-controls/?utm_source=fixture&' + q( 'all', 'archive-paged=2' ).slice( 1 ) },
		// Encoded &, #, + and % in a query value stay encoded in the page links (1.1 decoded them).
		{ name: 'unrelated-query-arg-delimiters', path: '/all-controls/?utm_source=a%26b%23c%2Bd%3De%25f&' + q( 'all', 'archive-paged=2' ).slice( 1 ) },
	],
	// Two archives on one page: "first" (posts, numbered) and "second" (projects, load more).
	'two-archives': [
		{ name: 'base', path: '/two-archives/' },
		{ name: 'first-filtered', path: '/two-archives/' + q( 'first', 'taxonomy[category][]=13' ) },
		{ name: 'first-page-2', path: '/two-archives/' + q( 'first', 'archive-paged=2' ) },
		{ name: 'second-filtered', path: '/two-archives/' + q( 'second', 'taxonomy[topic][]=33' ) },
		{ name: 'second-load-more-2', path: '/two-archives/' + q( 'second', 'archive-paged=2' ) },
		{ name: 'second-sorted', path: '/two-archives/' + q( 'second', 'sort=title-ASC' ) },
		{
			name: 'both',
			path: '/two-archives/' + q( 'first', 'taxonomy[category][]=10', 'archive-paged=2' ) + '&' + q( 'second', 'taxonomy[topic][]=30', 'archive-paged=2' ).slice( 1 ),
		},
	],
	// Load more (instance "more", 4 per page, sticky excluded).
	'load-more': [
		{ name: 'base', path: '/load-more/' },
		{ name: 'page-2', path: '/load-more/' + q( 'more', 'archive-paged=2' ) },
		{ name: 'page-3', path: '/load-more/' + q( 'more', 'archive-paged=3' ) },
		{ name: 'page-7-last', path: '/load-more/' + q( 'more', 'archive-paged=7' ) },
		{ name: 'page-9-beyond', path: '/load-more/' + q( 'more', 'archive-paged=9' ) },
		{ name: 'page-huge-capped', path: '/load-more/' + q( 'more', 'archive-paged=99999' ) },
		{ name: 'page-2-filtered', path: '/load-more/' + q( 'more', 'taxonomy[post_tag][]=21', 'archive-paged=2' ) },
	],
	// "Load more" asking for one page (`-archive-only-page=1`): the posts of that page alone and
	// the only-page marker after the block; or, where the page cannot be appended, the full list
	// without the marker. Every link is built without the parameter.
	'load-more-only-page': [
		{ name: 'page-3', path: '/load-more/' + q( 'more', 'archive-paged=3', 'archive-only-page=1' ) },
		{ name: 'page-7-last', path: '/load-more/' + q( 'more', 'archive-paged=7', 'archive-only-page=1' ) },
		{ name: 'page-2-filtered', path: '/load-more/' + q( 'more', 'taxonomy[post_tag][]=21', 'archive-paged=2', 'archive-only-page=1' ) },
		// Page 1 is the first page anyway: no marker.
		{ name: 'page-1', path: '/load-more/' + q( 'more', 'archive-only-page=1' ) },
		// Past the last page the page would be empty: the full list.
		{ name: 'page-9-beyond', path: '/load-more/' + q( 'more', 'archive-paged=9', 'archive-only-page=1' ) },
		// Capped: page 50 is not the page asked for, so the full list.
		{ name: 'page-huge-capped', path: '/load-more/' + q( 'more', 'archive-paged=99999', 'archive-only-page=1' ) },
		{ name: 'other-value-ignored', path: '/load-more/' + q( 'more', 'archive-paged=3', 'archive-only-page=yes' ) },
		// Numbered pagination ignores it.
		{ name: 'numbered-ignored', path: '/numbered/' + q( 'paged', 'archive-paged=2', 'archive-only-page=1' ) },
		// Only the archive it names: "first" keeps its own links and posts.
		{ name: 'two-archives-second', path: '/two-archives/' + q( 'second', 'archive-paged=2', 'archive-only-page=1' ) },
	],
	// Load more with sticky posts (instance "stickymore", 3 per page, sticky included: 103, 117 and
	// 125). By date the stickies keep their order at the top, so later pages leave them out; by
	// title, sticky 117 is the 7th post, so from page 3 on it is found in the results and comes
	// first: page 3 cannot be appended (full list, no marker), page 4 can.
	'load-more-sticky': [
		{ name: 'base', path: '/load-more-sticky/' },
		{ name: 'page-2', path: '/load-more-sticky/' + q( 'stickymore', 'archive-paged=2' ) },
		{ name: 'page-2-only', path: '/load-more-sticky/' + q( 'stickymore', 'archive-paged=2', 'archive-only-page=1' ) },
		{ name: 'page-10-only', path: '/load-more-sticky/' + q( 'stickymore', 'archive-paged=10', 'archive-only-page=1' ) },
		{ name: 'title-page-2-only', path: '/load-more-sticky/' + q( 'stickymore', 'sort=title-ASC', 'archive-paged=2', 'archive-only-page=1' ) },
		{ name: 'title-page-3', path: '/load-more-sticky/' + q( 'stickymore', 'sort=title-ASC', 'archive-paged=3' ) },
		{ name: 'title-page-3-only', path: '/load-more-sticky/' + q( 'stickymore', 'sort=title-ASC', 'archive-paged=3', 'archive-only-page=1' ) },
		{ name: 'title-page-4-only', path: '/load-more-sticky/' + q( 'stickymore', 'sort=title-ASC', 'archive-paged=4', 'archive-only-page=1' ) },
	],
	// Numbered pagination (instance "paged", 3 per page, sticky included).
	numbered: [
		{ name: 'base', path: '/numbered/' },
		{ name: 'page-2', path: '/numbered/' + q( 'paged', 'archive-paged=2' ) },
		{ name: 'page-3', path: '/numbered/' + q( 'paged', 'archive-paged=3' ) },
		{ name: 'page-4', path: '/numbered/' + q( 'paged', 'archive-paged=4' ) },
		{ name: 'page-8', path: '/numbered/' + q( 'paged', 'archive-paged=8' ) },
		{ name: 'page-9', path: '/numbered/' + q( 'paged', 'archive-paged=9' ) },
		{ name: 'page-10-last', path: '/numbered/' + q( 'paged', 'archive-paged=10' ) },
		{ name: 'page-11-beyond', path: '/numbered/' + q( 'paged', 'archive-paged=11' ) },
	],
	// jcore_dynamic_archive_taxonomy_field_type = slug (instance "slug").
	'slug-mode': [
		{ name: 'base', path: '/slug-mode/' },
		{ name: 'parent', path: '/slug-mode/' + q( 'slug', 'taxonomy[category][]=news' ) },
		{ name: 'parent-and-child', path: '/slug-mode/' + q( 'slug', 'taxonomy[category][]=news', 'taxonomy[category][]=news-local' ) },
		{ name: 'radio', path: '/slug-mode/' + q( 'slug', 'taxonomy[post_tag][]=beta' ) },
		{ name: 'dropdown', path: '/slug-mode/' + q( 'slug', 'taxonomy[material][]=steel' ) },
		{ name: 'combined', path: '/slug-mode/' + q( 'slug', 'taxonomy[category][]=guides', 'taxonomy[material][]=wood' ) },
		{ name: 'unknown-slug', path: '/slug-mode/' + q( 'slug', 'taxonomy[category][]=missing' ) },
		{ name: 'numeric-id', path: '/slug-mode/' + q( 'slug', 'taxonomy[category][]=10' ) },
		{ name: 'page-2', path: '/slug-mode/' + q( 'slug', 'taxonomy[category][]=news', 'archive-paged=2' ) },
	],
	// jcore_dynamic_archive_taxonomies_filter_query_aware = true (instance "facet", no perPage).
	faceted: [
		{ name: 'base', path: '/faceted/' },
		{ name: 'category', path: '/faceted/' + q( 'facet', 'taxonomy[category][]=13' ) },
		{ name: 'category-and-tag', path: '/faceted/' + q( 'facet', 'taxonomy[category][]=13', 'taxonomy[post_tag][]=21' ) },
		{ name: 'material', path: '/faceted/' + q( 'facet', 'taxonomy[material][]=40' ) },
		{ name: 'topic-parent', path: '/faceted/' + q( 'facet', 'taxonomy[topic][]=33' ) },
		{ name: 'topic-parent-and-child', path: '/faceted/' + q( 'facet', 'taxonomy[topic][]=33', 'taxonomy[topic][]=34' ) },
		{ name: 'no-results', path: '/faceted/' + q( 'facet', 'taxonomy[category][]=16', 'taxonomy[material][]=43' ) },
		{ name: 'page-2', path: '/faceted/' + q( 'facet', 'taxonomy[category][]=10', 'archive-paged=2' ) },
	],
	// Slug mode and faceted together (instance "sf").
	'slug-faceted': [
		{ name: 'base', path: '/slug-faceted/' },
		{ name: 'category', path: '/slug-faceted/' + q( 'sf', 'taxonomy[category][]=news' ) },
		{ name: 'material', path: '/slug-faceted/' + q( 'sf', 'taxonomy[material][]=wood' ) },
	],
	// forcedCategories: category [11, 14] (filter shown), post_tag [21] (single, filter hidden).
	'forced-terms': [
		{ name: 'base', path: '/forced-terms/' },
		{ name: 'active-filter-replaces-forced', path: '/forced-terms/' + q( 'forced', 'taxonomy[category][]=12' ) },
		{ name: 'forced-term-filter', path: '/forced-terms/' + q( 'forced', 'taxonomy[category][]=14' ) },
		{ name: 'tag-filter', path: '/forced-terms/' + q( 'forced', 'taxonomy[post_tag][]=20' ) },
	],
	// jcore_dynamic_archive_use_post_type_term_usage = true on a posts archive (instance "usage").
	// Topic is shared with projects; posts only use the child topics directly, while projects also
	// use the parents 30 and 33, so the parents are hidden here although hide_empty would keep them.
	'term-usage': [
		{ name: 'base', path: '/term-usage/' },
		{ name: 'filtered', path: '/term-usage/' + q( 'usage', 'taxonomy[material][]=42' ) },
		{ name: 'child', path: '/term-usage/' + q( 'usage', 'taxonomy[topic][]=34' ) },
		{ name: 'parent-and-child', path: '/term-usage/' + q( 'usage', 'taxonomy[topic][]=33', 'taxonomy[topic][]=34' ) },
	],
	// Inherit (instance "cat") in the fixture theme's archive template.
	inherit: [
		{ name: 'category', path: '/category/news/' },
		{ name: 'category-page-2', path: '/category/news/' + q( 'cat', 'archive-paged=2' ) },
		{ name: 'category-tag-filter', path: '/category/news/' + q( 'cat', 'taxonomy[post_tag][]=21' ) },
		{ name: 'category-material-filter', path: '/category/news/' + q( 'cat', 'taxonomy[material][]=41' ) },
		{ name: 'category-sorted', path: '/category/news/' + q( 'cat', 'sort=title-ASC' ) },
		{ name: 'category-forced-ignored', path: '/category/guides/' },
		{ name: 'child-category', path: '/category/news/news-local/' },
		{ name: 'tag', path: '/tag/alpha/' },
		{ name: 'custom-taxonomy', path: '/topic/engineering/' },
		{ name: 'post-type-archive', path: '/projects/' },
		{ name: 'author', path: '/author/ben/' },
		{ name: 'year', path: '/2025/' },
		{ name: 'month', path: '/2025/02/' },
	],
	// Extension points (instance "ext"): the fixture theme's unregistered "chips" control on
	// material and the "pills" control the fixture plugin registers, on post_tag.
	extensions: [
		{ name: 'base', path: '/extensions/' },
		{ name: 'chips', path: '/extensions/' + q( 'ext', 'taxonomy[material][0]=41', 'sort=' ) },
		{ name: 'pills-two', path: '/extensions/' + q( 'ext', 'taxonomy[post_tag][0]=20', 'taxonomy[post_tag][1]=21', 'sort=' ) },
	],
	// The "fixture_rating-DESC" sort option the fixture plugin registers (instance "rsort").
	'registered-sort': [
		{ name: 'base', path: '/registered-sort/' },
		{ name: 'rating', path: '/registered-sort/' + q( 'rsort', 'sort=fixture_rating-DESC' ) },
		{ name: 'rating-page-2', path: '/registered-sort/' + q( 'rsort', 'sort=fixture_rating-DESC', 'archive-paged=2' ) },
	],
	// The author filter (instance "auth": events, checkbox) and, faceted per block, "authf" (posts,
	// post_tag checkbox and an author multiselect with the id "writer"). The hostile cases prove
	// D10: the URL names only filter ids the block has, and values of the wrong shape are dropped.
	'author-filter': [
		{ name: 'base', path: '/author-filter/' },
		{ name: 'one', path: '/author-filter/' + q( 'auth', 'filter[author][]=3' ) },
		{ name: 'two', path: '/author-filter/' + q( 'auth', 'filter[author][]=2', 'filter[author][]=3' ) },
		{ name: 'client-indices', path: '/author-filter/' + q( 'auth', 'sort=', 'filter[author][0]=3' ) },
		{ name: 'page-2', path: '/author-filter/' + q( 'auth', 'filter[author][]=2', 'archive-paged=2' ) },
		{ name: 'author-without-events', path: '/author-filter/' + q( 'auth', 'filter[author][]=4' ) },
		{ name: 'author-with-only-a-draft', path: '/author-filter/' + q( 'auth', 'filter[author][]=5' ) },
		{ name: 'faceted', path: '/author-filter/' + q( 'authf', 'filter[writer][]=4' ) },
		{ name: 'faceted-with-tag', path: '/author-filter/' + q( 'authf', 'filter[writer][]=4', 'taxonomy[post_tag][]=20' ) },
		{ name: 'faceted-unknown-user', path: '/author-filter/' + q( 'authf', 'filter[writer][]=999' ) },
		// Hostile input.
		{ name: 'hostile-unknown-filter-id', path: '/author-filter/' + q( 'auth', 'filter[nope][]=3' ) },
		{ name: 'hostile-column-name', path: '/author-filter/' + q( 'auth', 'filter[post_author][]=3' ) },
		{ name: 'hostile-other-blocks-id', path: '/author-filter/' + q( 'auth', 'filter[writer][]=3' ) },
		{ name: 'hostile-source-and-key', path: '/author-filter/' + q( 'auth', 'filter[author][source]=meta', 'filter[author][key]=_edit_lock' ) },
		{ name: 'hostile-scalar', path: '/author-filter/' + q( 'auth', 'filter[author]=3' ) },
		{ name: 'hostile-parameter-scalar', path: '/author-filter/' + q( 'auth', 'filter=3' ) },
		{ name: 'hostile-nested-array', path: '/author-filter/' + q( 'auth', 'filter[author][0][]=3' ) },
		{ name: 'hostile-text', path: '/author-filter/' + q( 'auth', 'filter[author][]=abc', 'filter[author][]=-3', 'filter[author][]=3%20OR%201=1', 'filter[author][]=0' ) },
		{ name: 'hostile-taxonomy-parameter', path: '/author-filter/' + q( 'auth', 'taxonomy[author][]=3' ) },
		// 300 values (the Playground server refuses longer request lines); the source takes 50.
		{
			name: 'hostile-huge-list',
			path: '/author-filter/' + q( 'auth', ...Array.from( { length: 300 }, ( _, i ) => `filter[author][]=${ 1000 + i }` ), 'filter[author][]=3' ),
		},
	],
	// The date filter: years (instance "year": events, radio), months ("month": posts, checkbox),
	// a range ("range": events, range control, filter id "when") and, faceted per block, "datef"
	// (posts, post_tag checkbox and a month dropdown). Hostile cases as for the author filter,
	// plus values of the other granularity and a range where a list is expected and back.
	'date-filter': [
		{ name: 'base', path: '/date-filter/' },
		{ name: 'year', path: '/date-filter/' + q( 'year', 'filter[year][]=2025' ) },
		{ name: 'year-page-2', path: '/date-filter/' + q( 'year', 'filter[year][]=2025', 'archive-paged=2' ) },
		{ name: 'year-without-events', path: '/date-filter/' + q( 'year', 'filter[year][]=2023' ) },
		{ name: 'months', path: '/date-filter/' + q( 'month', 'filter[month][]=2025-02', 'filter[month][]=2025-03' ) },
		{ name: 'month-client-indices', path: '/date-filter/' + q( 'month', 'sort=', 'filter[month][0]=2025-01' ) },
		{ name: 'range', path: '/date-filter/' + q( 'range', 'filter[when][from]=2025-01-01', 'filter[when][to]=2025-06-30' ) },
		{ name: 'range-inclusive-end', path: '/date-filter/' + q( 'range', 'filter[when][from]=2025-06-15', 'filter[when][to]=2025-06-15' ) },
		{ name: 'range-from-only', path: '/date-filter/' + q( 'range', 'filter[when][from]=2025-07-01' ) },
		{ name: 'range-to-only', path: '/date-filter/' + q( 'range', 'filter[when][to]=2024-10-01' ) },
		{ name: 'range-reversed', path: '/date-filter/' + q( 'range', 'filter[when][from]=2025-12-31', 'filter[when][to]=2025-01-01' ) },
		{ name: 'faceted', path: '/date-filter/' + q( 'datef', 'filter[month][]=2025-01' ) },
		{ name: 'faceted-with-tag', path: '/date-filter/' + q( 'datef', 'filter[month][]=2025-01', 'taxonomy[post_tag][]=23' ) },
		{ name: 'faceted-month-without-posts', path: '/date-filter/' + q( 'datef', 'filter[month][]=2024-06' ) },
		// Hostile input.
		{ name: 'hostile-unknown-filter-id', path: '/date-filter/' + q( 'year', 'filter[date][]=2025' ) },
		{ name: 'hostile-column-name', path: '/date-filter/' + q( 'year', 'filter[post_date][]=2025' ) },
		{ name: 'hostile-month-in-year-filter', path: '/date-filter/' + q( 'year', 'filter[year][]=2025-02' ) },
		{ name: 'hostile-year-in-month-filter', path: '/date-filter/' + q( 'month', 'filter[month][]=2025' ) },
		{ name: 'hostile-text', path: '/date-filter/' + q( 'month', 'filter[month][]=2025-13', 'filter[month][]=0000-01', 'filter[month][]=2025-1', 'filter[month][]=2025-02%20OR%201=1', 'filter[month][]=February' ) },
		{ name: 'hostile-range-in-list-filter', path: '/date-filter/' + q( 'year', 'filter[year][from]=2025', 'filter[year][to]=2026' ) },
		{ name: 'hostile-list-in-range-filter', path: '/date-filter/' + q( 'range', 'filter[when][]=2025-01-01', 'filter[when][]=2025-06-30' ) },
		{ name: 'hostile-range-scalar', path: '/date-filter/' + q( 'range', 'filter[when]=2025-01-01' ) },
		{ name: 'hostile-range-array-ends', path: '/date-filter/' + q( 'range', 'filter[when][from][]=2025-01-01', 'filter[when][to][0]=2025-06-30' ) },
		{ name: 'hostile-range-non-dates', path: '/date-filter/' + q( 'range', 'filter[when][from]=yesterday', 'filter[when][to]=2025-02-30' ) },
		{ name: 'hostile-range-datetime', path: '/date-filter/' + q( 'range', 'filter[when][from]=2025-01-01%2000:00:00', 'filter[when][to]=2025-06-30T23:59' ) },
		{ name: 'hostile-range-one-good-end', path: '/date-filter/' + q( 'range', 'filter[when][from]=1%27%20OR%201=1', 'filter[when][to]=2025-06-30' ) },
		{ name: 'hostile-range-extra-keys', path: '/date-filter/' + q( 'range', 'filter[when][from]=2025-01-01', 'filter[when][column]=post_modified', 'filter[when][compare]=!=' ) },
		{
			name: 'hostile-huge-list',
			path: '/date-filter/' + q( 'month', ...Array.from( { length: 300 }, ( _, i ) => `filter[month][]=${ 1000 + i }-01` ), 'filter[month][]=2025-02' ),
		},
	],
	// The meta filter: "city" (events, dropdown on event_city, with labels from the fixture's
	// label filter), "code" (events, checkbox on the protected key _event_code, allowed by name)
	// and, faceted per block, "cityf" (posts, material checkbox and a radio on fixture_city, id
	// "place"; the Northport posts have no material). Hostile cases as for the author filter, plus
	// the meta key itself in the URL.
	'meta-filter': [
		{ name: 'base', path: '/meta-filter/' },
		{ name: 'one', path: '/meta-filter/' + q( 'city', 'filter[city][]=Northport' ) },
		{ name: 'encoded-value', path: '/meta-filter/' + q( 'city', 'filter[city][]=Port%20%26%20Bay' ) },
		{ name: 'two', path: '/meta-filter/' + q( 'city', 'filter[city][]=Eastvale', 'filter[city][]=Port%20%26%20Bay' ) },
		{ name: 'client-indices', path: '/meta-filter/' + q( 'city', 'sort=', 'filter[city][0]=Eastvale' ) },
		{ name: 'page-2', path: '/meta-filter/' + q( 'city', 'filter[city][]=Northport', 'archive-paged=2' ) },
		{ name: 'value-of-a-draft', path: '/meta-filter/' + q( 'city', 'filter[city][]=Hidden' ) },
		{ name: 'value-not-offered', path: '/meta-filter/' + q( 'city', 'filter[city][]=%3Cb%3EBold%3C%2Fb%3E%20town' ) },
		{ name: 'protected-key-allowed', path: '/meta-filter/' + q( 'code', 'filter[code][]=A1' ) },
		{ name: 'faceted', path: '/meta-filter/' + q( 'cityf', 'filter[place][]=Northport' ) },
		{ name: 'faceted-by-material', path: '/meta-filter/' + q( 'cityf', 'taxonomy[material][]=41' ) },
		{ name: 'faceted-with-material', path: '/meta-filter/' + q( 'cityf', 'filter[place][]=Southby', 'taxonomy[material][]=41' ) },
		{ name: 'faceted-unknown-value', path: '/meta-filter/' + q( 'cityf', 'filter[place][]=Westwick' ) },
		// Hostile input.
		{ name: 'hostile-unknown-filter-id', path: '/meta-filter/' + q( 'city', 'filter[town][]=Northport' ) },
		{ name: 'hostile-meta-key', path: '/meta-filter/' + q( 'city', 'filter[event_city][]=Northport' ) },
		{ name: 'hostile-protected-meta-key', path: '/meta-filter/' + q( 'city', 'filter[_event_secret][]=alpha' ) },
		{ name: 'hostile-key-in-value', path: '/meta-filter/' + q( 'city', 'filter[city][key]=_event_secret', 'filter[city][value]=alpha' ) },
		{ name: 'hostile-scalar', path: '/meta-filter/' + q( 'city', 'filter[city]=Northport' ) },
		{ name: 'hostile-nested-array', path: '/meta-filter/' + q( 'city', 'filter[city][0][]=Northport' ) },
		{ name: 'hostile-sql', path: '/meta-filter/' + q( 'city', 'filter[city][]=Northport%27%20OR%20%271%27=%271', 'filter[city][]=%25' ) },
		{ name: 'hostile-too-long', path: '/meta-filter/' + q( 'city', `filter[city][]=${ 'x'.repeat( 201 ) }`, 'filter[city][]=Eastvale' ) },
		{
			name: 'hostile-huge-list',
			path: '/meta-filter/' + q( 'city', ...Array.from( { length: 300 }, ( _, i ) => `filter[city][]=v${ i }` ), 'filter[city][]=Northport' ),
		},
	],
	// Meta filters a block names but may not use: a protected key that is not allowed, a key that
	// is not allowed, a key allowed for events on a posts archive, and entries without a usable
	// key. None is shown, and the URL changes no query.
	'meta-not-allowed': [
		{ name: 'base', path: '/meta-not-allowed/' },
		{
			name: 'values-for-every-block',
			path:
				'/meta-not-allowed/' +
				q( 'secret', 'filter[secret][]=alpha' ) +
				'&' +
				q( 'notes', 'filter[notes][]=Bring%20a%20coat' ).slice( 1 ) +
				'&' +
				q( 'other', 'filter[city][]=Northport' ).slice( 1 ) +
				'&' +
				q( 'nokey', 'filter[city][]=Northport', 'filter[arr][]=Northport' ).slice( 1 ),
		},
	],
	// Taxonomy filters with all three sources in one block ("mix": posts, category and post_tag
	// checkboxes, an author dropdown, a month radio and a fixture_city checkbox, search and sort),
	// and a second archive ("mixb": events, load more, a date range and a city multiselect).
	'mixed-filters': [
		{ name: 'base', path: '/mixed-filters/' },
		{
			name: 'everything',
			path: '/mixed-filters/' + q( 'mix', 'taxonomy[category][]=13', 'sort=title-ASC', 'search=notes', 'filter[author][]=3', 'filter[month][]=2025-02', 'filter[place][]=Northport' ),
		},
		{ name: 'sources-only', path: '/mixed-filters/' + q( 'mix', 'filter[author][]=2', 'filter[place][]=Eastvale', 'archive-paged=2' ) },
		{
			name: 'both-archives',
			path: '/mixed-filters/' + q( 'mix', 'taxonomy[post_tag][]=20', 'filter[month][]=2025-03' ) + '&' + q( 'mixb', 'filter[when][from]=2025-01-01', 'filter[city][]=Eastvale', 'archive-paged=2' ).slice( 1 ),
		},
		{ name: 'hostile-other-archives-ids', path: '/mixed-filters/' + q( 'mix', 'filter[when][from]=2025-01-01', 'filter[city][]=Eastvale' ) },
	],
	'latest-posts': [
		{ name: 'page', path: '/latest-posts/' },
		{ name: 'related', path: '/projects/lighthouse-poster/' },
	],
	'post-picker': [ { name: 'page', path: '/post-picker/' } ],
	// Child theme with a pagination.twig override (instance "ovr").
	override: [
		{ name: 'base', path: '/override-numbered/' },
		{ name: 'page-2', path: '/override-numbered/' + q( 'ovr', 'archive-paged=2' ) },
		{ name: 'page-8-last', path: '/override-numbered/' + q( 'ovr', 'archive-paged=8' ) },
		{ name: 'filtered', path: '/override-numbered/' + q( 'ovr', 'taxonomy[category][0]=12', 'sort=' ) },
	],
};

for ( const [ group, cases ] of Object.entries( groups ) ) {
	test.describe( group, () => {
		for ( const { name, path } of cases ) {
			test( name, async ( { request, baseURL } ) => {
				test.info().annotations.push( { type: 'path', description: path } );
				const rendered = await fetchRendered( request, path );
				expect( blocksSnapshot( rendered.html, baseURL! ) ).toMatchSnapshot( [ group, `${ name }.html` ] );
				expect( recordsSnapshot( rendered, baseURL! ) ).toMatchSnapshot( [ group, `${ name }.json` ] );
			} );
		}
	} );
}
