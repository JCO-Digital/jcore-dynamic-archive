=== JCORE Dynamic Archive ===
Contributors: jcodigital
Tags: archive, posts, filters, block, interactivity
Requires at least: 7.0
Tested up to: 7.2
Requires PHP: 8.2
Stable tag: 1.2.0-rc.2
License: GPL-2.0-only
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A filterable post archive block, a latest posts block and a post picker block for the block editor.

== Description ==

JCORE Dynamic Archive adds three blocks for listing posts:

* **Dynamic Archive** – a post archive with optional filters, sorting, search and pagination. The list updates without a full page reload, and every filtered or paged state has its own address that can be shared.
* **Latest posts (JCORE)** – the newest posts of the chosen post types, optionally limited to some terms. Its **Related Posts (JCORE)** variation shows posts that share terms with the current post, and can fill the remaining places with other recent posts.
* **Post picker (JCORE)** – posts you pick and put in order yourself, or the newest posts in one category, tag or other term.

= Features =

* **Inherit the query** – in templates, both blocks can follow the current archive: term, author, post type, date, search or blog page.
* **Taxonomy filters** – shown as checkboxes, radio buttons, a dropdown or a multiselect. Child terms can stay hidden until their parent is chosen.
* **Author, date and custom field filters** – filter by author, by year, month or a date range, or by the values of a custom field the theme allows.
* **Faceted filters** – optionally offer only the terms and values that still match the other filters.
* **Forced terms** – limit an archive and its filters to selected terms.
* **Search and sorting** – free-text search, using Relevanssi when it is active, and sorting by date, title or a taxonomy.
* **Pagination or load more** – numbered pages, or a load more link that adds the next page below the list.
* **Sticky posts** – include, exclude or show only sticky posts.
* **Polylang** – show posts in the current language or in all languages.
* **Live editor preview** – the blocks show their real output in the editor without flashing while it reloads, and the archive's filters, sorting, search and pages can be tried out there without changing the block or the post.
* **Extensible** – themes can register their own filter sources, filter controls and sort options.
* **Automatic updates** – through the J&Co Digital update service.

= Theme integration =

The plugin does not ship a post teaser: the blocks render each post with the theme's `partials/tease.twig`, or with `dynamic-archive/partials/tease.twig`, `latest-posts/partials/tease.twig` or `post-picker/partials/tease.twig` when a block needs its own. The template receives `post` (a Timber post) and `nr` (its position in the list).

Any other template of the plugin can be overridden by placing a file with the same relative path in the theme's Timber views directory.

= External services =

The plugin checks for updates against `https://update.jcore.fi`, operated by J&Co Digital Oy. It sends the plugin slug and the installed version, and WordPress adds the site address to the request's user agent. No visitor or content data is involved.

= Source code =

The blocks are built with `@wordpress/scripts`. Their readable source is published at https://github.com/JCO-Digital/jcore-dynamic-archive.

== Installation ==

1. Make sure Timber 2 is installed. The plugin does not bundle it; the theme or site provides it.
2. Install the plugin with `composer require jcodigital/jcore-dynamic-archive`, or upload the release zip on the Plugins screen.
3. Activate the plugin.
4. Add a **Dynamic Archive**, **Latest posts (JCORE)** or **Post picker (JCORE)** block in the editor.

== Frequently Asked Questions ==

= Why does the block show no posts, or show them without styling? =

The blocks render posts with the theme's teaser template. Add `partials/tease.twig` to the theme's Timber views directory.

= Can I change the queries? =

Yes. `jcore_dynamic_archive_args` filters the archive's `WP_Query` arguments `jcore_latest_posts_args` those of the latest posts block, and `jcore_post_picker_args` those of the post picker. The README on GitHub lists every PHP and JavaScript filter.

= Can I link to a filtered archive? =

Yes. The archive keeps its filters, search, sorting and page in the query string, for example `?dynamic-archive-3-taxonomy[category][]=12`. Terms are referred to by ID, or by slug with the `jcore_dynamic_archive_taxonomy_field_type` filter.

