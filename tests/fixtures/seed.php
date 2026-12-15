<?php
/**
 * Deterministic seed for the Playground fixture site.
 *
 * Run once by .wp/blueprint.json on a fresh install. Everything is fixed: ids, titles, slugs,
 * dates, authors, terms and meta. Nothing is random and nothing depends on the current time,
 * so every WordPress version gets byte-identical content and the expect snapshots can be shared.
 *
 * Fixed id ranges (the snapshots depend on them, change them only together with the snapshots):
 *   users  2-7      (the installer creates admin as 1; 5 only has a draft event; 6 is a
 *                   subscriber and 7 an editor, for the preview tests)
 *   terms  10-43    (inserted with explicit ids, see fixture_term()); 50 in fixture_internal,
 *                   a taxonomy that is not public, on the even posts
 *   posts  101-130  (post type post)
 *   projects 201-214 (post type project, hierarchical)
 *   events 301-311  (post type event, 2024 to 2026, for the author, date and meta filters; 310 is
 *                   a draft and 311 private, which no list may show)
 *   notes  401      (post type fixture_note, which is not public)
 *   ties   501-509  (post type tie: all published at the same second)
 *   pages  900-924
 *
 * @package Jcore\DynamicArchive\Tests
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Stops the seed with a clear message.
 *
 * @param string $message What went wrong.
 */
function jcore_da_fixture_fail( string $message ): void {
	echo 'Fixture seed failed: ' . $message . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	throw new RuntimeException( 'Fixture seed failed: ' . $message );
}

/**
 * Inserts a term with a fixed id, so term ids do not depend on what the installer created.
 *
 * @param int    $id       Term id (also used as term_taxonomy_id).
 * @param string $taxonomy Taxonomy.
 * @param string $name     Name.
 * @param string $slug     Slug.
 * @param int    $parent   Parent term id.
 */
function jcore_da_fixture_term( int $id, string $taxonomy, string $name, string $slug, int $parent = 0 ): void {
	global $wpdb;
	// phpcs:disable WordPress.DB.DirectDatabaseQuery
	$wpdb->insert(
		$wpdb->terms,
		array(
			'term_id'    => $id,
			'name'       => $name,
			'slug'       => $slug,
			'term_group' => 0,
		)
	);
	$wpdb->insert(
		$wpdb->term_taxonomy,
		array(
			'term_taxonomy_id' => $id,
			'term_id'          => $id,
			'taxonomy'         => $taxonomy,
			'description'      => '',
			'parent'           => $parent,
			'count'            => 0,
		)
	);
	// phpcs:enable
	clean_term_cache( $id, $taxonomy );
	$term = get_term( $id, $taxonomy );
	if ( ! $term instanceof WP_Term || $term->slug !== $slug ) {
		jcore_da_fixture_fail( "term $id ($taxonomy/$slug) was not created" );
	}
}

/**
 * Inserts a post with a fixed id.
 *
 * @param array $data Post data, must contain import_id.
 * @param array $terms Taxonomy => term ids.
 * @param array $meta Meta key => value.
 *
 * @return int
 */
function jcore_da_fixture_post( array $data, array $terms = array(), array $meta = array() ): int {
	$data = array_merge(
		array(
			'post_status'    => 'publish',
			'comment_status' => 'closed',
			'ping_status'    => 'closed',
		),
		$data
	);
	if ( empty( $data['post_date_gmt'] ) ) {
		$data['post_date_gmt'] = $data['post_date'];
	}
	$id = wp_insert_post( wp_slash( $data ), true );
	if ( is_wp_error( $id ) ) {
		jcore_da_fixture_fail( $id->get_error_message() );
	}
	if ( (int) $id !== (int) $data['import_id'] ) {
		jcore_da_fixture_fail( "post {$data['post_name']} got id $id instead of {$data['import_id']}" );
	}
	foreach ( $terms as $taxonomy => $ids ) {
		$set = wp_set_object_terms( $id, array_map( 'intval', $ids ), $taxonomy );
		if ( is_wp_error( $set ) ) {
			jcore_da_fixture_fail( $set->get_error_message() );
		}
	}
	foreach ( $meta as $key => $value ) {
		update_post_meta( $id, $key, $value );
	}
	return (int) $id;
}

