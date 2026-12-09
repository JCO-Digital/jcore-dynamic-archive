<?php // phpcs:ignore WordPress.Files.FileName.InvalidClassFileName

namespace Jcore\DynamicArchive\Helpers;

use Jcore\DynamicArchive\Filters\Term_Usage;

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Exit if accessed directly.
}

const TERM_POST_TYPE_USAGE_CACHE_GROUP    = Term_Usage::CACHE_GROUP;
const TERM_POST_TYPE_USAGE_VERSION_OPTION = Term_Usage::VERSION_OPTION;

/**
 * Stores a value in the cache.
 *
 * @param string $key The cache key.
 * @param mixed  $value The value to store.
 * @param int    $ttl The cache TTL.
 *
 * @return void
 */
function cache_usage_value( string $key, mixed $value, int $ttl ): void {
	Term_Usage::cache_value( $key, $value, $ttl );
}

/**
 * Gets a value from the cache.
 *
 * @param string $key The cache key.
 *
 * @return mixed
 */
function get_cached_usage_value( string $key ): mixed {
	return Term_Usage::cached_value( $key );
}

/**
 * Gets the cache key version for term usage by post type.
 *
 * @return int
 */
function get_usage_cache_version(): int {
	return Term_Usage::cache_version();
}

/**
 * Builds a cache key for term usage by post type.
 *
 * @param string $taxonomy The taxonomy name.
 * @param string $post_type The post type name.
 *
 * @return string
 */
function get_usage_cache_key( string $taxonomy, string $post_type ): string {
	return Term_Usage::cache_key( $taxonomy, $post_type );
}

/**
 * Gets the cache ttl for term usage by post type.
 *
 * @param string $taxonomy The taxonomy name.
 * @param string $post_type The post type name.
 *
 * @return int
 */
function get_usage_cache_ttl( string $taxonomy, string $post_type ): int {
	return Term_Usage::cache_ttl( $taxonomy, $post_type );
}

/**
 * Returns term IDs used by a specific post type within a taxonomy.
 *
 * @param string $taxonomy The taxonomy name.
 * @param string $post_type The post type name.
 *
 * @return int[]
 */
function get_term_ids_in_use_for_post_type( string $taxonomy, string $post_type ): array {
	return Term_Usage::term_ids( $taxonomy, $post_type );
}

/**
 * Checks whether a term is in use for a specific post type.
 *
 * @param int    $term_id The term ID.
 * @param string $taxonomy The taxonomy name.
 * @param string $post_type The post type name.
 *
 * @return bool
 */
function term_is_in_use_for_post_type( int $term_id, string $taxonomy, string $post_type ): bool {
	return Term_Usage::is_in_use( $term_id, $taxonomy, $post_type );
}

/**
 * Invalidates term usage cache for a taxonomy and post type pair.
 *
 * If taxonomy and post type are omitted, all keys are invalidated by bumping
 * the internal cache version.
 *
 * @param string|null $taxonomy The taxonomy name.
 * @param string|null $post_type The post type name.
 *
 * @return void
 */
function invalidate_usage_cache( ?string $taxonomy = null, ?string $post_type = null ): void {
	Term_Usage::invalidate( $taxonomy, $post_type );
}

/**
 * Invalidates cache for all taxonomies attached to a post type.
 *
 * @param string $post_type The post type name.
 *
 * @return void
 */
function invalidate_usage_cache_for_post_type( string $post_type ): void {
	Term_Usage::invalidate_for_post_type( $post_type );
}

/**
 * Handles cache invalidation on post save.
 *
 * @param int      $post_id The post ID.
 * @param \WP_Post $post The post object.
 * @param bool     $update Whether this is an existing post being updated.
 *
 * @return void
 */
function handle_term_post_type_usage_save_post( int $post_id, \WP_Post $post, bool $update ): void {
	Term_Usage::on_save_post( $post_id, $post, $update );
}

/**
 * Handles cache invalidation on post deletion.
 *
 * @param int           $post_id The post ID.
 * @param \WP_Post|null $post The post object.
 *
 * @return void
 */
function handle_term_post_type_usage_deleted_post( int $post_id, ?\WP_Post $post = null ): void {
	Term_Usage::on_deleted_post( $post_id, $post );
}

/**
 * Handles cache invalidation on term assignment changes.
 *
 * @param int          $object_id The object ID.
 * @param int[]|string $terms The terms.
 * @param int[]        $tt_ids The term taxonomy IDs.
 * @param string       $taxonomy The taxonomy.
 * @param bool         $append Whether to append terms.
 * @param int[]        $old_tt_ids Old term taxonomy IDs.
 *
 * @return void
 */
function handle_term_post_type_usage_set_object_terms( int $object_id, $terms, array $tt_ids, string $taxonomy, bool $append, array $old_tt_ids ): void {
	Term_Usage::on_set_object_terms( $object_id, $terms, $tt_ids, $taxonomy, $append, $old_tt_ids );
}

add_action( 'save_post', __NAMESPACE__ . '\\handle_term_post_type_usage_save_post', 10, 3 );
add_action( 'deleted_post', __NAMESPACE__ . '\\handle_term_post_type_usage_deleted_post', 10, 2 );
add_action( 'before_delete_post', __NAMESPACE__ . '\\handle_term_post_type_usage_deleted_post', 10, 2 );
add_action( 'set_object_terms', __NAMESPACE__ . '\\handle_term_post_type_usage_set_object_terms', 10, 6 );