= What happens if Timber is missing? =

The plugin shows an admin notice. The blocks render through Timber: without it they show nothing to visitors (the rest of the page is unaffected), and the editor preview says that the block needs Timber.

= Which WordPress and PHP versions are needed? =

WordPress 7.0 or newer and PHP 8.2 or newer. On an older WordPress the plugin does not start and shows an admin notice instead.

== Upgrade Notice ==

= 1.2.0 =

Requires WordPress 7.0 and PHP 8.2. Parent terms with no posts of their own appear again in faceted and term-usage filters. On multisite, a block without a posts-per-page number uses that site's reading setting. Existing blocks otherwise work as before.

== Changelog ==

= 1.2.0-rc.2 (2026-12-15) =

* Maintenance: release - remove the changelog file that is no longer maintained

= 1.2.0-rc.1 (2026-12-15) =

* Feature: view - append the next page on "load more" instead of re-rendering every page
* Feature: render - render one "load more" page alone when the client asks for it
* Feature: editor - preview blocks without flashing and use archive filters in the preview
* Feature: rest - add a preview route that renders a block for the editor
* Feature: filters - add a meta filter source behind an allow-list
* Feature: filters - add a date filter source with years, months and a range
* Feature: editor - add, edit, reorder and remove source filters
* Feature: filters - add an author filter source and the filters attribute
* Feature: editor - offer registered filter controls and sort options
* Feature: filters - let themes register filter sources and controls
* Feature: view - follow the 7.2 router's navigation state for the loading class
* Feature: view - add applyFilter and navigateWith store actions for custom controls
* Feature: plugin - delete the term usage cache when the plugin is deleted
* Feature: plugin - require WordPress 7.0 and PHP 8.2
* Fix: filters - let a block use a taxonomy it is set up with
* Fix: load-more - give posts with the same sort value a fixed order
* Fix: filters - let a selected child term narrow its parent
* Fix: i18n - restore the Finnish and Swedish translations of the template texts
* Fix: filters - use only publicly queryable taxonomies unless a theme allows others
* Fix: filters - take at most 50 values of one taxonomy filter from the URL
* Fix: e2e - let the meta cache test wait out other tests' writes
* Fix: e2e - keep the editor's welcome guide closed
* Fix: e2e - fill the login form until both fields hold their values
* Fix: rest - check preview names against the site only for users who may preview
* Fix: blocks - stop the block render files from running when requested directly
* Fix: i18n - translate the block settings, preview and notices into Finnish and Swedish
* Fix: editor - stop marking posts as changed by writing a per-page number on open
* Fix: i18n - translate the notice about blocks that could not be registered
* Fix: archive - use the site's posts per page when a block's setting is zero or less
* Fix: blocks - show nothing instead of failing the page when Timber is missing
* Fix: filters - keep boxes unchecked in a filter group that comes back after a click
* Fix: pagination - keep encoded &, #, + and % in page links
* Fix: blocks - show the block registration notice with the admin notices
* Fix: dynamic-archive - stop PHP warnings for filter values that name no term
* Fix: dynamic-archive - keep parent terms when filters only show terms the post type uses
* Fix: dynamic-archive - keep parent terms in faceted filters when only their children have posts
* Fix: dynamic-archive - keep the parent term when picking a child radio in slug mode
* Fix: dynamic-archive - close the multiselect filter on a click outside or Escape
* Fix: dynamic-archive - use the site's own posts per page setting on multisite
* Fix: composer - remove the autoload entry for the missing classes/ folder
* Fix: dynamic-archive - keep a block's instance id when a post is opened in the editor
* Fix: blocks - load editor translations from the plugin's languages folder as intended
* Fix: dynamic-archive - search once when typing stops instead of on every key
* Fix: dynamic-archive - keep filters of two archives on one page apart
* Fix: latest-posts - use React attribute names in the block icons
* Fix: latest-posts - give each taxonomy filter picker a React key
* Fix: latest-posts - translate the Layout panel and post type limit notice
* Fix: latest-posts - stop the editor crashing when the post type limit is reached
* Fix: e2e - wait until the fixture site is seeded before testing
* Performance: render - turn on the archive output cache by default
* Performance: render - add an opt-in object cache of the archive block's template output
* Performance: render - turn on Twig's compile cache by default
* Performance: render - send only what the store reads in context.terms
* Performance: render - build numbered pagination links only for the pages shown
* Performance: filters - look up the terms of faceted taxonomy filters once per set of posts
* Performance: view - write and read the archive URLs without qs
* Refactor: filters - prepare the post id lists of the faceted author, date and meta filters
* Refactor: view - compute filter, sort and search changes in a pure module
* Refactor: sort - build the sort options from a sort registry
* Refactor: filters - route taxonomy filters and controls through registries
* Refactor: view - split the archive store into typed modules
* Refactor: render - render the post picker block through Post_Picker_View
* Refactor: render - render the latest posts block through Latest_Posts_View
* Refactor: blocks - move block setup into Blocks and the old functions into compat
* Refactor: render - render the archive block through a rendering engine
* Refactor: filters - move filter options and term usage into Facets and Term_Usage
* Refactor: query - build the archive query args in Archive_Query
* Refactor: request - read block attributes and URL state through value objects
* Refactor: editor - drop component props WordPress 7.0 no longer uses
* Documentation: readme - move the upgrade notice above the changelog
* Documentation: readme - shorten the 1.2.0 upgrade notice to the 300 character limit
* Documentation: readme - document the editor preview, its route, every hook's arguments and the 1.2 upgrade
* Documentation: readme - describe the new includes layout and the engine filter
* Documentation: tests - note that no test is marked as a known defect any more
* Documentation: readme - describe the new build, test and release commands
* Documentation: design - add modernization design proposal for 1.2
* Style: query - give the reason for each tax_query and post__not_in that Plugin Check flags
* Style: query - drop phpcs ignores for a sniff the ruleset does not run
* Style: css - clear the stylelint errors in the block styles
* Style: blocks - format the block sources with the WordPress Prettier rules
* Test: i18n - check every template text in Finnish and Swedish
* Test: e2e - wait for the taxonomy sort options in the editor test
* Test: view - record the URL and filter state rules in Jest inline snapshots
* Test: e2e - add quick and single-version runs for development
* Test: e2e - poll until the archive is at rest before comparing it with the server
* Test: e2e - wait for the controls to settle after back and forward
* Test: e2e - run the editor tests one after another
* Test: e2e - cover post type term usage mode
* Test: expect - record the 1.1.1 render and navigation baseline
* Test: e2e - add Playwright matrix and interaction specs
* CI: release - publish release candidates from the rc branch
* CI: tests - run a failed test once more in CI
* CI: tests - run one WordPress version on draft pull requests and stop superseded runs
* CI: tests - upload the Playwright report when a run fails
* CI: release - let the publish job create the GitHub release
* CI: tests - run the Playwright suite on pull requests
* Maintenance: tests - say when a slow server caused a full page load
* Maintenance: tests - let a second checkout run its servers on other ports
* Maintenance: tests - run Plugin Check locally with pnpm plugin-check
* Maintenance: release - set the readme.txt stable tag to the current version
* Maintenance: lint - clear the PHPCS errors
* Maintenance: lint - clear the ESLint errors in the block sources
* Maintenance: deps - move the WordPress packages to the WordPress 7.0 lines
* Maintenance: release - publish releases with release.yml and foonver
* Maintenance: tooling - add PHPCS, EditorConfig and packaging files from the JCORE scaffold
* Maintenance: build - build the blocks from src/ with one root package
* Maintenance: playground - add Playground fixture site with seeded content