// Runs without a logged-in user; keep kses from touching block markup.
kses_remove_filters();

/*
 * Site settings.
 */
update_option( 'blogname', 'Dynamic Archive Fixtures' );
update_option( 'blogdescription', '' );
update_option( 'timezone_string', 'UTC' );
update_option( 'gmt_offset', 0 );
update_option( 'date_format', 'Y-m-d' );
update_option( 'time_format', 'H:i' );
update_option( 'start_of_week', 1 );
update_option( 'posts_per_page', 5 );
update_option( 'permalink_structure', '/%postname%/' );
update_option( 'default_comment_status', 'closed' );
update_option( 'blog_public', 0 );

/*
 * Remove the installer's sample content so only fixture content exists.
 */
foreach ( get_posts(
	array(
		'post_type'   => array( 'post', 'page' ),
		'post_status' => 'any',
		'numberposts' => -1,
		'fields'      => 'ids',
	)
) as $default_post_id ) {
	wp_delete_post( $default_post_id, true );
}

/*
 * Authors.
 */
$jcore_da_authors = array(
	2 => array( 'ada', 'Ada Fixture' ),
	3 => array( 'ben', 'Ben Fixture' ),
	4 => array( 'cy', 'Cy Fixture' ),
	5 => array( 'dee', 'Dee Fixture' ),
);
foreach ( $jcore_da_authors as $expected_id => [ $login, $display_name ] ) {
	$user_id = wp_insert_user(
		array(
			'user_login'      => $login,
			'user_pass'       => 'fixture-password',
			'user_email'      => $login . '@example.test',
			'display_name'    => $display_name,
			'nickname'        => $display_name,
			'user_nicename'   => $login,
			'role'            => 'author',
			'user_registered' => '2024-01-01 00:00:00',
		)
	);
	if ( is_wp_error( $user_id ) || (int) $user_id !== $expected_id ) {
		jcore_da_fixture_fail( "user $login did not get id $expected_id" );
	}
}

// The preview tests log in as these two, so their logins never overlap with the admin logins of
// the other editor tests: a subscriber, who cannot edit posts, and an editor.
$jcore_da_preview_users = array(
	6 => array( 'sam', 'Sam Fixture', 'subscriber' ),
	7 => array( 'eve', 'Eve Fixture', 'editor' ),
);
foreach ( $jcore_da_preview_users as $expected_id => [ $login, $display_name, $role ] ) {
	$user_id = wp_insert_user(
		array(
			'user_login'      => $login,
			'user_pass'       => 'fixture-password',
			'user_email'      => $login . '@example.test',
			'display_name'    => $display_name,
			'nickname'        => $display_name,
			'user_nicename'   => $login,
			'role'            => $role,
			'user_registered' => '2024-01-01 00:00:00',
		)
	);
	if ( is_wp_error( $user_id ) || (int) $user_id !== $expected_id ) {
		jcore_da_fixture_fail( "user $login did not get id $expected_id" );
	}
}

/*
 * Terms. category and topic are hierarchical, post_tag and material are flat.
 */
