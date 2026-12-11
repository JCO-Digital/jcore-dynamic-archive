# Modernization design: JCORE Dynamic Archive 1.2

Status: implemented on the `feat/modernize` branch, not released yet. Section 13 lists where the build differs from this proposal.

## 1. Goal

Bring the plugin up to the current JCORE plugin conventions, verify it on WordPress 7.2, and restructure it so that query building, URL state, filters, sorting and rendering are separate parts that a theme can extend without forking. Live sites must not notice the change: block names, attributes, URLs, hooks and templates keep working, and it ships as a normal minor release (1.2.0).

## 2. Where the plugin is today

| Area | State |
| --- | --- |
| PHP | `includes/helpers.php` (919 lines of namespaced functions) plus three `render.php` files that build `WP_Query` args inline. No classes, no `Plugin::boot()`. Query logic reads `$_GET`, `is_singular()`, `is_tax()` and friends directly. |
| Front end | One 506-line `view.js` Interactivity store. Depends on `qs`, `debug`, `es-toolkit`. |
| Editor | Three `edit.js` files using `ServerSideRender`, four `__experimental*` components, and a `useInstanceId` call that rewrites the `instanceId` attribute on every render. |
| Templates | Twig under `blocks/templates/`, registered as a Timber location. Themes must supply `partials/tease.twig`. |
| Build | Nested `blocks/` package, `@wordpress/scripts` 30.5, `@wordpress/interactivity` 6.12 (WordPress 6.7 era). |
| Tooling | No PHPCS config, no tests, `.zipexclude`, `version.json`, `composer.json` autoloads a `classes/` directory that does not exist. |
| Release | foonver + the shared jcore-update publish workflow, `dist_deploy: true`. |

### Who uses what (local checkouts only)

Checked in `~/projects`; live sites not checked out locally are unknown.

- Installed in four checkouts: a block-theme site (1.0.2), a Timber-theme site and its staging copy (1.0.8), and the internal development site (Composer). One further site carries an old fork (0.25.3) under a different folder name and is out of scope.
- Only the Timber-theme site overrides plugin templates: `dynamic-archive/partials/pagination.twig` and its own `tease.twig`. Its override uses `actions.pageChange`, `actions.prefetchPage` and `next_page_link`.
- Every site supplies `partials/tease.twig`, so the Timber post object is part of the contract everywhere.
- Hooks in use: `jcore_dynamic_archive_args`, `jcore_latest_posts_args` (block-theme site), `jcore_dynamic_archive_use_post_type_term_usage` and `jcore_dynamic_archive_taxonomies_filter_query_aware` (Timber-theme site, the fork).
- No theme calls the `Jcore\DynamicArchive\Helpers\*` functions or the `DYNAMIC_ARCHIVE_*` constants.

### Defects found while reading

None of these has been reproduced on a running site yet. Each gets a failing test before its fix (milestone 2).

1. **Two archives on one page share a URL prefix.** `render.php` writes one global `prefix` with `wp_interactivity_state()`, so the last block wins, and `buildParamName()` in `view.js` ignores its `instanceId` argument.
2. **Search does not debounce.** `searchInputChange` builds a new debounced function per keystroke, so every keystroke navigates 500 ms later.
3. **Editor script translations are never registered.** In `blocks/dynamic-archive.php`, `WP_Block_Type::class` resolves to `Jcore\DynamicArchive\Blocks\WP_Block_Type`, so the `is_a()` check is always false.
4. **`instanceId` is not stable.** `setAttributes({ instanceId })` runs during render with a per-session counter. Opening a post can dirty it, and the id (and with it every shared filter URL) depends on block order in that editing session. Two blocks from different sources (template part and page content) can get the same id.
5. `composer.json` autoloads `classes/`, which does not exist.
6. `get_site_option( 'posts_per_page' )` reads the network option; on multisite the per-site reading setting is ignored. `$final_posts` in `render.php` is never defined.

## 3. The contract that does not change

Everything below is treated as public API for the whole 1.x line.