= 1.1.2 (2026-12-11) =

* Fix: helpers - let a selected child term narrow its parent

= 1.1.1 (2026-11-02) =

* CI: release - keep publishing to the dist repo

= v1.1.0 (2026-10-23) =

* Feature: post-picker - add post picker block

= v1.0.11 (2026-10-23) =

* Documentation: readme - match the readme.txt style of the other JCORE plugins

= v1.0.10 (2026-10-23) =

* Build: composer - update jcore-update dependency to v1.7.1

= v1.0.9 (2026-09-23) =

* Fix: security - harden URL parameter handling and escape block attributes
* Documentation: readme - update documentation and remove unused configs
* Maintenance: config - add foonver configuration file and update stable tag

= v1.0.8 (2026-09-09) =

* Fix: helpers - guard against non-array taxonomy filter query parameter

= v1.0.7 (2026-06-05) =

* Build: composer - update jcore-update dependency to v1.2.0

= v1.0.6 (2026-06-05) =

* Fix: plugin - lower minimum PHP version requirement to 8.1
* Build: composer - update lock file
* CI: github - update plugin publish workflow to use main branch
* CI: github - update pnpm version to 11 in push workflow

= v1.0.5 (2026-06-02) =

* Maintenance: composer - update project package name

= v1.0.4 (2026-06-02) =