$jcore_da_terms = array(
	// Category: two parents with children, one parent without.
	array( 10, 'category', 'News', 'news', 0 ),
	array( 11, 'category', 'Local news', 'news-local', 10 ),
	array( 12, 'category', 'World news', 'news-world', 10 ),
	array( 13, 'category', 'Guides', 'guides', 0 ),
	array( 14, 'category', 'Beginner guides', 'guides-beginner', 13 ),
	array( 15, 'category', 'Advanced guides', 'guides-advanced', 13 ),
	array( 16, 'category', 'Events', 'events', 0 ),
	// Tags.
	array( 20, 'post_tag', 'Alpha', 'alpha', 0 ),
	array( 21, 'post_tag', 'Beta', 'beta', 0 ),
	array( 22, 'post_tag', 'Gamma', 'gamma', 0 ),
	array( 23, 'post_tag', 'Delta', 'delta', 0 ),
	// Topic (hierarchical, post and project).
	array( 30, 'topic', 'Design', 'design', 0 ),
	array( 31, 'topic', 'Print', 'design-print', 30 ),
	array( 32, 'topic', 'Web', 'design-web', 30 ),
	array( 33, 'topic', 'Engineering', 'engineering', 0 ),
	array( 34, 'topic', 'Backend', 'engineering-backend', 33 ),
	array( 35, 'topic', 'Frontend', 'engineering-frontend', 33 ),
	// Material (flat, post and project).
	array( 40, 'material', 'Wood', 'wood', 0 ),
	array( 41, 'material', 'Steel', 'steel', 0 ),
	array( 42, 'material', 'Glass', 'glass', 0 ),
	array( 43, 'material', 'Paper', 'paper', 0 ),
	array( 50, 'fixture_internal', 'Internal memo', 'internal-memo', 0 ),
);
foreach ( $jcore_da_terms as [ $term_id, $taxonomy, $name, $slug, $parent ] ) {
	jcore_da_fixture_term( $term_id, $taxonomy, $name, $slug, $parent );
}
foreach ( array( 'category', 'post_tag', 'topic', 'material' ) as $taxonomy ) {
	delete_option( "{$taxonomy}_children" );
	clean_taxonomy_cache( $taxonomy );
}

/*
 * Posts 101-130. Titles come from a fixed word list in an order unrelated to the dates, so
 * title sort and date sort give different results.
 */
$jcore_da_words = array( 'Aurora', 'Birch', 'Cobalt', 'Dune', 'Ember', 'Fjord', 'Granite', 'Harbor', 'Indigo', 'Juniper', 'Kelp', 'Lumen', 'Meadow', 'Nimbus', 'Orchid', 'Pebble', 'Quartz', 'Ripple', 'Sable', 'Tundra', 'Umber', 'Velvet', 'Willow', 'Xenon', 'Yarrow', 'Zephyr', 'Amber', 'Basalt', 'Cinder', 'Drift' );
$jcore_da_cities = array( 'Northport', 'Eastvale', 'Southby' );
for ( $i = 1; $i <= 30; $i++ ) {
	$word       = $jcore_da_words[ ( $i * 7 ) % 30 ];
	$categories = array( array( 11 ), array( 12 ), array( 14 ), array( 15 ), array( 16 ) )[ $i % 5 ];
	if ( 0 === $i % 7 ) {
		// A few posts sit in a parent category directly.
		$categories[] = in_array( 11, $categories, true ) || in_array( 12, $categories, true ) ? 10 : 13;
	}
	$tags = array( 20 + ( $i % 4 ) );
	if ( 0 === $i % 6 ) {
		$tags[] = 22 === $tags[0] ? 23 : 22;
	}
	$day = gmdate( 'Y-m-d', gmmktime( 0, 0, 0, 1, 1, 2025 ) + ( $i * 3 * DAY_IN_SECONDS ) );
	jcore_da_fixture_post(
		array(
			'import_id'    => 100 + $i,
			'post_type'    => 'post',
			'post_title'   => "$word notes",
			'post_name'    => strtolower( $word ) . '-notes',
			'post_content' => "<!-- wp:paragraph -->\n<p>Fixture post $i about " . strtolower( $word ) . ( 0 === $i % 5 ? ' and the lighthouse' : '' ) . ".</p>\n<!-- /wp:paragraph -->",
			'post_excerpt' => "Excerpt of fixture post $i.",
			'post_date'    => sprintf( '%s %02d:00:00', $day, 8 + ( $i % 9 ) ),
			'post_author'  => 2 + ( $i % 3 ),
		),
		array(
			'category'         => $categories,
			'post_tag'         => $tags,
			'topic'            => array( array( 31 ), array( 32 ), array( 34 ), array( 35 ) )[ $i % 4 ],
			'material'         => 0 === $i % 3 ? array() : array( 40 + ( $i % 4 ) ),
			'fixture_internal' => 0 === $i % 2 ? array( 50 ) : array(),
		),
		array(
			'fixture_rating' => ( ( $i * 37 ) % 5 ) + 1,
			'fixture_city'   => $jcore_da_cities[ $i % 3 ],
		)
	);
}
update_option( 'sticky_posts', array( 103, 117, 125 ) );

