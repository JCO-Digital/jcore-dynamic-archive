<?php
/**
 * Terms in use per post type.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Which terms of a taxonomy the posts of one post type use, cached.
 *
 * Used when `jcore_dynamic_archive_use_post_type_term_usage` is on: a taxonomy shared by several
 * post types then only offers the terms the archive's own post type uses. The lookup is cached
 * in a transient (or the object cache when there is one) and invalidated when posts or their
 * terms change.
 */
final class Term_Usage {

	/**
	 * Object cache group.
	 */
	public const CACHE_GROUP = 'jcore_dynamic_archive_term_pt';

	/**
	 * Option holding the cache version; bumping it invalidates every key.
	 */
	public const VERSION_OPTION = 'jcore_dynamic_archive_term_pt_usage_version';

	/**
	 * Prefix of the cache keys (and so of the transient names).
	 */
	public const KEY_PREFIX = 'jcore_tpu_';

	/**
	 * Stores a value in the cache.
	 *
	 * @param string $key   The cache key.
	 * @param mixed  $value The value to store.
	 * @param int    $ttl   The cache TTL.
	 *
	 * @return void
	 */
	public static function cache_value( string $key, mixed $value, int $ttl ): void {
		if ( ! wp_using_ext_object_cache() ) {
			set_transient( $key, $value, $ttl );
		} else {
			wp_cache_set( $key, $value, self::CACHE_GROUP, $ttl );
		}
	}

	/**
	 * Gets a value from the cache.
	 *
	 * @param string $key The cache key.
	 *
	 * @return mixed
	 */
	public static function cached_value( string $key ): mixed {
		if ( ! wp_using_ext_object_cache() ) {
			return get_transient( $key );
		}

		return wp_cache_get( $key, self::CACHE_GROUP );
	}

	/**
	 * Gets the cache key version.
	 *
	 * @return int
	 */
	public static function cache_version(): int {
		$version = absint( get_option( self::VERSION_OPTION, 1 ) );
		if ( $version < 1 ) {
			$version = 1;
			update_option( self::VERSION_OPTION, $version, false );
		}

		return $version;
	}

	/**
	 * Builds the cache key of a taxonomy and post type pair.
	 *
	 * @param string $taxonomy  The taxonomy name.
	 * @param string $post_type The post type name.
	 *
	 * @return string
	 */
	public static function cache_key( string $taxonomy, string $post_type ): string {
		$version = self::cache_version();

		return self::KEY_PREFIX . md5( $version . '|' . $taxonomy . '|' . $post_type );
	}

	/**
	 * Gets the cache TTL.
	 *
	 * @param string $taxonomy  The taxonomy name.
	 * @param string $post_type The post type name.
	 *
	 * @return int
	 */
	public static function cache_ttl( string $taxonomy, string $post_type ): int {
		$ttl = (int) apply_filters(
			'jcore_dynamic_archive_term_post_type_usage_cache_ttl',
			DAY_IN_SECONDS,
			$taxonomy,
			$post_type
		);

		return $ttl > 0 ? $ttl : DAY_IN_SECONDS;
	}

