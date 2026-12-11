# Test harness

Development only: nothing under `tests/` or `.wp/`, and neither `package.json` nor
`playwright.config.ts`, ships in the release zip (`.distignore`).

## Setup

```bash
pnpm install            # build tooling, Playground CLI and Playwright (one root package)
pnpm bootstrap          # composer install, pnpm build, pnpm i18n, then Timber for the fixture theme
```

`pnpm fixtures:install` alone reinstalls Timber into `tests/fixtures/themes/jcore-da-fixture/vendor`
(not committed; `composer.lock` pins it).

## Playground

```bash
pnpm playground         # WordPress 7.2 / PHP 8.4 on http://127.0.0.1:9472
pnpm playground:7.0     # 7.0 / PHP 8.2 on :9470
pnpm playground:7.1     # 7.1 / PHP 8.3 on :9471
pnpm playground:next    # nightly / PHP 8.4 on :9473
```

Every start builds a fresh in-memory site from `.wp/blueprint.json`: it activates the plugin and
the fixture theme and runs `tests/fixtures/seed.php`. The front page links to every fixture page.
Log in at `/wp-login.php` as `admin` / `password` (no auto-login, so what you see is what an
anonymous visitor and the test suite see).

| Path | What it holds |
| --- | --- |
| `.wp/blueprint.json` | Blueprint: constants, plugin and theme activation, seed |
| `tests/playground.mjs` | Starts the CLI with the mounts; shared with `playwright.config.ts` |
| `tests/fixtures/seed.php` | Fixed content: users 2-7, terms 10-43, posts 101-130, projects 201-214, events 301-311, a note (401), ties 501-509 (one publish time), pages 900-924 |
| `tests/fixtures/pages/*.html` | Block markup of the fixture pages |
| `tests/fixtures/themes/jcore-da-fixture` | Classic Timber 2 theme with `partials/tease.twig`; a request with the header `X-Jcore-Da-No-Timber: 1` gets the site without Timber |
| `tests/fixtures/themes/jcore-da-fixture-override` | Child theme with a `dynamic-archive/partials/pagination.twig` override, used for every path starting with `/override-` |
| `tests/fixtures/mu-plugins/jcore-da-fixtures.php` | Content model, test modes, language switch, args recorder, offline HTTP |

Test modes live in the fixture mu-plugin, never in the plugin: page meta
`_jcore_da_fixture_slug_mode` turns on `jcore_dynamic_archive_taxonomy_field_type = slug`, and
`_jcore_da_fixture_faceted` turns on `jcore_dynamic_archive_taxonomies_filter_query_aware`, and
`_jcore_da_fixture_term_usage` turns on `jcore_dynamic_archive_use_post_type_term_usage`. A block
with the class `is-fixture-faceted` is faceted on its own, so a page can hold a faceted archive
next to a plain one. The `event` post type is not publicly queryable, so the post picker (which
searches every viewable post type) does not see it. A URL with `jcore-da-locale=fi` or `=sv` shows
the page in Finnish or Swedish, from the plugin's own `languages/` folder (`pnpm i18n` first).

For the preview route tests: users 2-5 are authors, 6 (`sam`) a subscriber and 7 (`eve`) an
editor, all with the password `fixture-password`; event 311 is private, and note 401 belongs to
`fixture_note`, a post type that is not public. Page 922 (`/editor-preview/`) is the page the
live preview test opens in the editor.

## Plugin Check

```bash
pnpm plugin-check       # about 25 s; needs pnpm build (and pnpm i18n) first, and network access
```

Runs what the check job of `release.yml` runs: it copies the checkout minus `.distignore` to
`dist/jcore-dynamic-archive` with only the release's Composer packages, boots a throwaway
Playground (WordPress 7.2) that installs the latest Plugin Check (`.wp/plugin-check.blueprint.json`),
and runs `wp plugin check` with the action's arguments. It exits 1 when Plugin Check reports
anything; further arguments go to `wp plugin check` (`pnpm plugin-check --format=json`).

## Unit tests (Jest)