/*
 * Projects 201-214. 213 and 214 are children of 201. 205 hosts the related latest-posts blocks.
 */
$jcore_da_projects = array(
	// id, slug, title, topic ids, material ids, parent.
	array( 201, 'harbor-bridge', 'Harbor bridge', array( 34 ), array( 41 ), 0 ),
	array( 202, 'paper-lantern', 'Paper lantern', array( 31 ), array( 43 ), 0 ),
	array( 203, 'glass-pavilion', 'Glass pavilion', array( 32 ), array( 42 ), 0 ),
	array( 204, 'timber-hall', 'Timber hall', array( 34 ), array( 40 ), 0 ),
	array( 205, 'lighthouse-poster', 'Lighthouse poster', array( 31 ), array( 43 ), 0 ),
	array( 206, 'signal-app', 'Signal app', array( 35 ), array(), 0 ),
	array( 207, 'steel-frame', 'Steel frame', array( 34 ), array( 41 ), 0 ),
	array( 208, 'print-catalogue', 'Print catalogue', array( 31 ), array( 43 ), 0 ),
	array( 209, 'web-shop', 'Web shop', array( 32, 35 ), array(), 0 ),
	array( 210, 'wooden-bench', 'Wooden bench', array( 30 ), array( 40 ), 0 ),
	array( 211, 'data-pipeline', 'Data pipeline', array( 34 ), array(), 0 ),
	array( 212, 'glass-facade', 'Glass facade', array( 33 ), array( 42, 41 ), 0 ),
	array( 213, 'bridge-lighting', 'Bridge lighting', array( 35 ), array( 42 ), 201 ),
	array( 214, 'bridge-railings', 'Bridge railings', array( 34 ), array( 41 ), 201 ),
);
foreach ( $jcore_da_projects as $n => [ $project_id, $slug, $title, $topics, $materials, $parent ] ) {
	$content = "<!-- wp:paragraph -->\n<p>Fixture project $title.</p>\n<!-- /wp:paragraph -->";
	if ( 205 === $project_id ) {
		$content .= "\n\n<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">Related, with backfill</h2>\n<!-- /wp:heading -->"
			. "\n\n<!-- wp:jcore/latest-posts {\"related\":true,\"backfill\":true,\"postsPerPage\":5,\"heading\":\"Related projects\"} /-->"
			. "\n\n<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">Related, no backfill</h2>\n<!-- /wp:heading -->"
			. "\n\n<!-- wp:jcore/latest-posts {\"related\":true,\"postsPerPage\":5,\"columns\":2} /-->";
	}
	jcore_da_fixture_post(
		array(
			'import_id'    => $project_id,
			'post_type'    => 'project',
			'post_title'   => $title,
			'post_name'    => $slug,
			'post_content' => $content,
			'post_parent'  => $parent,
			'menu_order'   => $n,
			'post_date'    => sprintf( '2025-03-%02d 12:00:00', $n + 1 ),
			'post_author'  => 2 + ( $n % 3 ),
		),
		array(
			'topic'    => $topics,
			'material' => $materials,
		),
		array(
			'fixture_rating' => ( $n % 5 ) + 1,
			'fixture_city'   => $jcore_da_cities[ $n % 3 ],
		)
	);
}