* Maintenance: blocks - remove build directory from source control

= v1.0.3 (2026-06-02) =

* CI: github - add distribution repository configuration to release workflow

= v1.0.2 (2026-06-02) =

* Fix: helpers - improve taxonomy filtering and query awareness
* Fix: pagination - remove extra closing parenthesis in build_pagination_url
* Fix: helpers - ensure paged parameter is an integer and escape pagination URL
* Fix: remove unused term post type usage functionality, since it is being requeried separately.
* Refactor: cache - rename functions for conciseness in term post type usage
* Maintenance: bump plugin version to 1.0.1
* Maintenance: helpers - re-add term usage by post type cache and helper functions
* Maintenance: plugin - update header metadata with compatibility requirements

= v1.0.1 (2026-06-02) =

* Fix: pagination - escape generated URL attributes

= v1.0.0 (2026-06-02) =

* Feature: rollback version and allow workflow to correctly bump
* Feature: update - register plugin update hooks
* Feature: Overhaul CI system to use foonver and jcore-update. (BREAKING CHANGE)
* Fix: also revert version.json...
* Fix: update - add missing quotes to ABSPATH constant definition
* Fix: plugin - remove redundant Timber requirement notice
* Fix: minor improvements
* CI: github - add contents write permission to publish job
* CI: github - update reusable-plugin-publish action version
* CI: github - pin reusable publish workflow to commit hash
* Maintenance: rename zipexclude to .zipexclude
* Maintenance: git - add common files to .zipexclude
* Maintenance: rename zip_exclude.txt to .zipexclude

= v0.25.3 (2026-06-02) =

* Fix: backport and reapply XSS fix + release version 0.25.3
* Fix: pagination - escape URL output in build_pagination_url

= v0.25.2 (2026-06-01) =

* Fix: ci - Create release after tag has been created

= v0.25.1 (2026-06-01) =

* Fix: blocks - migrate CSS to SCSS for dynamic-archive and latest-posts blocks

= v0.25.0 (2026-05-21) =

* Feature: dynamic-archive - add multiselect filter type
* Fix: dynamic-archive - add keyboard support and disabled state handling to filters
* Fix: archive - add keyboard accessibility support for multiselect toggle
* Fix: i18n - use format string for remove button aria-label
* Fix: block - improve multiselect interaction handling
* CI: github - update release workflow to use conventional-changelog-action and fix zip command
* CI: github - automate release process with zip packaging and GitHub releases
* Maintenance: i18n - add missing Select... translation string

= v0.24.2 (2026-06-02) =

* Fix: pagination - escape generated URL attributes
* Fix: backport and reapply XSS fix + release version 0.24.2