```bash
pnpm test:unit          # seconds, no WordPress needed
pnpm test:unit -u       # rewrite the inline snapshots, then review the git diff
```

The pure front-end modules under `src/dynamic-archive/view/` (URL state, the filter reducers and
the changes the preview shares with the front end) have Jest tests next to them in
`view/test/*.test.ts`, and the editor preview's page context has its own in
`src/shared/test/`; all run by `wp-scripts test-unit-js`
(`jest.config.js`). Their expectations are inline snapshots (`toMatchInlineSnapshot()`), recorded
from the 1.1 code: the URLs must stay byte-identical to the ones in
`tests/expect/navigation.spec.ts/*-urls.txt`. CI runs them in the check job of `release.yml`.

## Test suite (Playwright, Chromium only)

```bash
pnpm test:quick         # wp-7.2, render expect tests only (no browser): the loop while developing
pnpm test:dev           # wp-7.2, every spec
pnpm test               # wp-7.0, wp-7.1, wp-7.2: every spec, against its own Playground
pnpm test:next          # wp-next (WordPress nightly, PHP 8.4); allowed to fail
pnpm test:update        # re-record the expect snapshots (on wp-7.2), then review the git diff
pnpm test:report        # open the HTML report of the last run
pnpm exec playwright test --project=wp-7.2 tests/e2e/filters.spec.ts   # one file, one version
```

| Project | WordPress | PHP | Port |
| --- | --- | --- | --- |
| `wp-7.0` | 7.0 | 8.2 | 9470 |
| `wp-7.1` | 7.1 | 8.3 | 9471 |
| `wp-7.2` | 7.2 | 8.4 | 9472 |
| `wp-next` | nightly | 8.4 | 9473 |

### Which run when

| Run | Covers | Takes |
| --- | --- | --- |
| `pnpm test:unit` | URL building and filter state of the front end, no browser | seconds |
| `pnpm test:quick` | Output, `WP_Query` args and PHP notices of every fixture case, on WordPress 7.2 | about 25 s with Playground running, 40 s without |
| `pnpm test:dev` | Every spec, browser included, on WordPress 7.2 | about 2.5 min with Playground running |
| `pnpm test` | Every spec on 7.0, 7.1 and 7.2 | about 7.5 min |

While developing, keep `pnpm playground` running in another terminal and use `pnpm test:quick`
after PHP or template changes, and `pnpm test:dev` after front-end changes (run `pnpm build`
first: the site serves `build/`). The runs reuse the running server, so nothing boots per run.
`pnpm test` is the gate before a pull request, not the loop. CI (`.github/workflows/tests.yml`) runs
every version on each push to a pull request that is ready for review, and only WordPress 7.2 on a
draft, so keep a pull request a draft while it changes often and mark it ready before the merge.
A new push stops the run on the previous one. In CI a
test that fails runs once more, because a busy Playground can hold up a single request for
seconds; a test that only passes on the second try is listed as flaky in the job log and the
report. Locally nothing is retried.
Narrow further with a file or a title: `pnpm test:quick -g latest-posts`,
`pnpm test:dev tests/e2e/filters.spec.ts`.

A running Playground keeps its site, including anything you changed in it by hand; restart it
for a clean site. The Playground server is
the bottleneck, so more Playwright workers than the configured four gain little and make the
timing-sensitive browser tests less reliable.

The fixture site runs the plugin straight from this checkout, so it needs `build/` (`pnpm build`) and
the generated translations (`pnpm i18n`; the defect 3 guard test reads the Finnish JSON files).
Playwright starts the Playground servers itself, only for the selected projects. Locally it reuses
a server already listening on the port (`pnpm playground` on 9472, for example); with `CI` set it
always starts fresh ones. Booting takes a minute or two per version.

With a second checkout of the plugin on the same machine (a git worktree, say), give one of them
its own ports, or its run reuses the other checkout's servers and tests the other checkout's code:

```sh
JCORE_DA_PORT_OFFSET=100 pnpm test:dev    # 7.2 on :9572 instead of :9472
```