/*
 * Events 301-310, for the author, date and meta filters: several years, two authors with
 * published events (Ada and Ben; Cy has posts and projects but no events), and a draft by Dee
 * that no filter may offer.
 *
 * Meta: event_city (allowed for meta filters by the fixture plugin; none on 309, "Hidden" only on
 * the draft), _event_code (protected but allowed by name), _event_secret (protected, not allowed)
 * and event_notes (not allowed).
 */
$jcore_da_events = array(
	// id, slug, title, date, author, status, meta.
	array( 301, 'spring-fair', 'Spring fair', '2024-04-12 10:00:00', 2, 'publish', array( 'event_city' => 'Northport', '_event_code' => 'A1', '_event_secret' => 'alpha', 'event_notes' => 'Bring a coat' ) ),
	array( 302, 'harbor-run', 'Harbor run', '2024-09-03 09:00:00', 3, 'publish', array( 'event_city' => 'Eastvale', '_event_code' => 'B2', '_event_secret' => 'beta' ) ),
	array( 303, 'winter-market', 'Winter market', '2024-12-14 12:00:00', 2, 'publish', array( 'event_city' => 'Port & Bay', '_event_code' => 'A1' ) ),
	array( 304, 'book-swap', 'Book swap', '2025-02-08 14:00:00', 3, 'publish', array( 'event_city' => 'Northport', '_event_code' => 'C3' ) ),
	array( 305, 'jazz-night', 'Jazz night', '2025-02-22 20:00:00', 2, 'publish', array( 'event_city' => 'Eastvale' ) ),
	array( 306, 'garden-day', 'Garden day', '2025-06-15 11:00:00', 3, 'publish', array( 'event_city' => 'Port & Bay' ) ),
	array( 307, 'film-club', 'Film club', '2025-10-04 18:00:00', 2, 'publish', array( 'event_city' => 'Northport' ) ),
	array( 308, 'new-year-walk', 'New year walk', '2026-01-01 13:00:00', 3, 'publish', array( 'event_city' => 'Eastvale' ) ),
	array( 309, 'craft-fair', 'Craft fair', '2026-03-21 10:00:00', 2, 'publish', array() ),
	array( 310, 'draft-gala', 'Draft gala', '2023-05-05 19:00:00', 5, 'draft', array( 'event_city' => 'Hidden' ) ),
	array( 311, 'private-briefing', 'Private briefing', '2025-05-05 09:00:00', 2, 'private', array() ),
);
foreach ( $jcore_da_events as [ $event_id, $slug, $title, $date, $author, $status, $event_meta ] ) {
	jcore_da_fixture_post(
		array(
			'import_id'    => $event_id,
			'post_type'    => 'event',
			'post_title'   => $title,
			'post_name'    => $slug,
			'post_content' => "<!-- wp:paragraph -->\n<p>Fixture event $title.</p>\n<!-- /wp:paragraph -->",
			'post_date'    => $date,
			'post_author'  => $author,
			'post_status'  => $status,
		),
		array(),
		$event_meta
	);
}

// Values a meta filter must not offer: a second value of 307 with HTML in it, and a serialized
// one on 306. Filtering by 307's other value still finds it.
add_post_meta( 307, 'event_city', '<b>Bold</b> town' );
add_post_meta( 306, 'event_city', array( 'not', 'a', 'string' ) );

/*
 * A published post of a post type that is not public: no block, and no preview, may list it.
 */
jcore_da_fixture_post(
	array(
		'import_id'    => 401,
		'post_type'    => 'fixture_note',
		'post_title'   => 'Secret note',
		'post_name'    => 'secret-note',
		'post_content' => "<!-- wp:paragraph -->\n<p>Fixture note that is not public.</p>\n<!-- /wp:paragraph -->",
		'post_date'    => '2025-03-03 10:00:00',
		'post_author'  => 1,
	)
);

/*
 * Ties 501-509: posts that share one publish time, as imported posts often do. The date cannot
 * order them, so the database may list them differently from one query to the next.
 */
