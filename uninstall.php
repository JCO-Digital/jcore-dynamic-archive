<?php
/**
 * Removes everything the plugin stored when it is deleted.
 *
 * @package Jcore\DynamicArchive
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

/**
 * Deletes the plugin's caches on the current site: the term usage cache and the cache of the
 * author, date and meta filter options, each a version option and transients.
 *
 * Names are spelled out rather than read from the classes so this file stands alone, as
 * uninstall.php runs without the plugin loaded (see Filters\Term_Usage).
 *
 * @return void
 */
function jcore_dynamic_archive_uninstall_site(): void {
	global $wpdb;

	delete_option( 'jcore_dynamic_archive_term_pt_usage_version' );
	delete_option( 'jcore_dynamic_archive_filter_options_version' );

	// The cache keys are hashes (jcore_tpu_{md5}, jcore_dafo_{md5}), so the transients are found by prefix.
	foreach ( array( 'jcore_tpu_', 'jcore_dafo_' ) as $prefix ) {
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- One-off cleanup of the plugin's own transients.
		$wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s",
				$wpdb->esc_like( '_transient_' . $prefix ) . '%',
				$wpdb->esc_like( '_transient_timeout_' . $prefix ) . '%'
			)
		);
	}
}

if ( is_multisite() ) {
	$jcore_dynamic_archive_site_ids = get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	);

	foreach ( $jcore_dynamic_archive_site_ids as $jcore_dynamic_archive_site_id ) {
		switch_to_blog( (int) $jcore_dynamic_archive_site_id );
		jcore_dynamic_archive_uninstall_site();
		restore_current_blog();
	}
} else {
	jcore_dynamic_archive_uninstall_site();
}

// With a persistent object cache the lookups live in their own group instead of transients. The
// opt-in output cache (Render\Output_Cache) only ever uses the object cache.
if ( function_exists( 'wp_cache_supports' ) && wp_cache_supports( 'flush_group' ) ) {
	wp_cache_flush_group( 'jcore_dynamic_archive_term_pt' );
	wp_cache_flush_group( 'jcore_dynamic_archive_filter_options' );
	wp_cache_flush_group( 'jcore_dynamic_archive_output' );
}