| Surface | Items |
| --- | --- |
| Block names | `jcore/dynamic-archive`, `jcore/latest-posts`, `jcore/post-picker` (not renamed to `jco/`) |
| Attributes | Every attribute in the three `block.json` files, same names, types and defaults. New attributes are additive. |
| URL parameters | `dynamic-archive-{id}-taxonomy[{tax}][]`, `-sort`, `-search`, `-archive-paged`, `-order`, `-orderby`, serialized exactly as today |
| PHP filters | All 20 listed in the README, same arguments |
| JS filters | All 8 listed in the README |
| Twig | Template paths and lookup order, every context key (`posts`, `taxonomies_filter`, `sort_options`, `attributes`, `pagination`, `has_more`, `next_page_link`, `current_page`, `block_wrapper_attributes`, `interactivity_context_attribute`, `taxonomy_field_type`, …), and the Twig functions `build_param_name` and `get_parameter` |
| Interactivity store | Namespace `jcore/dynamic-archive`, every action and callback name, the context keys templates bind to (`isLoading`, `isPrefetching`, `currentSort`, `searchTerm`, `isOpen`), and the `data-taxonomy` / `data-term` / `data-filter-type` / `data-is-child` attributes |
| PHP symbols | `Jcore\DynamicArchive\Helpers\*` and `Blocks\*` functions, `DYNAMIC_ARCHIVE_URL`, `DYNAMIC_ARCHIVE_PATH`, `JCORE_DYNAMIC_ARCHIVE_PLUGIN_FILE` stay as thin shims |
| Stored data | Option `jcore_dynamic_archive_term_pt_usage_version`, transients `jcore_tpu_*`, cache group `jcore_dynamic_archive_term_pt` |

## 4. WordPress 7.2 readiness