foreach ( array( 'Mango', 'Apple', 'Quince', 'Banana', 'Olive', 'Cherry', 'Lemon', 'Fig', 'Kiwi' ) as $n => $title ) {
	jcore_da_fixture_post(
		array(
			'import_id'    => 501 + $n,
			'post_type'    => 'tie',
			'post_title'   => $title,
			'post_name'    => strtolower( $title ),
			'post_content' => "<!-- wp:paragraph -->\n<p>Fixture tie $title.</p>\n<!-- /wp:paragraph -->",
			'post_date'    => '2025-01-15 09:00:00',
			'post_author'  => 1,
		)
	);
}

/*
 * Fixture pages. Block markup lives in tests/fixtures/pages/<slug>.html. Meta switches the test
 * modes of the fixture mu-plugin.
 */
$jcore_da_pages = array(
	// id, slug, title, meta.
	array( 900, 'fixtures', 'Fixtures', array() ),
	array( 901, 'all-controls', 'All filter controls', array() ),
	array( 902, 'two-archives', 'Two archives', array() ),
	array( 903, 'load-more', 'Load more', array() ),
	array( 904, 'numbered', 'Numbered pagination', array() ),
	array( 905, 'slug-mode', 'Slug mode', array( '_jcore_da_fixture_slug_mode' => '1' ) ),
	array( 906, 'faceted', 'Faceted filters', array( '_jcore_da_fixture_faceted' => '1' ) ),
	array( 907, 'forced-terms', 'Forced terms', array() ),
	array( 908, 'latest-posts', 'Latest posts', array() ),
	array( 909, 'post-picker', 'Post picker', array() ),
	array( 910, 'override-numbered', 'Pagination override', array() ),
	array( 911, 'slug-faceted', 'Slug mode and faceted', array( '_jcore_da_fixture_slug_mode' => '1', '_jcore_da_fixture_faceted' => '1' ) ),
	array( 912, 'term-usage', 'Term usage by post type', array( '_jcore_da_fixture_term_usage' => '1' ) ),
	array( 913, 'extensions', 'Extension points', array() ),
	array( 914, 'registered-sort', 'Registered sort option', array() ),
	array( 915, 'author-filter', 'Author filter', array() ),
	array( 916, 'editor-filters', 'Filters set in the editor', array() ),
	array( 917, 'date-filter', 'Date filter', array() ),
	array( 918, 'meta-filter', 'Meta filter', array() ),
	array( 919, 'meta-not-allowed', 'Meta filters that are not allowed', array() ),
	array( 920, 'mixed-filters', 'Taxonomy, author, date and meta filters', array() ),
	array( 921, 'meta-cache', 'Meta filter cache', array() ),
	array( 922, 'editor-preview', 'Live editor preview', array() ),
	array( 923, 'load-more-sticky', 'Load more with sticky posts', array() ),
	array( 924, 'load-more-ties', 'Load more with posts of one publish time', array() ),
);
$jcore_da_pages_dir = __DIR__ . '/pages';
foreach ( $jcore_da_pages as [ $page_id, $slug, $title, $meta ] ) {
	$file = "$jcore_da_pages_dir/$slug.html";
	if ( ! is_readable( $file ) ) {
		jcore_da_fixture_fail( "missing page markup $file" );
	}
	jcore_da_fixture_post(
		array(
			'import_id'    => $page_id,
			'post_type'    => 'page',
			'post_title'   => $title,
			'post_name'    => $slug,
			'post_content' => trim( (string) file_get_contents( $file ) ), // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			'post_date'    => '2024-12-01 00:00:00',
			'post_author'  => 1,
			'menu_order'   => $page_id - 900,
		),
		array(),
		$meta
	);
}
update_option( 'show_on_front', 'page' );
update_option( 'page_on_front', 900 );

flush_rewrite_rules( false );

// Playground already answers HTTP while the blueprint runs. The suite waits for this flag (see
// the environment route in the fixture mu-plugin) so no test sees a half-seeded site.
update_option( 'jcore_da_fixture_seeded', '1' );

echo "Fixture seed complete.\n";
