# JCORE Dynamic Archive

A WordPress plugin that adds a filterable, sortable and searchable post archive block, plus a latest/related posts block and a post picker block. Front-end filtering, pagination and "load more" are powered by the [Interactivity API](https://developer.wordpress.org/block-editor/reference-guides/interactivity-api/) and its router, so the archive updates without full page reloads while every state stays linkable through the URL.

Templates are rendered with [Timber](https://timber.github.io/docs/v2/), and themes can override any of them.

## Requirements

- WordPress 7.0 or newer
- PHP 8.2 or newer
- [Timber](https://github.com/timber/timber) 2.x (installed by the theme or site, not bundled with this plugin)

An admin notice is shown if Timber is missing. Without Timber the blocks render nothing on the
front end (the rest of the page is unaffected), and their editor preview says that the block needs
Timber.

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

- Taxonomy filters per taxonomy, displayed as checkbox, radio, dropdown or multiselect. A taxonomy that is not publicly queryable is used only where the block is set up with it (as a filter, as forced or selected terms, or as one of its sort options); a value in the URL cannot bring one in. A theme can refuse or allow a taxonomy with `jcore_dynamic_archive_filterable_taxonomy`.
- Author filters (see [Author, date and meta filters](#author-date-and-meta-filters)), shown with the same controls after the taxonomy filters.
- Hierarchical filters: child terms stay hidden until their parent is selected, and can use a different filter type than the parents. A selected child narrows the list to that child, also where posts carry both the parent and the child.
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

### Editor preview

All three blocks show their front-end markup in the editor, rendered by the [preview
route](#preview-route) with the same code and the same hooks as the front end. The last preview
stays on screen (dimmed) while the next one loads, changes are sent after a short pause, a
newer request always wins over a slower older one, and a failed request shows a notice above the
last preview.

The Dynamic Archive preview is live: its filters, sort, search, page links and "load more" work.
What they choose is a preview state of the editor only. It never changes the block's settings or
the post, is not saved, and **Reset the preview** (shown after a change) goes back to the start.
Links in the preview never leave the editor. The preview handles the same `data-*` attributes and
bound actions as the front end (`actions.filterChange`, `sortChange`, `searchInputChange`,
`pageChange`, `toggleMultiselect`, `searchMultiselect`, `labelKeyDown`), so a theme's own controls
work in it when they use those. What it cannot run: a theme's own Interactivity API store (its
actions do nothing in the preview; `applyFilter` and `navigateWith` included), prefetching, and
hooks that read the main query (`is_page()`, `get_queried_object()`): during the preview the main
query is the REST request.

In a template (the site editor), the preview stands in for the page the template renders: a
singular template is shown as a singular page without a post; an archive template inherits a
query that fits it: `archive-{post type}` that post type, `category-{slug}`, `tag-{slug}` and
`taxonomy-{taxonomy}-{slug}` that term (and the template for all terms of a taxonomy its post
types), and any other archive template (index, home, search, author, date) posts.

## Theme integration

### Post teaser (required)

The plugin does not ship a post teaser template. Your theme must provide one, looked up in this order:

| Block           | Templates tried                                                  |
| --------------- | ---------------------------------------------------------------- |
| Dynamic Archive | `dynamic-archive/partials/tease.twig`, then `partials/tease.twig` |
| Latest Posts    | `latest-posts/partials/tease.twig`, then `partials/tease.twig`    |
| Post Picker     | `post-picker/partials/tease.twig`, then `partials/tease.twig`     |

The template receives `post` (a Timber post) and `nr` (the post's 1-based position in the list; after "load more" it continues from the posts already shown).

### Overriding templates

The plugin's `templates/` directory is registered as a Timber location after the theme's own locations. To override a template, place a file with the same relative path in your theme's Timber views directory, e.g. `dynamic-archive/partials/filters/filter-checkbox.twig`.

Pagination and "load more" can also be overridden via `dynamic-archive/overrides/partials/pagination.twig` and `dynamic-archive/overrides/partials/load-more.twig`.

Overridden templates must escape any block attribute they print (e.g. `{{ attributes.searchLabel|e }}`).

Limits of an override:

- A copy is not updated with the plugin. Since 1.2 the filter group element in `partials/filters.twig` carries `data-wp-key="filter-{{ taxonomy.name }}"`, which keeps a group that faceted mode hides and shows again from taking over the checked state of the clicked control. A copy without it still works, but keeps that glitch.
- Keep the `data-wp-*` directives and the `data-taxonomy`, `data-term`, `data-filter-type`, `data-is-child` attributes of the plugin's copy: the front end and the editor preview find the controls by them.
- The Interactivity API context and state are built in PHP (see the `jcore_dynamic_archive_interactivity_*` filters), not in the templates, so an override cannot change them.
- "Load more" appends the next page to the posts shown (see [URL parameters](#url-parameters)). It finds them in the element with the class `wp-block-jcore-dynamic-archive-posts__inner` inside the router region `dynamic-archive-{instanceId}`. An `archive.twig` override without either navigates to the full list instead, as before 1.2. An override that passes `nr` to the teaser should pass `posts_offset + loop.index` as the plugin's copy does, or the numbers restart at 1 on every loaded page.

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
| `…-archive-only-page`                   | `dynamic-archive-3-archive-paged=4&dynamic-archive-3-archive-only-page=1` |

`…-archive-only-page=1` is what "load more" fetches: the server renders the posts of the page in
`…-archive-paged` alone, and the front end puts the posts it already shows in front of them. The
address bar, the history and every link keep the URL without it, so a reload or a shared link still
gets every page up to that one from the server. Only blocks with "load more" read it, and only from
page 2 on. Where the page cannot be appended (with sticky posts included, when the order of the
sticky posts on top would change; past the last page; on a page capped by
`jcore_dynamic_archive_infinite_scroll_max_pages`), the server renders the full list as for the URL
without it, and `jcore_dynamic_archive_args` runs once more for that list.

The list a visitor sees with "load more" comes from several queries, so they must all order the
posts the same way. Posts with the same value in the sort field (one publish time, as imported posts
often have, or one title) have no order of their own, and the database may list them differently
from one query to the next. The queries of a "load more" block therefore end their `ORDER BY` with
the post id, in the direction of the sort (newest first: highest id first among posts of one publish
time). The args in `jcore_dynamic_archive_args` do not change; a query that suppresses filters, or
whose `ORDER BY` another plugin replaces after the plugin's `posts_clauses` callback, keeps the
database's order.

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

Every hook keeps the name and arguments it had in 1.1; 1.2 only adds hooks. The editor preview
runs the same hooks as the front end. `$attributes` is the block's attribute array and
`$all_filters` the active taxonomy filters (term ids or slugs by taxonomy).

| Filter | Arguments | Purpose |
| --- | --- | --- |
| `jcore_dynamic_archive_args` | `( array $args, array $attributes )` | Final `WP_Query` args of the archive (also applied to the faceted queries). |
| `jcore_dynamic_archive_tax_query` | `( array $args, array $attributes, array $all_filters )` | Query args after taxonomy filters are applied. |
| `jcore_dynamic_archive_tax_query_relation` | `( string $relation /* 'OR' */, array $args, array $attributes, array $all_filters )` | Relation between forced term groups. |
| `jcore_dynamic_archive_handle_taxonomy_sorting` | `( array $args, array $attributes )` | Query args when sorting by taxonomy. |
| `jcore_dynamic_archive_inherited_query_args` | `( array $args )` | Args inherited from the current main query (or, in the preview, from the page context). |
| `jcore_dynamic_archive_inherit_sticky` | `( bool $apply /* false */ )` | Apply sticky settings when inheriting the query. |
| `jcore_dynamic_archive_taxonomies_inherit` | `( array $overrides /* [] */, array $attributes )` | Taxonomy filter configuration (and, since 1.2, a `filters` key) used when the block inherits the query. |
| `jcore_dynamic_archive_taxonomies_filter` | `( array $taxonomies, array $attributes, array $all_filters )` | The filter data (taxonomies and terms) passed to the templates. |
| `jcore_dynamic_archive_taxonomies_filter_query_aware` | `( bool $aware /* false */, array $attributes, array $all_filters )` | Only show terms that match posts in the current result (faceted filters). |
| `jcore_dynamic_archive_facet_term_query_args` | `( array $args, string $taxonomy, array $attributes )` | Query args used to find applicable terms for faceted filters. |
| `jcore_dynamic_archive_use_post_type_term_usage` | `( bool $use /* false */, string $taxonomy, string $post_type, array $attributes, array $all_filters )` | Only show terms used by the selected post type (cached). |
| `jcore_dynamic_archive_term_post_type_usage_cache_ttl` | `( int $ttl /* DAY_IN_SECONDS */, string $taxonomy, string $post_type )` | Cache TTL for the term usage lookup. |
| `jcore_dynamic_archive_term_post_type_usage_post_statuses` | `( array $statuses /* public statuses */, string $taxonomy, string $post_type )` | Post statuses counted in the term usage lookup. |
| `jcore_dynamic_archive_filterable_taxonomy` | `( bool $allowed, string $taxonomy, array $attributes )` | Whether the blocks may list, filter, force or sort by a taxonomy. `$allowed` is true for a publicly queryable taxonomy and for one the block is set up with: as a filter, as forced or selected terms, or as one of its sort options. A taxonomy that is not publicly queryable and that only the URL names (a `tax:` sort value the block does not offer) is not allowed. Return false to keep a taxonomy out of the blocks, or true to allow one. `$attributes` is empty where the block is not known. |
| `jcore_dynamic_archive_taxonomy_field_type` | `( string $type /* 'id' */, array $attributes )` | `id` or `slug` for taxonomy URL parameters. |
| `jcore_dynamic_archive_param_prefix` | `( string $prefix, string $instance_id, array $attributes )` | URL parameter prefix per block instance (`dynamic-archive-{instanceId}` by default). |
| `jcore_dynamic_archive_infinite_scroll_max_pages` | `( int $max /* 50 */, array $attributes )` | Highest page reachable with "load more". |
| `jcore_dynamic_archive_interactivity_context` | `( array $context, array $attributes )` | Interactivity API context of the block. |
| `jcore_dynamic_archive_interactivity_state` | `( array $state /* [ 'prefix' => … ] */ )` | Global Interactivity API state. |
| `jcore_dynamic_archive_full_terms_context` | `( bool $full /* false */, array $attributes )` | Send the full filter options in `context.terms` (every key the templates receive). By default the context carries only what the store reads (see [Interactivity API store](#interactivity-api-store-front-end)). |
| `jcore_dynamic_archive_twig_cache` | `( bool $enabled /* true */ )` | Turn on Twig's compile cache for the site (see [Twig compile cache](#twig-compile-cache)). |
| `jcore_dynamic_archive_output_cache` | `( bool $enabled /* true */, array $attributes )` | Cache the archive block's rendered template in the object cache. Return false if the theme's teaser shows anything per visitor (see [Output cache](#output-cache)). |
| `jcore_dynamic_archive_output_cache_ttl` | `( int $seconds /* HOUR_IN_SECONDS */, array $attributes )` | How long a rendered block stays in the output cache; 0 keeps it until the object cache drops it. |
| `jcore_latest_posts_args` | `( array $args, array $attributes )` | `WP_Query` args of the Latest Posts block (also applied to the backfill query). |
| `jcore_post_picker_args` | `( array $args, array $attributes )` | `WP_Query` args of the Post Picker block. |
| `jcore_dynamic_archive_rendering_engine` | `( Rendering_Engine $engine /* Twig_Engine */, string $block_name )` | The engine that renders a block. Anything but a `Render\Rendering_Engine` is ignored. |
| `jcore_dynamic_archive_filter_options` | `( array $options /* label by value */, string $source, string $filter_id, string $post_type, array $settings )` | The options of an author, date or meta filter. Labels are plain text. |
| `jcore_dynamic_archive_filter_options_cache_ttl` | `( int $ttl /* DAY_IN_SECONDS */, string $source, string $post_type )` | Cache TTL of those options. |
| `jcore_dynamic_archive_facet_filter_query_args` | `( array $args, string $filter_id, string $source, array $attributes )` | Query args that find the posts whose values an author, date or meta filter offers in faceted mode. |
| `jcore_dynamic_archive_filterable_meta_keys` | `( array $keys /* [] */, string $post_type, array $attributes )` | The meta keys meta filters may use. `$attributes` is empty when the plugin checks whether a changed meta value affects any filter. |
| `jcore_dynamic_archive_meta_value_label` | `( string $label /* the stored value */, string $value, string $meta_key, string $post_type )` | The label of a meta filter option. |
| `jcore_dynamic_archive_meta_filter_max_options` | `( int $max /* 100, at most 1000 */, string $meta_key, string $post_type )` | The most options a meta filter offers. |

| Action | Arguments | Purpose |
| --- | --- | --- |
| `jcore_dynamic_archive_register` | `( Registry $registry )` | Register filter sources, controls and sort options (see [Registries](#registries)). |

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
| `$registry->filter_sources()` | `Filters\Filter_Source` objects: what a filter filters by. `sanitize()` reads the request value, `apply()` narrows the `WP_Query` args, `options()` builds the template data (it gets the query without the filter's own values, for faceted options). | `taxonomy`, `author`, `date`, `meta` |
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

`context.terms` holds the block's filter options, trimmed to what the store reads: per
filter `param`, `hierarchical`, `filterType` and `filterTypeChild`, and per term `id`, `slug` and
`isChild`. The templates still receive every key in `taxonomies_filter`. A theme whose own store
reads more of `context.terms` (names, labels, `active`, `parent`, …) turns the full copy back on:

```php
add_filter( 'jcore_dynamic_archive_full_terms_context', '__return_true' );
```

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

### Twig compile cache

The plugin turns on Twig's compile cache (`cache` in `timber/twig/environment/options`), so Twig
does not parse and compile every template on every request; that was about half of the time the
archive spent in Twig. It caches compiled templates only, never rendered output or data, in
Timber's own folder (`cache/twig` under Timber's directory), which a deploy that replaces
`vendor/` clears. Timber has one Twig environment, so the theme's templates are cached too.

Twig checks templates for changes only when `WP_DEBUG` is on; otherwise an edited template shows
after the cache is cleared (`( new Timber\Loader() )->clear_cache_twig()`) or the folder is
replaced. A site that sets `cache` itself through `timber/twig/environment/options` is left alone
(the plugin's callback runs at priority 5), and `add_filter( 'jcore_dynamic_archive_twig_cache',
'__return_false' )` keeps Timber's default of no cache.

### Output cache

With a persistent object cache (Redis, Memcached), the archive block keeps its rendered template
and serves it again to the next visitor who asks for the same thing. It is on by default; a theme
whose teaser shows anything per visitor turns it off (see below):

```php
add_filter( 'jcore_dynamic_archive_output_cache', '__return_false' );
```

A hit skips only the template run: about 55–60% of the block's server time on the test site, the
teaser's own term, meta and author lookups included. The posts query, the filter options, every
`jcore_dynamic_archive_*` hook and the Interactivity API state still run on every request, and the
directives are processed afterwards. Timber's `timber/output` and `timber/compile/*` hooks do not
run on a hit.

The key is the template plus everything passed to it (the posts, the filter options and state,
the links), the times WordPress last changed posts and their meta, terms, users and comments,
the sticky posts, the locale, the theme and its version, and the plugin version. Editing a post,
its terms or meta, or an author shows at once. Nothing is cached for logged-in users, in previews,
or when a listed post has a password. Entries expire after an hour
(`jcore_dynamic_archive_output_cache_ttl`). Without a persistent object cache it only lasts the
request and saves nothing (it costs a JSON encode of the template data per block, well under a
millisecond).

**Turn it off if the theme personalizes the teaser** (`tease.twig`, or the archive templates):
anything that a template takes from the visitor rather than from the posts, such as a nonce, a
cookie, the visitor's country or currency, a "saved" or "read" flag, a relative time ("3 minutes
ago") or a random pick. The key cannot see those, so one visitor's version would be served to
others. The same goes for data a template reads that WordPress does not track as a post, term,
user or comment change (an options page, an external API): it shows after the entry expires, or
turn the cache off. The filter gets the block attributes, so a site can turn the cache off for
some archives only.

## Preview route

`POST /wp-json/jcore-dynamic-archive/v1/preview` renders one block for the editor preview, through
the same view classes, templates and hooks as the front end. It is meant for the plugin's own
editor; its shape may change in a minor release.

| Parameter | Type | Meaning |
| --- | --- | --- |
| `block` | string, required | `jcore/dynamic-archive`, `jcore/latest-posts` or `jcore/post-picker`. |
| `attributes` | object | The block attributes, checked against the attributes the block type registers: an unknown attribute or a value of the wrong type is refused. A post type that is registered but not public is refused. |
| `state` | object | The filter state, as `Request_State::from_array()` reads it: `taxonomy` (lists of term ids or slugs by taxonomy), `filter` (lists, or `from` and `to`, by filter id), `sort`, `search`, `order`, `orderby`, `page`. |
| `context` | object | The page the block is on: `post_id`, `singular`, `url` (http or https), and `inherited`, the query an inheriting block takes over. `inherited` takes only `post_type` (public post types), `tax_query` (at most 10 clauses of `taxonomy`, `field` and `terms`, publicly queryable taxonomies only), `author`, `s`, `year`, `monthnum` and `day`; anything else, such as `post_status`, `post__in`, `meta_query`, `fields` or `suppress_filters`, is refused. |

- **Permissions**: the user must be able to `edit_posts`, and `edit_post` the post when `context.post_id` is sent. A visitor gets 401, a user without the capability 403.
- **What it shows**: what an anonymous visitor would see. The queries list published posts only, and a password-protected post shows its password form, whatever the user may read.
- **Response**: `{ "html": "…", "state": { … } }`, the block's markup and the Interactivity API state it set, with `Cache-Control: no-store, private`. Without Timber the route answers 503 with a message the editor shows.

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
| `pnpm i18n` | Regenerate the POT, the MO files and the JS translation JSON from the committed `.po` files. The POT includes the texts of the Twig templates (see below). |
| `pnpm bootstrap` | Install everything, build, generate the translations and install Timber for the fixture theme. |
| `pnpm playground` | Serve the fixture site in WordPress Playground on WordPress 7.2 (`playground:7.0`, `:7.1`, `:next` for the others; see [tests/README.md](tests/README.md)). |
| `pnpm test:quick` | Render expect tests on WordPress 7.2, no browser: the loop after PHP or template changes. |
| `pnpm test:dev` | Every Playwright spec on WordPress 7.2 (add a file or `-g title` to narrow it). |
| `pnpm test` | Run the Playwright suite on WordPress 7.0, 7.1 and 7.2: the gate before a pull request. |
| `pnpm test:update` | Re-record the expect snapshots on WordPress 7.2, then review the diff. |
| `pnpm plugin-check` | Run Plugin Check on the tree minus `.distignore`, as CI does, in a throwaway Playground (after `pnpm build`; see [tests/README.md](tests/README.md)). |

A `Makefile` wraps the same scripts (`make ci` is the entry point the shared publish workflow calls).

Translations: the committed `.po` files in `languages/` are the source. `wp i18n make-pot` does not
read Twig, so `pnpm make-pot` first runs `scripts/template-strings.mjs`, which collects the texts of
`templates/` and merges them into the POT. In a template, write a text as
`__( 'Text', 'jcore-dynamic-archive' )`; the script stops on any other form. After adding or changing
a text, run `pnpm make-pot`, then `wp i18n update-po languages/jcore-dynamic-archive.pot` on the
Finnish and Swedish `.po` files, and translate the new entries. `tests/e2e/translations.spec.ts`
fails when a template text has no Finnish or Swedish translation.

Layout:

```
jcore-dynamic-archive.php   Plugin header, constants, autoloader, bootstrap
includes/                   Plugin and Blocks classes; config/, request/, query/, filters/,
                            sort/ and render/ hold the archive's parts, rest/ the preview
                            route, compat/ the 1.x functions
uninstall.php               Removes the term usage cache when the plugin is deleted
src/<block>/, src/shared/   Block sources, built by @wordpress/scripts; the archive's
                            front end is TypeScript (src/dynamic-archive/view.ts, view/)
templates/                  Twig templates, registered as a Timber location
languages/                  .po sources; .pot, .mo and .json are generated
scripts/                    Build helpers: the Twig texts for the POT
tests/                      Playwright suite and the Playground fixture site
```

Don't edit files under `build/`; they are generated from `src/` and not committed.

### Releasing

Pushing to `main` runs `.github/workflows/release.yml`: the check job (composer validate, lint, build, Plugin Check on the tree minus `.distignore`, also on pull requests), then [foonver](https://github.com/foonly/foonver) bumps the version from the Conventional Commits since the last tag and writes the changelog into `readme.txt`, and the shared publish workflow in jcore-update builds the zip, registers the release with `update.jcore.fi` and pushes to the Composer dist repository. Pull requests also run the Playwright matrix (`.github/workflows/tests.yml`).

Every commit that reaches `main` produces a release, so work on branches and merge through pull requests. `.distignore` is the single list of what does not ship.

### Release candidates

A push to the `rc` branch publishes a release candidate of the next version: `1.2.0-rc.1`, then `1.2.0-rc.2` and so on. Use it for a release that should run on staging sites before every site gets it.

A release candidate goes through the same workflow as a release, with three differences:

- The GitHub release is marked as a prerelease.
- The version is not registered with `update.jcore.fi`, so no site is offered it as an update.
- In the Composer dist repository it is committed and tagged on the `prerelease` branch. `main` there stays at the latest stable release.

To install one on a staging site, require the exact version with Composer (`composer require jcodigital/jcore-dynamic-archive:1.2.0-rc.1`; sites use `minimum-stability: stable`, so a range does not pick it), or upload the zip from the GitHub release.

The cycle:

1. Bring `rc` up to `main`. Check with `git cherry -v origin/main origin/rc` that `rc` holds nothing unreleased, then fast-forward it: `git push origin origin/main:rc`.
2. Merge the pull requests of the release into `rc`. Each push cuts the next release candidate. Check that the first one has the version you expect: a `feat` commit gives the next minor version.
3. When it is ready, merge `rc` into `main` with a merge commit. foonver turns `1.2.0-rc.N` into `1.2.0`, and the changelog entries of the release candidates become the entry of 1.2.0. A site that runs a release candidate is offered 1.2.0 as a normal update.

Two things to know:

- foonver bumps the release candidate number on every run on `rc`, also when the run is repeated by hand without a new commit.
- A release from `main` while `rc` is open (a hotfix) changes the same version lines. When you then merge `main` into `rc`, keep the version of `rc` in `package.json`, the plugin header and constant, and `Stable tag`, and keep both changelog entries.

## Changelog

See the `== Changelog ==` section of [readme.txt](readme.txt); [CHANGELOG.md](CHANGELOG.md) keeps the older history up to 1.0.8.

## License

GPL-2.0-only. See [LICENSE](LICENSE).
