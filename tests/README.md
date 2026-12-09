# Test harness

Development only: nothing under `tests/`, `.wp/`, the root `package.json` or `playwright.config.ts`
ships in the release zip.

## Setup

```bash
pnpm setup              # make install && make build (the plugin), then Timber for the fixture theme
pnpm install            # Playground CLI and Playwright for the root tooling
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
| `tests/fixtures/seed.php` | Fixed content: users 2-4, terms 10-43, posts 101-130, projects 201-214, pages 900-911 |
| `tests/fixtures/pages/*.html` | Block markup of the fixture pages |
| `tests/fixtures/themes/jcore-da-fixture` | Classic Timber 2 theme with `partials/tease.twig` |
| `tests/fixtures/themes/jcore-da-fixture-override` | Child theme with a `dynamic-archive/partials/pagination.twig` override, used for every path starting with `/override-` |
| `tests/fixtures/mu-plugins/jcore-da-fixtures.php` | Content model, test modes, args recorder, offline HTTP |

Test modes live in the fixture mu-plugin, never in the plugin: page meta
`_jcore_da_fixture_slug_mode` turns on `jcore_dynamic_archive_taxonomy_field_type = slug`, and
`_jcore_da_fixture_faceted` turns on `jcore_dynamic_archive_taxonomies_filter_query_aware`.
