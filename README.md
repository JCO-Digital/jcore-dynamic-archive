# JCORE Dynamic Archive

A WordPress plugin that adds a filterable, sortable and searchable post archive block, plus a latest/related posts block and a post picker block. Front-end filtering, pagination and "load more" are powered by the [Interactivity API](https://developer.wordpress.org/block-editor/reference-guides/interactivity-api/) and its router, so the archive updates without full page reloads while every state stays linkable through the URL.

Templates are rendered with [Timber](https://timber.github.io/docs/v2/), and themes can override any of them.

## Requirements

- WordPress 7.0 or newer
- PHP 8.2 or newer
- [Timber](https://github.com/timber/timber) 2.x (installed by the theme or site, not bundled with this plugin)

An admin notice is shown if Timber is missing.

## Installation

Install via Composer:

```sh
composer require jcodigital/jcore-dynamic-archive
```

`composer/installers` places the package in the plugins directory. Activate it as usual, or load it from a must-use plugin together with your Composer autoloader.

Updates are delivered through [jcore-update](https://github.com/jco-digital/jcore-update) when that package is available.

## Blocks

### Dynamic Archive (`jcore/dynamic-archive`)

A post archive with optional front-end controls.

**Query**

- Post type selection, or **Inherit settings from query** to follow the current archive (term, author, post type, date, search or blog page).
- Order and order by (date, title, modified, author, ID, menu order).
- Sticky posts: include, exclude or show only sticky posts.
- Hide children (for hierarchical post types).
- Show all languages (Polylang).

**Filters**

- Taxonomy filters per taxonomy, displayed as checkbox, radio, dropdown or multiselect.
- Author filters (see [Author, date and meta filters](#author-date-and-meta-filters)), shown with the same controls after the taxonomy filters.
- Hierarchical filters: child terms stay hidden until their parent is selected, and can use a different filter type than the parents.
- Forced terms: restrict the archive (and its filter) to specific terms.
- Free-text search with a configurable label. If Relevanssi is active, it is used for the search.
- User-selectable sorting by date, title, or any taxonomy of the post type.

**Layout and pagination**

- Columns, masonry grid and posts per page.
- Numbered pagination, or infinite scroll ("load more").

### Latest Posts (`jcore/latest-posts`)

Shows the newest posts of the selected post types, optionally limited to specific terms, with an optional heading, columns, order and sticky post handling. It can also inherit the current archive query.

The **Related Posts (JCORE)** variation shows posts that share terms with the current post. With **backfill** enabled, remaining slots are filled with other recent posts of the same post type.

### Post Picker (`jcore/post-picker`)

Shows a hand-picked set of posts, or the newest posts in one term, with an optional heading and columns.

- **Posts I pick**: search posts of any viewable post type, add them, and put them in order. They are shown in that order. Posts that are not published (or no longer exist) are flagged in the editor and skipped on the front end.
- **Newest posts in a category**: choose a taxonomy and a term, the number of posts and the order (date or title). Posts in child terms are included, and the post the block is shown on is left out.

## Theme integration

### Post teaser (required)

The plugin does not ship a post teaser template. Your theme must provide one, looked up in this order:

| Block           | Templates tried                                                  |
| --------------- | ---------------------------------------------------------------- |
| Dynamic Archive | `dynamic-archive/partials/tease.twig`, then `partials/tease.twig` |
| Latest Posts    | `latest-posts/partials/tease.twig`, then `partials/tease.twig`    |
| Post Picker     | `post-picker/partials/tease.twig`, then `partials/tease.twig`     |

The template receives `post` (a Timber post) and `nr` (the 1-based loop index).

### Overriding templates

The plugin's `templates/` directory is registered as a Timber location after the theme's own locations. To override a template, place a file with the same relative path in your theme's Timber views directory, e.g. `dynamic-archive/partials/filters/filter-checkbox.twig`.

Pagination and "load more" can also be overridden via `dynamic-archive/overrides/partials/pagination.twig` and `dynamic-archive/overrides/partials/load-more.twig`.

Overridden templates must escape any block attribute they print (e.g. `{{ attributes.searchLabel|e }}`).

### URL parameters

The archive state lives in the query string, prefixed per block instance as `dynamic-archive-{instanceId}-`:

| Parameter                               | Example                                         |
| --------------------------------------- | ----------------------------------------------- |
| `…-taxonomy[{taxonomy}][]`              | `dynamic-archive-3-taxonomy[category][]=12`     |
| `…-sort`                                | `dynamic-archive-3-sort=title-ASC`, `tax:category-DESC` |
| `…-search`                              | `dynamic-archive-3-search=hello`                |
| `…-archive-paged`                       | `dynamic-archive-3-archive-paged=2`             |
| `…-filter[{filter id}][]`               | `dynamic-archive-3-filter[author][0]=3`         |
| `…-filter[{filter id}][from]`, `[to]`   | `dynamic-archive-3-filter[when][from]=2025-01-01` |

Taxonomy filters use term IDs by default. Switch to slugs with the `jcore_dynamic_archive_taxonomy_field_type` filter, and change the prefix with `jcore_dynamic_archive_param_prefix`.

### Author, date and meta filters

Filters other than taxonomy filters live in the block's `filters` attribute (an array, empty by
default), one entry per filter, in the order they are shown after the taxonomy filters.

```json
[
	{ "id": "author", "source": "author", "control": "checkbox", "label": "Organiser" },
	{ "id": "month", "source": "date", "granularity": "month", "control": "dropdown" },
	{ "id": "when", "source": "date", "control": "range", "label": "When" },
	{ "id": "city", "source": "meta", "key": "event_city", "control": "dropdown", "label": "City" }
]
```

| Key | Meaning |
| --- | --- |
| `id` | Names the filter in the URL. Letters, digits, `-` and `_`, at most 64 characters, unique within the block (an id that a taxonomy filter of the block or an earlier entry uses is ignored). The editor generates it once and never changes it, because shared links contain it. |
| `source` | The filter source: `author`, `date`, `meta`, or one a theme registers (see [Registries](#registries)). |
| `control` | A control the source supports: `checkbox`, `radio`, `dropdown`, `multiselect`, `range` (date filters only) or a registered one. Another value falls back to the source's first control. |
| `label` | The heading shown above the filter. Optional; the source's name by default. |
| `granularity` | Date filters with a list control: `year` (default) or `month`. |
| `key` | Meta filters: the custom field (post meta key). It must also be allowed with `jcore_dynamic_archive_filterable_meta_keys`. |

In the editor, the block's **Filters** panel lists these entries under **More filters**: pick a
source and press **Add filter**, then set the label and the filter type (for a date filter also
whether it shows years, months or a date range, for a meta filter its key), move an entry up or
down, or remove it. The panel writes the `filters` attribute; the id it shows next to the source is
the one in the URL.

The values are in `dynamic-archive-{instanceId}-filter[{filter id}][]`, next to the taxonomy
parameter, which does not change. The URL names only filter ids the block was configured with,
never a field, column or meta key: a request that names an id the block does not have is ignored,
and so is a value of the wrong shape (a scalar where a list is expected, a nested array, a named
key, a value the source cannot have). At most 50 values per filter are read. A range takes the
two named ends `[from]` and `[to]` instead of a list, each a real date as `YYYY-MM-DD`; anything
else in it is ignored. The front end percent-encodes the values of this parameter.

| Source | Offers | Filters by | URL values |
| --- | --- | --- | --- |
| `author` | The users with published posts of the block's post type, by display name | `author__in` | User ids: `filter[author][0]=3` |
| `date` (`year`, `month`) | The years or months with published posts of the post type, newest first; months are labelled in the site language (`February 2025`) | `date_query` on `post_date`, any of the chosen years or months | `filter[year][0]=2025`, `filter[month][0]=2025-02` |
| `date` with a range control | Two date inputs (`From`, `To`), limited to the dates of the first and the last post | `date_query` on `post_date`, both ends inclusive (the `to` day counts in full); either end may be empty | `filter[when][from]=2025-01-01&filter[when][to]=2025-06-30` |
| `meta` | The distinct non-empty values of the key among the published posts of the post type, sorted by value, at most 100 (`jcore_dynamic_archive_meta_filter_max_options`); labels through `jcore_dynamic_archive_meta_value_label` | `meta_query` with `IN` on the key | Stored values, percent-encoded: `filter[city][0]=Port%20%26%20Bay` |

A meta filter works only when its key is allowed for the post type:

```php
add_filter( 'jcore_dynamic_archive_filterable_meta_keys', function ( array $keys, string $post_type ) {
	return 'event' === $post_type ? array_merge( $keys, array( 'event_city' ) ) : $keys;
}, 10, 2 );
```

There is no default and no wildcard. A key that is not listed, a protected key (one that starts
with `_`) that is not listed by name, or an entry without a key is not shown and leaves the query
alone. Values that are serialized, longer than 200 characters or that WordPress's text sanitizing
would change (HTML, line breaks) are not offered, because they could not come back from the URL
unchanged. A field plugin that stores a choice key and keeps its label elsewhere (an ACF select,
for example) returns the label from `jcore_dynamic_archive_meta_value_label`.

Meta filters are slow on large sites: listing the values reads the postmeta table for every post
of the post type, and `meta_query` joins it into the archive query. The plugin caches the list (as
below), caps it at the first 100 values (a filterable limit), and invalidates it when a value of an
allowed key is added, changed or deleted, so a page view does not query the postmeta table for
the options while the cache holds. Keep meta filters to keys with few distinct values, and use a
taxonomy for anything that grows.

In faceted mode (`jcore_dynamic_archive_taxonomies_filter_query_aware`) these filters narrow and
are narrowed like taxonomy filters: each offers only the values of the posts that match the other
filters, plus its own active values. An inheriting block takes them from the `filters` key of the
`jcore_dynamic_archive_taxonomies_inherit` filter's return value.

The options are cached: what a post type has in a transient (or the object cache when the site
has a persistent one) for a day (`jcore_dynamic_archive_filter_options_cache_ttl`), invalidated
whenever a post of a public or admin-editable post type is saved or deleted, a user's profile
changes, or a value of an allowed meta key is added, changed or deleted; what the posts of one faceted query have only in the object
cache, keyed by the query and core's `posts` last-changed time. In faceted mode each filter still
runs one query for the matching post ids per page view, as taxonomy filters do.

The filters use the plugin's control templates: their template data (`taxonomies_filter`, and
`terms` in the Interactivity context) has the shape of a taxonomy, with the filter id as `name`
and each option as a term (`id` and `slug` hold the value, HTML-escaped; `name` the label; `value`
the raw value), plus `param` (`filter`) and `source`. The front end writes a control's value to
the parameter its entry names. A theme that overrides `filters.twig`, `filter-content.twig` or a
control template keeps showing these filters as long as its copy prints `term.type`, the term
value and the label the way the plugin's templates do; a copy that hard-codes taxonomy markup
simply does not get the new sources in that control. The range control is drawn by its own
template, `partials/filters/filter-range.twig`, found the same way as the others: a theme whose
`filter-content.twig` predates it still shows it if its copy includes control templates by
`term.filterType` as the plugin's does, and shows nothing for a range filter otherwise. A custom
range template marks its two inputs with `data-range-end="from"` and `"to"` inside an element
with `data-range`, and binds `actions.filterChange` on them; the front end reads both ends from
there.

## Hooks

### PHP filters

| Filter | Purpose |
| --- | --- |
| `jcore_dynamic_archive_args` | Final `WP_Query` args of the archive. |
| `jcore_dynamic_archive_tax_query` | Query args after taxonomy filters are applied. |
| `jcore_dynamic_archive_tax_query_relation` | Relation between forced term groups (default `OR`). |
| `jcore_dynamic_archive_handle_taxonomy_sorting` | Query args when sorting by taxonomy. |
| `jcore_dynamic_archive_inherited_query_args` | Args inherited from the current main query. |
| `jcore_dynamic_archive_inherit_sticky` | Apply sticky settings when inheriting the query (default `false`). |
| `jcore_dynamic_archive_taxonomies_inherit` | Taxonomy filter configuration used when the block inherits the query. |
| `jcore_dynamic_archive_taxonomies_filter` | The filter data (taxonomies and terms) passed to the templates. |
| `jcore_dynamic_archive_taxonomies_filter_query_aware` | Only show terms that match posts in the current result (faceted filters, default `false`). |
| `jcore_dynamic_archive_facet_term_query_args` | Query args used to find applicable terms for faceted filters. |
| `jcore_dynamic_archive_use_post_type_term_usage` | Only show terms used by the selected post type (cached, default `false`). |
| `jcore_dynamic_archive_term_post_type_usage_cache_ttl` | Cache TTL for the term usage lookup (default one day). |
| `jcore_dynamic_archive_term_post_type_usage_post_statuses` | Post statuses counted in the term usage lookup. |
| `jcore_dynamic_archive_taxonomy_field_type` | `id` or `slug` for taxonomy URL parameters. |
| `jcore_dynamic_archive_param_prefix` | URL parameter prefix per block instance. |
| `jcore_dynamic_archive_infinite_scroll_max_pages` | Highest page reachable with "load more" (default `50`). |
| `jcore_dynamic_archive_interactivity_context` | Interactivity API context of the block. |
| `jcore_dynamic_archive_interactivity_state` | Global Interactivity API state. |
| `jcore_latest_posts_args` | `WP_Query` args of the Latest Posts block (also applied to the backfill query). |
| `jcore_post_picker_args` | `WP_Query` args of the Post Picker block. |
| `jcore_dynamic_archive_rendering_engine` | The engine that renders a block (default the Timber engine); receives the engine and the block name. |
| `jcore_dynamic_archive_filter_options` | The options of an author, date or meta filter: `( array $options /* label by value */, string $source, string $filter_id, string $post_type, array $settings )`. Labels are plain text. |
| `jcore_dynamic_archive_filter_options_cache_ttl` | Cache TTL of those options: `( int $ttl /* DAY_IN_SECONDS */, string $source, string $post_type )`. |
| `jcore_dynamic_archive_facet_filter_query_args` | Query args that find the posts whose values an author, date or meta filter offers in faceted mode: `( array $args, string $filter_id, string $source, array $attributes )`. |
| `jcore_dynamic_archive_filterable_meta_keys` | The meta keys meta filters may use: `( array $keys /* default [] */, string $post_type, array $attributes )`. `$attributes` is empty when the plugin checks whether a changed meta value affects any filter. |
| `jcore_dynamic_archive_meta_value_label` | The label of a meta filter option: `( string $label /* the stored value */, string $value, string $meta_key, string $post_type )`. |
| `jcore_dynamic_archive_meta_filter_max_options` | The most options a meta filter offers: `( int $max /* 100, at most 1000 */, string $meta_key, string $post_type )`. |

Example: enable faceted filters for all archives.

```php
add_filter( 'jcore_dynamic_archive_taxonomies_filter_query_aware', '__return_true' );
```

### JavaScript filters (block editor)

| Filter | Purpose |
| --- | --- |
| `dynamicArchive.forbiddenPostTypes` | Post types hidden from the post type selector (default `['attachment']`). |
| `jcore.latestPosts.showPostTypes` | Post types offered in the Latest Posts block. |
| `jcore.latestPosts.taxonomies` | Taxonomies offered for term selection in the Latest Posts block. |
| `jcore.latestPosts.maxSelected` | Maximum number of selectable post types (default `-1`, unlimited). |
| `jcore.latestPosts.maxItems` | Maximum value for posts per page (default `25`). |
| `jcore.postPicker.postTypes` | Post type slugs searched by the Post Picker (default: all viewable post types). |
| `jcore.postPicker.taxonomies` | Taxonomies offered in the Post Picker's term mode. |
| `jcore.postPicker.maxItems` | Maximum number of posts in the Post Picker's term mode (default `25`). |

### Registries

The action `jcore_dynamic_archive_register` fires once, on `init` (priority 20), with the plugin's
`Jcore\DynamicArchive\Registry`. Its registries hold what the archive builds on:

| Registry | Holds | Built in |
| --- | --- | --- |
| `$registry->filter_sources()` | `Filters\Filter_Source` objects: what a filter filters by. `sanitize()` reads the request value, `apply()` narrows the `WP_Query` args, `options()` builds the template data (it gets the query without the filter's own values, for faceted options). | `taxonomy`, `author`, `date` |
| `$registry->controls()` | `Filters\Filter_Control( id, label, mode, template )`: how a filter is shown. `mode` is `toggle`, `single`, `set` or `range`; the front end applies values in that mode, so a control needs no JavaScript of its own. | `checkbox`, `radio`, `dropdown`, `multiselect`, `range` |
| `$registry->sort()` | `Sort\Sort_Option( id, label, apply )`: a value of the sort parameter, its label, and a function that takes the `WP_Query` args and returns them sorted. | `date-DESC`, `date-ASC`, `title-ASC`, `title-DESC`; `tax:{taxonomy}-ASC` and `-DESC` are generated for the post type's taxonomies |

The block editor lists the registered controls in the filter type selectors and the registered sort
options (after the plugin's own, before the taxonomy options) in the sort settings; the plugin prints
them before the editor script as `window.jcoreDynamicArchiveRegistry`. Labels may be a closure, so
they are translated when they are shown.

A control's template is rendered once per term with `term` and `taxonomy`, like the checkbox
template. It marks its element with `data-taxonomy`, `data-term` and `data-filter-type="{id}"` and
binds `actions.filterChange`. A template path that starts with `dynamic-archive/` is also looked up
without that prefix, as the plugin's own are. The plugin's own controls can get another template
this way, but keep their mode.

```php
use Jcore\DynamicArchive\Registry;
use Jcore\DynamicArchive\Filters\Filter_Control;
use Jcore\DynamicArchive\Sort\Sort_Option;

add_action( 'jcore_dynamic_archive_register', function ( Registry $registry ) {
	$registry->controls()->register(
		new Filter_Control( id: 'pills', label: 'Pills', mode: 'toggle', template: 'dynamic-archive/partials/filters/filter-pills.twig' )
	);
	$registry->sort()->register(
		new Sort_Option(
			id: 'event_date-ASC',
			label: fn() => __( 'Event date ↑', 'my-theme' ),
			apply: fn( array $args ) => array_merge( $args, array( 'meta_key' => 'event_date', 'orderby' => 'meta_value', 'order' => 'ASC' ) ),
		)
	);
} );
```

```twig
{# views/dynamic-archive/partials/filters/filter-pills.twig #}
<button
	type="button"
	data-wp-on-async--click="actions.filterChange"
	data-taxonomy="{{ term.type }}"
	data-term="{{ attribute(term, taxonomy_field_type) }}"
	data-filter-type="{{ term.filterType }}"
	data-is-child="{{ term.isChild }}"
>{{ term.name }}</button>
```

### Interactivity API store (front end)

The archive's store is `jcore/dynamic-archive`. Besides the actions the plugin's templates bind
to, two low-level actions give a theme's own controls a supported entry point. Call them from
your own store, from an element inside the archive, so the archive's context is in scope:

| Action | What it does |
| --- | --- |
| `applyFilter( { name, value, mode?, type?, param? } )` | Applies one value to the filter `name` (a taxonomy) and navigates. `mode` is `toggle`, `single` (with the parent/child rule of hierarchical taxonomies), `set` or `range`; or give `type`, a control type whose mode applies. The page is kept with "load more" and reset otherwise, as for the plugin's own controls. |
| `navigateWith( params )` | Navigates with some of the block's URL parameters set, by short name (`taxonomy`, `sort`, `search`, `archive-paged`, …). Values replace the current ones; `undefined` or `[]` removes a parameter. Everything else in the URL, the page included, stays. |

`state.isLoading` is true while a navigation of the archive in scope runs. `archive.twig` binds the
`is-loading` class to it. The actions still set `context.isLoading` and `context.isPrefetching`, so
templates bound to those keep working; on WordPress 7.2 and later `state.isLoading` also follows the
router's own report (`state.navigating` and `state.initiator` of `core/router`), which stays true
until the last of several quick navigations has loaded.

```js
import { getElement, store } from '@wordpress/interactivity';

const archive = store( 'jcore/dynamic-archive' );

store( 'my-theme/chips', {
	actions: {
		*choose() {
			const { ref } = getElement();
			yield archive.actions.applyFilter( {
				name: ref.dataset.taxonomy,
				value: ref.dataset.term,
				mode: 'single',
			} );
		},
	},
} );
```

## Development

Requirements: Node 22+ and [pnpm](https://pnpm.io/) 10, [Composer](https://getcomposer.org/), and [WP-CLI](https://wp-cli.org/) for the translation scripts.

```sh
pnpm install
composer install
pnpm build
```

| Command | What it does |
| --- | --- |
| `pnpm build` | Build the blocks from `src/` into `build/` (with `build/blocks-manifest.php`). |
| `pnpm start` | Same, in watch mode. |
| `pnpm check` | Everything CI lints: ESLint, the TypeScript type check, Stylelint and PHPCS. |
| `pnpm typecheck` | Type-check the front-end module (`view.ts` and `view/`, TypeScript). |
| `pnpm test:unit` | Jest unit tests of the front-end modules (inline snapshots). |
| `pnpm lint:js` / `lint:css` / `lint:php` | One linter at a time. |
| `pnpm format` | Format `src/` with `wp-scripts format`. |
| `composer lint:fix` | Fix what PHPCBF can fix. |
| `pnpm i18n` | Regenerate the POT, the MO files and the JS translation JSON from the committed `.po` files. |
| `pnpm playground` | Serve the fixture site in WordPress Playground (see [tests/README.md](tests/README.md)). |
| `pnpm test` | Run the Playwright suite on WordPress 7.0, 7.1 and 7.2. |

A `Makefile` wraps the same scripts (`make ci` is the entry point the shared publish workflow calls).

Layout:

```
jcore-dynamic-archive.php   Plugin header, constants, autoloader, bootstrap
includes/                   Plugin and Blocks classes; config/, request/, query/, filters/
                            and render/ hold the archive's parts, compat/ the 1.x functions
uninstall.php               Removes the term usage cache when the plugin is deleted
src/<block>/, src/shared/   Block sources, built by @wordpress/scripts; the archive's
                            front end is TypeScript (src/dynamic-archive/view.ts, view/)
templates/                  Twig templates, registered as a Timber location
languages/                  .po sources; .pot, .mo and .json are generated
tests/                      Playwright suite and the Playground fixture site
```

Don't edit files under `build/`; they are generated from `src/` and not committed.

### Releasing

Pushing to `main` runs `.github/workflows/release.yml`: the check job (composer validate, lint, build, Plugin Check on the tree minus `.distignore`, also on pull requests), then [foonver](https://github.com/foonly/foonver) bumps the version from the Conventional Commits since the last tag and writes the changelog into `readme.txt`, and the shared publish workflow in jcore-update builds the zip, registers the release with `update.jcore.fi` and pushes to the Composer dist repository. Pull requests also run the Playwright matrix (`.github/workflows/tests.yml`).

Every commit that reaches `main` produces a release, so work on branches and merge through pull requests. `.distignore` is the single list of what does not ship.

## Changelog

See the `== Changelog ==` section of [readme.txt](readme.txt); [CHANGELOG.md](CHANGELOG.md) keeps the older history up to 1.0.8.

## License

GPL-2.0-only. See [LICENSE](LICENSE).