= v0.24.1 (2026-05-06) =

* Fix: helpers - use regex to parse sort arguments for improved reliability

= v0.24.0 (2026-05-06) =

* Feature: i18n - update sort label and translation files
* Feature: blocks - add sort direction support for titles and taxonomies
* Feature: dynamic-archive - add sort functionality to block
* Fix: block - move filter and sort option initialization after post retrieval
* Fix: archive - update sort dropdown interactivity and context
* Refactor: dynamic-archive - consolidate styles and improve security

= v0.23.1 (2026-04-22) =

* Fix: update URL handling in helper functions to prevent XSS

= v0.23.0 (2026-04-02) =

* Feature: add backfill option to latest posts block for improved post retrieval
* Feature: add heading support to latest posts block and improve code formatting
* Maintenance: build artifacts

= v0.22.0 (2026-03-30) =

* Feature: enhance dynamic archive block with improved taxonomy filtering.
* Feature: implement caching for term usage by post type in dynamic archive
* Feature: add sorting for taxonomy terms by name in dynamic archive block

= v0.21.0 (2026-03-27) =

* Feature: correctly use a label for the search input to improve a11y.
* Fix: ensure posts are only fetched if published in dynamic-archive block
* Fix: actually allow overriding pagination by changing first path.
* Maintenance: build files
* Maintenance: update block styles and dependencies for latest posts and dynamic archive

= v0.20.0 (2026-02-23) =

* Feature: improved inherit option to actually query by current category
* Fix: Ensure taxonomies filter is applied correctly in latest posts block rendering
* Documentation: Update AGENTS.md to include project-specific notes and clarify package management instructions
* Documentation: Update AGENTS.md to clarify project details and package management

= v0.19.1 (2026-01-09) =

* Fix: Update dynamic-archive block to correctly handle post exclusion on singular pages

= v0.19.0 (2025-12-05) =

* Feature: Support taxonomy filter by slug and customizable param names
* Fix: Fix typo in interactivity state filter name.
* Build: Minify dynamic-archive block build files.

= v0.18.0 (2025-12-01) =

* Feature: Add support for relevanssi.

= v0.17.0 (2025-12-01) =

* Feature: Add "Search..." translation to Finnish and Swedish files.
* Feature: Add free text search option to filters.
* Style: Refactor edit.js to improve readability and reduce nesting.

= v0.16.4 (2025-11-19) =

* Fix: added composer installers.

= v0.16.3 (2025-11-14) =

* Fix: require v3 or v4 of ydin

= v0.16.2 (2025-11-03) =

* Fix: latest-posts - add similar filter as with dynamic-archive for the post query args

= v0.16.1 (2025-10-31) =

* Fix: Update tax query relation to use a filter for improved flexibility

= v0.16.0 (2025-09-12) =

* Feature: Add "Show all" option for radio filters and update translations. ✨ 🌐

= v0.15.1 (2025-06-11) =

* Fix: labels now also recieves an is-active class + some accessibility improvements. 🐛

= v0.15.0 (2025-06-03) =

* Feature: Remove all CSS styles from latest-posts block. 🔥

= v0.14.0 (2025-05-27) =

* Feature: dynamic-archive - add inherit attribute for dynamic archive, allowing for reading the post type from the current archive page.
* Fix: dynamic-archive - handle inherit if block is inserted into singular

= v0.13.1 (2025-05-26) =

* Fix: latest-posts - conditionally render filters panel based on related posts state 🐛

= v0.13.0 (2025-05-26) =

* Feature: latest-posts - added related posts variation. ✨
* Maintenance: deps - remove lodash

= v0.12.2 (2025-05-26) =

* Fix: blocks - add Disabled wrapper to blocks to disable interaction in the editor.

= v0.12.1 (2025-05-26) =

* Fix: workflow - update cache key to use pnpm-lock.yaml

= v0.12.0 (2025-05-26) =

* Feature: change to pnpm + add new preCommit hook to deploy