Sources: the [7.2 Field Guide](https://make.wordpress.org/core/2026/11/20/wordpress-7-2-field-guide/) and the [Interactivity API dev note](https://make.wordpress.org/core/2026/11/17/changes-to-the-interactivity-api-in-wordpress-7-2/).

| 7.2 change | Effect here | Action |
| --- | --- | --- |
| Removed: two-hyphen unique directive IDs, `data-wp-ignore`, negated function references | Not used in the plugin templates or in the one known theme override (searched) | None. The browser suite keeps it that way. |
| New: `state.navigating` and `state.initiator` on `core/router` | Replaces the hand-set `context.isLoading` | Use it when present, keep setting `context.isLoading` so 7.0/7.1 and old overridden templates still work (section 6.5) |
| Still deprecated: `state.navigation.hasStarted/hasFinished` | Not used | None |
| New: `data-wp-html` | Not needed; router regions cover the use case, and the two cannot share an element | None |
| `@wordpress/components` moved from Emotion to SCSS modules | `editor.scss` targets `.components-h-stack` and `.components-base-control` | Re-check those two selectors in the 7.2 editor; replace with own class names |
| Eight components deprecated for removal in 7.4 (`Animate`, `Divider`, `Elevation`, `ResponsiveWrapper`, `Scrollable`, `Surface`, `Tip`, `ZStack`) | None imported | None |
| `__experimentalGroup` removed from `InspectorControls` | Not used | None |
| `__experimentalVStack`, `HStack`, `Text`, `Spacer`; `__nextHasNoMarginBottom`, `__next40pxDefaultSize` | Used throughout the editor code | Audit against the 7.2 components package in milestone 1: drop props that are now no-ops, keep experimental imports only with an eslint-disable and a reason |
| Abilities API additions, Entity Fields, DataForm inspector, `/random/`, jQuery Migrate | Not relevant to this plugin | None |

Also: `Tested up to: 7.2` moves to `readme.txt` (Plugin Check rejects it in the plugin header). The Field Guide lists no block API version change, so `apiVersion: 3` stays.

## 5. Decisions

| # | Decision | Why |
| --- | --- | --- |
| D1 | Timber/Twig stays the only renderer, behind a rendering seam | Every site supplies a Twig teaser. The seam lets a native renderer arrive later without touching query or filter code. |
| D2 | Class split plus registries for filter sources, filter controls and sort options | The stated goal: extend without forking. |
| D3 | No breakage, stays on 1.x | Sites auto-update on minor releases; a major would hold them back. |
| D4 | Requires WordPress 7.0 and PHP 8.2; tested up to 7.2 | PHP 8.1 is out of security support. 7.2-only APIs are feature-detected. |
| D5 | One integration branch, one release (1.2.0) | Chosen in the interview. Section 9 covers how the risk of one large release is contained. |
| D6 | Tests are a Playwright suite on WordPress Playground across WordPress versions, plus expect tests | Chosen in the interview. Section 7. |
| D7 | First-party filter sources for post meta, date and author, and a live editor preview | Chosen in the interview. |
| D8 | TypeScript for the front-end module only | That is where the state bugs were. Editor code stays JavaScript. |
| D9 | Taxonomy filters keep their existing attributes; new sources use one new `filters` attribute | No content migration, no block deprecation. |
| D10 | The URL never names a meta key or field the block was not configured with | Otherwise a visitor could query arbitrary post meta through the query string. |

## 6. Architecture

### 6.1 Pipeline

```
block attributes ──► Block_Config ─┐
$_GET ──► Request_State ───────────┼─► Archive_Query ─► args ─► Rendering_Engine::posts()
main query ──► Page_Context ───────┘        │                          │
                                            ▼                          ▼
                              Filter_Registry / Sort_Registry     Archive_View (context array)
                                            │                          │
                                            └─► Facets ────────────────┴─► Rendering_Engine::render()
```

Three value objects carry everything the query needs. Nothing below them reads a global.

- **`Block_Config`**: the block's attributes, normalized once (post type validated, instance id sanitized, legacy taxonomy attributes and the new `filters` attribute merged into one ordered filter list).
- **`Request_State`**: what the visitor asked for (active filter values, sort, search, page), parsed and sanitized from the query string for one instance. It can also be built from an array, which is what the editor preview and the tests use.
- **`Page_Context`**: where the block is being rendered (current post id, queried object, inherited query args). Built from the main query on the front end and from explicit parameters in the preview route.

### 6.2 Layout

Follows the JCORE plugin conventions (`Jcore\DynamicArchive\Query\Archive_Query` lives in `includes/query/class-archive-query.php`).

```
jcore-dynamic-archive.php     header, constants, autoload, version guard, boot
uninstall.php                 removes the usage-version option and transients
includes/
  class-plugin.php            Plugin::boot() wires everything
  class-blocks.php            registers from build/blocks-manifest.php, script translations
  class-registry.php          holds the three registries, fires jcore_dynamic_archive_register
  config/                     Block_Config, Filter_Config
  request/                    Param_Names, Request_State, Page_Context
  query/                      Archive_Query, Inherited_Query, Sticky, Taxonomy_Order (posts_clauses)
  filters/                    Filter_Source (interface), Filter_Registry,
                              Taxonomy_Source, Meta_Source, Date_Source, Author_Source,
                              Filter_Control, Control_Registry, Facets, Term_Usage
  sort/                       Sort_Option, Sort_Registry
  render/                     Rendering_Engine (interface), Twig_Engine,
                              Archive_View, Latest_Posts_View, Post_Picker_View, Pagination
  rest/                       Controller (base), Preview_Controller
  compat/functions.php        the old Helpers\* and Blocks\* functions and DYNAMIC_ARCHIVE_* constants
src/
  dynamic-archive/            block.json, index.js, edit.js, render.php, view.ts, view/*.ts
  latest-posts/  post-picker/ shared/
templates/                    Twig (moved from blocks/templates/, same relative paths)
tests/                        e2e/, expect/, fixtures/
```

Each `render.php` shrinks to one call into its view class.

### 6.3 Registries

One action, fired once on `init`:

```php
add_action( 'jcore_dynamic_archive_register', function ( Registry $registry ) {
	$registry->filter_sources()->register( new Event_City_Source() );
	$registry->controls()->register( new Filter_Control( id: 'pills', label: 'Pills', mode: 'toggle', template: 'dynamic-archive/partials/filters/filter-pills.twig' ) );
	$registry->sort()->register( new Sort_Option( id: 'event_date-ASC', label: 'Event date ↑', apply: fn( $args ) => … ) );
} );
```

**Filter source**: what is being filtered.

```php
interface Filter_Source {
	public function id(): string;                    // 'taxonomy', 'meta', 'date', 'author'
	public function label(): string;
	public function controls(): array;               // control ids this source supports
	public function sanitize( mixed $raw, Filter_Config $filter ): array;
	public function apply( array $args, array $values, Filter_Config $filter, Block_Config $block ): array;
	public function options( Filter_Config $filter, Option_Context $context ): array;
}
```

`options()` receives the query without this filter's own values, which is what makes faceted ("query aware") filtering work for every source and not only taxonomies.

**Filter control**: how a filter is shown. A control is a Twig partial plus a mode (`toggle`, `single`, `set`, `range`). The front end acts on the mode, so a theme can add a control without writing JavaScript. The four existing controls (`checkbox`, `radio`, `dropdown`, `multiselect`) are registered by the plugin with their current templates; `data-filter-type` values keep mapping to their modes for overridden templates.

**Sort option**: an id, a label and a function over query args. Built in: the four date/title options and the generated `tax:{taxonomy}-ASC|DESC` options.

The editor reads the registered sources, controls and sort options from data printed with `wp_add_inline_script()` on the editor script, so it stops hard-coding them.

### 6.4 Rendering seam

```php
interface Rendering_Engine {
	public function available(): bool;
	public function posts( array $args ): Post_Result;                 // items, found, max pages
	public function render( array|string $templates, array $context ): string;
}
```

The engine owns both steps because the Timber post object is part of the Twig contract. `Twig_Engine` wraps `Timber::get_posts()` and `Timber::compile()` exactly as today. The view classes build the same context array the templates receive now, and the existing `jcore_dynamic_archive_interactivity_context` and `…_state` filters still run. A `jcore_dynamic_archive_rendering_engine` filter selects the engine; nothing else knows Timber exists.

### 6.5 Front end

`view.ts` becomes a thin store definition over small modules:

| Module | Content |
| --- | --- |
| `view/url-state.ts` | Pure: query string ⇄ archive state. Output must be byte-identical to today's URLs. |
| `view/filters.ts` | Pure reducers for the four modes, including the parent/child radio rule |
| `view/navigation.ts` | Navigate and prefetch through the router, loading state |
| `view/types.ts` | Context, state and filter types |

- Parameter names move into the per-block context (`context.params`), which fixes defect 1. `state.prefix` stays populated for compatibility.
- Loading state: a derived `state.isLoading` is true when `core/router` reports `navigating` with this block's region as `initiator` (7.2), or when `context.isLoading` is set (7.0 and 7.1). Actions keep setting `context.isLoading`, so overridden templates that bind to it are unaffected.
- `qs` stays unless the in-house serializer proves byte-identical in the unit expect tests. `debug` and `es-toolkit` go.
- Two new low-level actions, `applyFilter` and `navigateWith`, give custom controls a supported entry point.

### 6.6 New filter sources

Stored in a new `filters` array attribute, one entry per filter: `{ "id": "city", "source": "meta", "key": "event_city", "control": "dropdown", "label": "City" }`.

URL shape, alongside the unchanged taxonomy parameter: `dynamic-archive-{id}-filter[{filterId}][]=value`, and for ranges `…-filter[{filterId}][from]=2026-01-01`.

| Source | Options come from | Applies as | Notes |
| --- | --- | --- | --- |
| `author` | Users with published posts in the post type | `author__in` | |
| `date` | Years or months that have posts, or a from/to range | `date_query` | `post_date` first; a meta date field is a stretch item |
| `meta` | Distinct values of the configured key for the post type, cached like term usage, capped | `meta_query` | Only keys chosen in the block and allowed by `jcore_dynamic_archive_filterable_meta_keys`; protected (`_`) keys excluded by default. Labels for stored values come through a filter, since ACF choice labels live outside post meta. |

Meta queries on large sites are slow. The README will say so, and the option lookup is cached and invalidated on post save.

### 6.7 Live editor preview

`ServerSideRender` is replaced by a small preview component that calls a new route, `POST jcore-dynamic-archive/v1/preview` (capability `edit_posts`, plus `edit_post` when a post id is sent). The route takes the block name, attributes, a `Request_State` array and a `Page_Context` array, and returns the rendered HTML. The previous markup stays on screen while the next one loads, so the preview no longer flashes. Clicks on filters, sort and pagination inside the preview update a local, unsaved preview state using the same `filters.ts` reducers as the front end.

This only works because of section 6.1: once the query no longer reads globals, the preview is the same code path as the front end with different inputs.

### 6.8 Smaller changes

- **Instance ids** (defect 4): assigned once when empty, never rewritten, with a duplicate check in the editor. Existing ids are kept, so existing URLs keep working.
- **Version guard**: the Composer dist repo bypasses the update client's version checks, so the bootstrap refuses to boot below WordPress 7.0 and shows an admin notice instead of fataling. `composer.json` requires `php >=8.2`.
- **Facets**: same algorithm in milestone 3. Consolidating the per-taxonomy "all matching ids" query is an optional step afterwards, accepted only if the expect snapshots stay identical.

## 7. Testing

### 7.1 Playwright on Playground, several WordPress versions

One Playwright project per WordPress version, each starting its own `@wp-playground/cli` server on its own port:

| Project | WordPress | PHP |
| --- | --- | --- |
| `wp-7.0` | 7.0 | 8.2 |
| `wp-7.1` | 7.1 | 8.3 |
| `wp-7.2` | 7.2 | 8.4 |
| `wp-next` | beta/nightly | 8.4, allowed to fail, early warning for 7.3 |

The blueprint mounts the plugin, a fixture theme (Timber installed with Composer, a `tease.twig`, and a second variant that carries a pagination override written the way the known theme override is), and a seed script that creates fixed content: two post types, a hierarchical and a flat taxonomy, authors, meta, sticky posts and fixed dates. Fixture pages cover a single archive, two archives on one page, an inherited category archive, load more, slug mode and faceted mode.

### 7.2 Expect tests

Yes, they fit this plugin well, in three forms:

1. **Render expect tests.** Each case is a fixture page plus a query string. The test fetches the server response without a browser, extracts the block, normalizes it, and compares it with a committed file under `tests/expect/`. A test-only mu-plugin also records the final `WP_Query` args as JSON for the same case. `--update-snapshots` rewrites the files and the diff is reviewed in the PR.
2. **Navigation equals server render.** After a click, the router-updated region must equal the server-rendered HTML for the resulting URL. This needs no stored expectation and catches client/server drift directly.
3. **Inline expect tests for the TypeScript modules.** `wp-scripts test-unit-js` runs Jest, and `toMatchInlineSnapshot()` keeps the expected URL or state next to the test and rewrites it with `-u`.

The rule that makes this a safety net: the snapshots are recorded against the unmodified 1.1.1 code first. Refactor commits must produce no snapshot diff. A snapshot may only change in a commit that fixes a defect or adds a feature, and the commit message says why.

Snapshots are shared across WordPress versions. Where core output differs between versions it is normalized, or the difference is recorded as a named per-version snapshot so it stays visible.

## 8. Tooling and release

- Root `package.json` and `src/` replace the nested `blocks/` package; build goes to `build/` with `--blocks-manifest`.
- `phpcs.xml.dist`, `.editorconfig`, `pnpm-workspace.yaml`, `.wp/blueprint.json`, the `playground` script and the Makefile from the JCORE scaffold (`scaffold.py --blocks --diff` shows the gap).
- `release.yml` from the template with `dist_deploy: true`; `push.yml`, `pull.yml`, `.zipexclude` and `version.json` go.
- `@wordpress/scripts` to the release line the JCORE tooling uses, `typescript` pinned as the tooling reference says.
- A CI job on pull requests runs `composer validate && pnpm check && pnpm build`, the unit expect tests and the Playwright matrix.

## 9. Milestones

All work lands on one integration branch (`feat/modernize`) through small PRs. Nothing reaches `main`, and so nothing reaches live sites, until milestone 8.

| # | Milestone | Ends with |
| --- | --- | --- |
| 0a | Playground blueprint, fixture theme, seed content | `pnpm playground` shows working archives on fixture pages |
| 0b | Playwright matrix and the interaction specs | Green on 7.0, 7.1, 7.2 with plugin code untouched |
| 0c | Render expect tests, snapshots recorded from 1.1.1 | Committed baseline |
| 1a | JCORE tooling and layout (`src/`, `build/`, PHPCS, CI, release workflow) | `pnpm check && pnpm build` green, no snapshot diff |
| 1b | Dependency upgrade, components audit, `Tested up to: 7.2`, new minimums and version guard | Editor checked by hand on 7.2, no snapshot diff |
| 2 | Defects 1 to 6, one commit each, failing test first | Snapshot diffs only where a defect changed output, each explained |
| 3a | Value objects (`Block_Config`, `Request_State`, `Page_Context`) and `Archive_Query` | No snapshot diff |
| 3b | Rendering seam, view classes, thin `render.php`, compat shims | No snapshot diff |
| 3c | `Latest_Posts` and `Post_Picker` moved onto the same parts | No snapshot diff |
| 4a | `view.ts` split into typed modules with inline expect tests | No snapshot diff, navigation-equals-server green |
| 4b | 7.2 router loading state with fallback | Loading class verified on 7.0 and 7.2 |
| 5a | Registries; taxonomy filters and the four controls ported onto them | No snapshot diff |
| 5b | Sort registry; editor reads registry data | No snapshot diff |
| 6a | Author source | New fixture page and snapshots |
| 6b | Date source | New fixture page and snapshots |
| 6c | Meta source | New fixture page and snapshots |
| 7 | Preview route and live editor preview | Filters clickable in the editor, no flash |
| 8 | README and readme.txt, translations, staging soak, PR to `main` | 1.2.0 released |

### Containing the risk of one release

- The baseline snapshots (0c) and the old-override fixture theme prove old behaviour before the final merge.
- Staging soak in milestone 8: a branch build installed by hand on three staging sites that differ where it matters: one with the pagination override and faceted filters, one block theme with an inherited archive, one multisite.
- Fixes that cannot wait go to `main` as usual and are merged into the branch.
- Rollback is a revert PR, which releases 1.2.1 with the old code. Versions cannot go down.

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| Moving query construction changes results subtly (sticky handling, Timber's defaults when it builds the query itself) | The engine keeps calling `Timber::get_posts( $args )` as today; args and post order are in the snapshots |
| A live site overrides a template or calls a function that no local checkout shows | Shims and unchanged store names cover the known surface; open question 1 |
| Fixing unstable instance ids changes a URL someone shared | Existing ids are kept as stored; only the rewriting stops |
| Sites below WordPress 7.0 or PHP 8.2 | Version guard, Composer constraint, open question 2 |
| Meta filter performance | Allow-list, cap, cache, documented |
| Playground cannot run a needed combination (Timber via Composer, Polylang) | Settled in milestone 0a before anything depends on it; Polylang paths stay covered by hand |

## 11. Non-goals

- Renaming blocks, hooks, URL parameters or template paths.
- Splitting Dynamic Archive into composable inner blocks.
- A native (non-Twig) renderer. Only the seam is built.
- ~~Appending only the new page on "load more" instead of re-querying pages 1 to N.~~ Taken up after all: see section 13.
- Taika / Abilities API tools.
- Converting editor code to TypeScript.
- The old fork carried by one site.

## 12. Open questions

1. Which live sites run the plugin, on which WordPress and PHP versions, and do any override more than `pagination.twig` and the teaser? Local checkouts only show four sites.
2. Does update.jcore.fi hold back a release whose `Requires at least` or `Requires PHP` a site does not meet, or does the site get the update and hit the version guard?
3. Should a block be able to interleave taxonomy filters with the new sources in a chosen order? The proposal renders taxonomy filters first, then the `filters` entries.
4. Meta filter on a date field (event dates): in 1.2.0, or a follow-up?
5. Polylang (`showAllLanguages`) cannot easily be covered in Playground. Is a manual check on one multilingual staging site enough?

## 13. As built

Where the implementation on `feat/modernize` differs from the proposal above:

- **Parameter names on the client** (6.5): each block's context carries `paramPrefix` (the prefix after `jcore_dynamic_archive_param_prefix`), not a `context.params` map. The front end derives every parameter name from it, which fixes defect 1 the same way; `state.prefix` stays populated.
- **Front-end modules** (6.5): besides `url-state.ts`, `filters.ts`, `navigation.ts` and `types.ts`, the store uses `dom.ts` (reading controls) and `changes.ts` (what a filter, sort or search change does to the state and URL), which the editor preview shares. `qs` stayed.
- **Rendering seam** (6.4): `Rendering_Engine` also has `context()` (Timber's context, built before any query because it sets up the global post) and `block_wrapper_attributes()`, and `render()` takes `$via_render` so Latest posts and Post picker keep running Timber's `timber/render/*` hooks as before. When `available()` is false the views render nothing.
- **Filter sources** (6.3): `options()` receives an `Option_Context` (block config, request, active filters, post type, whether faceted mode is on, and the query it builds the args without the filter's own values from). The meta source's option cache is also invalidated when a value of an allowed key changes, not only on post save. Taxonomy filters come first, then the `filters` entries (open question 3 stays open); the date source works on `post_date` only (open question 4: not in 1.2.0).
- **Preview route** (6.7): the route renders through `render_block()` with the block type's render callback swapped for one that builds the view from the request, so block supports and the wrapper attributes match the front end. It renders what an anonymous visitor would see (published posts only, password forms shown) and refuses post types that are registered but not public. Inherited query args are an allow-list of typed keys. The main query is not emulated: hooks that read `is_page()` or `get_queried_object()` see the REST request.
- **Live preview** (6.7): clicks are handled by a small event handler in the editor that reads the same `data-*` attributes and bound action names as the store and calls the shared `changes.ts`/`filters.ts` code; the state lives in a URL of the preview's own and is never stored. A theme's own Interactivity API store does not run in the preview. In a template, an archive template's slug picks a stand-in for the inherited query (post type, or term and its post types).
- **"Load more" appends** (was a non-goal in section 11): the client fetches the next page with a new parameter, `…-archive-only-page=1`, and the server renders that page's posts alone (`paged` N instead of N × page size), so render time and download no longer grow with the number of pages loaded. The client puts the posts it shows in front of them and hands the result to the router with `navigate( url, { html, force: true } )` under the page's normal URL, which the address bar, the history and the router's cache keep; a reload, a shared link or back/forward to a page the router no longer caches gets pages 1 to N from the server as before. The router's `attachTo` regions (in 7.0, 7.1 and 7.2) cannot append: every navigation clears each region the fetched page does not contain, so a region per page would have to come back in every response. The `html` option is in all three versions, so no feature detection is needed; the client navigates the old way when a response does not fit (no marker, another page, no posts element). The server prints a `<template data-jcore-dynamic-archive-only-page>` marker after the block only when the response holds one page; otherwise (sticky posts whose order on top would change, an empty page, a capped page) it renders the full list. Sticky posts: WP_Query puts every sticky post on top of page 1, so later pages leave them out. A new template key `posts_offset` keeps the teasers' `nr` counting on from the posts already shown.
- **Smaller fixes found on the way**: a filter group that faceted mode hides and shows again no longer takes over the checked state of the clicked control (`data-wp-key` on the group); a missing Timber no longer breaks the page; a per-page setting of zero or less counts as not set; the block registration notice is translatable; the editor no longer writes the site's per-page number into blocks.

- **Slim `context.terms`** (owner's decision, after the front-end performance pass): the Interactivity context carries only the keys the store reads (per filter `param`, `hierarchical`, `filterType`, `filterTypeChild`; per term `id`, `slug`, `isChild`). With 309 filter options the full copy was 58 KB of a 240 KB block. The templates still receive the full `taxonomies_filter`; `jcore_dynamic_archive_full_terms_context` restores the full copy for themes whose own store reads more. This narrows the section 3 contract for `terms`.
- **Twig compile cache on by default** (owner's decision): the plugin sets `cache` in `timber/twig/environment/options` at priority 5 unless the site set it, so compiled templates are reused across requests (about half of the Twig time on the archive). `jcore_dynamic_archive_twig_cache` turns it off. Timber's output cache modes (`CACHE_OBJECT` and the like) are not used: their key is only the template data, so a teaser's terms, meta or author could stay stale, and every miss runs a site-wide delete of expired transients.
- **Output cache, on by default** (owner's decision): `jcore_dynamic_archive_output_cache` (default true) keeps the rendered template of the archive block in the object cache (`jcore_dynamic_archive_output` group, flushed in `uninstall.php`). The key adds to the template data the last-changed times of posts (and their meta), terms, users and comments, the sticky posts, locale, theme and plugin version; logged-in users, previews and password-protected posts are never cached. Everything but the template run still happens per request, so every plugin hook keeps running; Timber's own render hooks are skipped on a hit. Sites whose teaser shows anything per visitor turn it off (README).