	/**
	 * Returns the ids of the terms used by a post type within a taxonomy.
	 *
	 * @param string $taxonomy  The taxonomy name.
	 * @param string $post_type The post type name.
	 *
	 * @return int[]
	 */
	public static function term_ids( string $taxonomy, string $post_type ): array {
		global $wpdb;

		if ( ! taxonomy_exists( $taxonomy ) || ! post_type_exists( $post_type ) ) {
			return array();
		}

		$cache_key = self::cache_key( $taxonomy, $post_type );
		$cached    = self::cached_value( $cache_key );
		if ( is_array( $cached ) ) {
			return array_values( array_map( 'absint', $cached ) );
		}

		$post_statuses = array_keys( get_post_stati( array( 'public' => true ) ) );
		$post_statuses = apply_filters(
			'jcore_dynamic_archive_term_post_type_usage_post_statuses',
			$post_statuses,
			$taxonomy,
			$post_type
		);
		if ( ! is_array( $post_statuses ) || empty( $post_statuses ) ) {
			$post_statuses = array( 'publish' );
		}
		$post_statuses = array_values( array_filter( array_map( 'sanitize_key', $post_statuses ) ) );
		if ( empty( $post_statuses ) ) {
			$post_statuses = array( 'publish' );
		}

		$placeholders = implode( ', ', array_fill( 0, count( $post_statuses ), '%s' ) );
		$query        = "
		SELECT DISTINCT tt.term_id
		FROM {$wpdb->term_relationships} tr
		INNER JOIN {$wpdb->term_taxonomy} tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
		INNER JOIN {$wpdb->posts} p ON p.ID = tr.object_id
		WHERE tt.taxonomy = %s
		AND p.post_type = %s
		AND p.post_status IN ($placeholders)
	";
		$args         = array_merge( array( $taxonomy, $post_type ), $post_statuses );
		$prepared     = $wpdb->prepare( $query, $args ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $query only interpolates table names and %s placeholders.
		$term_ids     = $prepared ? $wpdb->get_col( $prepared ) : array(); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Prepared above; cached in a transient below.
		$term_ids     = array_values( array_unique( array_map( 'absint', $term_ids ) ) );

		$ttl = self::cache_ttl( $taxonomy, $post_type );
		self::cache_value( $cache_key, $term_ids, $ttl );

		return $term_ids;
	}

	/**
	 * Checks whether a term is in use for a post type.
	 *
	 * @param int    $term_id   The term ID.
	 * @param string $taxonomy  The taxonomy name.
	 * @param string $post_type The post type name.
	 *
	 * @return bool
	 */
	public static function is_in_use( int $term_id, string $taxonomy, string $post_type ): bool {
		return in_array( absint( $term_id ), self::term_ids( $taxonomy, $post_type ), true );
	}

	/**
	 * Invalidates the cache of a taxonomy and post type pair.
	 *
	 * Without a taxonomy and post type, every key is invalidated by bumping the cache version.
	 *
	 * @param string|null $taxonomy  The taxonomy name.
	 * @param string|null $post_type The post type name.
	 *
	 * @return void
	 */
	public static function invalidate( ?string $taxonomy = null, ?string $post_type = null ): void {
		if ( null === $taxonomy && null === $post_type ) {
			update_option( self::VERSION_OPTION, self::cache_version() + 1, false );
			return;
		}

		if ( empty( $taxonomy ) || empty( $post_type ) ) {
			return;
		}

		$cache_key = self::cache_key( $taxonomy, $post_type );
		delete_transient( $cache_key );
		wp_cache_delete( $cache_key, self::CACHE_GROUP );
	}

	/**
	 * Invalidates the cache of every taxonomy attached to a post type.
	 *
	 * @param string $post_type The post type name.
	 *
	 * @return void
	 */
	public static function invalidate_for_post_type( string $post_type ): void {
		if ( ! post_type_exists( $post_type ) ) {
			return;
		}

		$taxonomies = get_object_taxonomies( $post_type, 'names' );
		foreach ( $taxonomies as $taxonomy ) {
			self::invalidate( $taxonomy, $post_type );
		}
	}

	/**
	 * Invalidates on post save.
	 *
	 * @param int      $post_id The post ID.
	 * @param \WP_Post $post    The post object.
	 * @param bool     $update  Whether this is an existing post being updated.
	 *
	 * @return void
	 */
	public static function on_save_post( int $post_id, \WP_Post $post, bool $update ): void {
		unset( $update );

		if ( wp_is_post_autosave( $post_id ) || wp_is_post_revision( $post_id ) ) {
			return;
		}

		self::invalidate_for_post_type( $post->post_type );
	}

	/**
	 * Invalidates on post deletion.
	 *
	 * @param int           $post_id The post ID.
	 * @param \WP_Post|null $post    The post object.
	 *
	 * @return void
	 */
	public static function on_deleted_post( int $post_id, ?\WP_Post $post = null ): void {
		$post_type = $post instanceof \WP_Post ? $post->post_type : get_post_type( $post_id );
		if ( ! is_string( $post_type ) || '' === $post_type ) {
			return;
		}

		self::invalidate_for_post_type( $post_type );
	}

	/**
	 * Invalidates when the terms of a post change.
	 *
	 * @param int          $object_id  The object ID.
	 * @param int[]|string $terms      The terms.
	 * @param int[]        $tt_ids     The term taxonomy IDs.
	 * @param string       $taxonomy   The taxonomy.
	 * @param bool         $append     Whether to append terms.
	 * @param int[]        $old_tt_ids Old term taxonomy IDs.
	 *
	 * @return void
	 */
	public static function on_set_object_terms( int $object_id, $terms, array $tt_ids, string $taxonomy, bool $append, array $old_tt_ids ): void {
		unset( $terms, $tt_ids, $append, $old_tt_ids );

		$post_type = get_post_type( $object_id );
		if ( ! is_string( $post_type ) || '' === $post_type ) {
			return;
		}

		self::invalidate( $taxonomy, $post_type );
	}
}