= v0.11.0 (2025-03-28) =

* Feature: Added option to show items of all languages.

= v0.10.2 (2024-12-17) =

* Fix: TaxonomyPicker - Fixed an issue that caused a crash if the taxonomy picker is used to search for values. 🐛

= v0.10.1 (2024-12-10) =

* Fix: do not make pot when building.
* Fix: Added i18n and fixed some broken domains
* Maintenance: make file can create translations. ✨

= v0.10.0 (2024-12-10) =

* Feature: finalized the first version of the latest posts block ✨
* Feature: started working on latest-posts block :sparkles:

= v0.9.0 (2024-12-03) =

* Feature: archive - Added ability to hide children for hierarchical post types :sparkles:

= v0.8.0 (2024-12-02) =

* Feature: pagination now has dots when pages are over 6

= v0.7.2 (2024-11-22) =

* Fix: minor changes and fixes for different setting combinations :bug:

= v0.7.1 (2024-11-21) =

* Fix: When terms have been set, and then unset, Gberg leaves an "empty" array, which triggered filtering. 🐛
* Maintenance: fix merge conflicts
* Maintenance: test ci 💚

= v0.7.0 (2024-11-21) =

* Feature: multiple blocks preserve state on a page. ✨
* Feature: Forced categories now work ✨
* Feature: blocks/archive - Added hierarchical filtering. ✨
* Feature: Finalize rewrite to wp-interactivity API + loads of minor fixes ✨ (BREAKING CHANGE)
* Feature: very many stuff
* Feature: finalized settings view and new settings ✨
* Feature: package updates + installed needed packages
* Feature: Started working on new filter settings ✨
* Fix: disable building for now
* Refactor: frontend - Cleanup external dependencies (htmx + alpine) ♻️
* Refactor: Settings refactored ♻️
* CI: fix push target 💚
* CI: Fix cache + use npm
* CI: Fix CI build issues 💚
* CI: Add build step to correctly build files when a pull request is created. 👷
* Maintenance: build and commit blocks on release ✨
* Maintenance: cleanup imports 🗑

= v0.6.6 (2024-09-30) =

* Fix: use block attributes + add support for alignment

= v0.6.5 (2024-09-25) =

* Fix: gutenberg - fix an issue fetching CPTs :bug:

= v0.6.4 (2024-09-25) =

* Fix: pagination - Fixed issues when pagination is disabled and pagination + filtering not working together 🐛

= v0.6.3 (2024-09-25) =

* Fix: Some defaults added to prevent issues when first adding the block. 🐛

= v0.6.2 (2024-09-25) =

* Fix: lock ydin to 3.7.2 ⬆️

= v0.6.1 (2024-09-25) =

* Fix: masonry grid class name fixed 🐛

= v0.6.0 (2024-09-25) =

* Feature: block - Added load more functionality for the block. ✨

= v0.5.0 (2024-09-25) =

* Feature: Dynamic archive made dynamic courtesy of HTMX ✨
* Feature: Dynamic archive made dynamic courtesy of HTMX ✨ (BREAKING CHANGE)

= v0.4.1 (2024-09-25) =

* Fix: renderblocks class added for now.

= v0.4.0 (2024-09-25) =

* Feature: gutenberg - Added basic version of dynamic archive block ✨
* Feature: gutenberg - multi block functionality and loading added ✨
* Refactor: Move blocks one dir up
* Build: Added built gutenberg files 📦

= v0.3.0 (2024-09-24) =

* Feature: updated jcore-dynamic archive to be a plugin. ✨

= v0.2.1 (2024-09-24) =

* Fix: composer namespace updated to match the used namespace 🐛

= v0.2.0 (2024-09-24) =

* Feature: repo - Repo is now free of template stuff and ready to be deployed 🚀
* Fix: composer.lock updated to work correctly 🐛
* CI: allow secrets to be inherited
* CI: use the correct tag 💚
* Initial commit