### What is where

| Spec | Covers |
| --- | --- |
| `e2e/filters.spec.ts` | checkbox, radio, dropdown, multiselect, hierarchical parent/child, sort, tax sort, search |
| `e2e/pagination.spec.ts` | numbered pagination, load more, prefetch |
| `e2e/two-archives.spec.ts` | two archives on one page |
| `e2e/override.spec.ts` | the child theme's `pagination.twig` override |
| `e2e/inherit.spec.ts` | inherit on category, tag, author and post type archives |
| `e2e/url-state.spec.ts` | reload, back and forward |
| `e2e/translations.spec.ts` | every text of the Twig templates is in the POT, has a Finnish and a Swedish translation, and is shown translated on a page in that language |
| `e2e/modes.spec.ts` | slug mode, faceted mode, post type term usage |
| `e2e/defects.spec.ts` | defects 3 to 6 from `docs/design.md` (1 and 2 live in the specs above), the translated block registration notice, editors that open posts clean (no per-page number written), and the editor's registered controls and sort options, its `filters` panel (`/editor-filters/`, page 916, which that test saves) and the meta filter cache (`/meta-cache/`, page 921, whose project meta that test changes and puts back; with the other editor tests, so the logins do not overlap) |
| `e2e/render.spec.ts` | render expect tests: fixture page + query string, no browser |
| `e2e/navigation.spec.ts` | navigation equals server render, plus the URLs the client produced |
| `e2e/loading.spec.ts` | the loading class while a navigation is in flight (the 7.2 router state on 7.2 and later) |
| `e2e/sources.spec.ts` | the filters of the `filters` attribute: author (`/author-filter/`), date (`/date-filter/`), meta (`/meta-filter/`), and filter groups that come back in faceted mode |
| `e2e/preview.spec.ts` | the editor preview route without a browser (who may call it, what it accepts, that it lists only what a visitor could see, that its HTML equals the front end's, a per-page setting of zero or less, a site without Timber), and the live preview in the editor (`/editor-preview/`, page 922, which that test saves unchanged) |
| `e2e/extensions.spec.ts` | extension points: a control registered on `jcore_dynamic_archive_register`, a control with its own store, `applyFilter`, `navigateWith` (`/extensions/`), and a registered sort option (`/registered-sort/`) |

### Expect snapshots

`tests/expect/render.spec.ts/<group>/<case>.html` holds every `jcore/*` block of the page and
`<case>.json` the `WP_Query` args each block passed to `Timber::get_posts()` (recorded on the
`jcore_dynamic_archive_args`, `jcore_latest_posts_args` and `jcore_post_picker_args` filters),
PHP notices raised from the plugin's own files, and the plugin's Interactivity API state.
`tests/expect/navigation.spec.ts/*-urls.txt` holds the URLs the front end built.

Only requests with the `X-Jcore-Da-Expect: 1` header get the block markers and the recorded args,
so browser pages are untouched. Normalized: the origin (`{origin}`, `{host}`), `ver=` strings,
nonces, line indentation and empty lines; `data-wp-context` JSON is pretty-printed. Snapshots are
shared by all WordPress versions; today no version needs its own.

The baseline was recorded from the unmodified 1.1.1 code. A refactor must produce no snapshot
diff. Only a commit that fixes a defect or adds a feature may change a snapshot, and it says why.

### Known defects and findings

Tests for a known defect (`knownDefect( n, … )`, numbered as in `docs/design.md` section 2) or for
a bug found while building the suite (`knownFinding( … )`) assert the correct behaviour and are
marked expected-to-fail. When a fix lands, Playwright reports "expected to fail, but passed";
remove the marker in the fixing commit. `JCORE_DA_SHOW_DEFECTS=1 pnpm test` runs them as ordinary
tests, to see the real failures.

Version 1.2 fixed every marked defect and finding, so no test carries a marker now. The one test
left as `test.fixme` is defect 6 on multisite: the code is fixed, but the fixture site is
single-site, where the bug cannot show.
