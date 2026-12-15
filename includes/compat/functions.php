<?php
/**
 * The namespaced helper functions of 1.1, kept for themes and plugins that call them.
 *
 * Each one is a thin shim over the classes that replaced it, with the same signature, return
 * value and side effects. New code should use the classes.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Helpers;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Filters\Facets;
use Jcore\DynamicArchive\Filters\Taxonomy_Source;
use Jcore\DynamicArchive\Filters\Term_Usage;
use Jcore\DynamicArchive\Query\Archive_Query;
use Jcore\DynamicArchive\Query\Sorting;
use Jcore\DynamicArchive\Render\Pagination;
use Jcore\DynamicArchive\Request\Page_Context;
use Jcore\DynamicArchive\Request\Param_Names;
use Jcore\DynamicArchive\Request\Request_State;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Object cache group of the term usage lookup.
 */
const TERM_POST_TYPE_USAGE_CACHE_GROUP = Term_Usage::CACHE_GROUP;

/**
 * Option holding the term usage cache version.
 */
const TERM_POST_TYPE_USAGE_VERSION_OPTION = Term_Usage::VERSION_OPTION;

/**
 * Checks if the given post type is a valid post type.
 *
 * @param string $post_type The post type to check.
 *
 * @return bool
 */
function is_post_type( string $post_type ): bool {
	return Block_Config::is_post_type( $post_type );
}

/**
 * Handles setting up the dynamic archive arguments.
 *
 * @param array       $args The arguments to handle.
 * @param array       $attributes The attributes of the dynamic archive block.
 * @param string|null $skip_taxonomy The taxonomy to skip (for faceted filters).
 *
 * @return array
 */
function handle_dynamic_args( array $args, array $attributes, ?string $skip_taxonomy = null ): array {
	$config = Block_Config::wrap( $attributes );
	return ( new Archive_Query( $config, Page_Context::from_main_query() ) )->apply_request( $args, $config, $skip_taxonomy );
}

/**
 * Removes the terms that are ancestors of another term in the list (added in 1.1.2).
 *
 * @param int[]  $term_ids The selected term IDs.
 * @param string $taxonomy The taxonomy of the terms.
 *
 * @return int[]
 */
function remove_ancestor_terms( array $term_ids, string $taxonomy ): array {
	return Taxonomy_Source::without_ancestors( $term_ids, $taxonomy );
}

/**
 * Handles generating the taxonomies filter for the dynamic archive block.
 *
 * @param array       $args The arguments to handle.
 * @param array       $attributes The attributes of the dynamic archive block.
 * @param string|null $skip_taxonomy The taxonomy to skip (for faceted filters).
 *
 * @return array
 */
function handle_taxonomies_filter( array $args, array $attributes, ?string $skip_taxonomy = null ): array {
	$config = Block_Config::wrap( $attributes );
	return ( new Archive_Query( $config, Page_Context::from_main_query() ) )->apply_taxonomy_filters( $args, $config, $skip_taxonomy );
}

/**
 * Handles sorting by taxonomy.
 *
 * @param array $args The arguments to handle.
 * @param array $attributes The attributes of the dynamic archive block.
 *
 * @return array
 */
function handle_taxonomy_sorting( array $args, array $attributes ): array {
	return Archive_Query::apply_taxonomy_sorting( $args, $attributes );
}

/**
 * Builds base WP_Query args for the dynamic archive block (before handle_dynamic_args).
 *
 * Mirrors {@see src/dynamic-archive/render.php}: defaults, singular exclusion, inherit merge,
 * hierarchical post_parent, sticky handling.
 *
 * @param array $attributes Block attributes (postType normalized; may be updated when inherit is true).
 *
 * @return array{0: array, 1: array} [ $attributes, $args ]
 */
function build_dynamic_archive_block_base_args( array $attributes ): array {
	[ $config, $args ] = ( new Archive_Query( Block_Config::wrap( $attributes ), Page_Context::from_main_query() ) )->base();
	return array( $config->attributes(), $args );
}

/**
 * Strips pagination and limits for enumerating all matching post IDs (faceted term discovery).
 *
 * @param array $args WP_Query arguments.
 *
 * @return array
 */
function normalize_dynamic_archive_query_args_for_facet( array $args ): array {
	return Facets::normalize_query_args( $args );
}

/**
 * Returns term IDs that appear on at least one post matching the current query, excluding URL filters for $taxonomy.
 *
 * @param string $taxonomy   Taxonomy slug.
 * @param array  $attributes Block attributes (same merge as main query).
 *
 * @return int[] Distinct term IDs.
 */
function get_applicable_term_ids_for_taxonomy( string $taxonomy, array $attributes ): array {
	return ( new Facets( new Archive_Query( Block_Config::wrap( $attributes ), Page_Context::from_main_query() ) ) )->applicable_term_ids( $taxonomy );
}

/**
 * Adds the ancestors of the given terms, so a parent term counts as used when only its children
 * are attached to posts. Without this a hierarchical filter whose posts all sit in child terms
 * loses its parents, and with them every option, since children only show under a parent.
 *
 * @param int[]  $term_ids Term IDs.
 * @param string $taxonomy Taxonomy slug.
 *
 * @return int[] The term IDs and all their ancestors, without duplicates.
 */
function with_ancestor_term_ids( array $term_ids, string $taxonomy ): array {
	return Facets::with_ancestor_term_ids( $term_ids, $taxonomy );
}

/**
 * Builds full WP_Query args for the dynamic archive block (same as main Timber query).
 *
 * @param array       $attributes Block attributes.
 * @param string|null $skip_taxonomy Optional taxonomy slug to omit from URL-driven tax_query (faceting).
 *
 * @return array
 */
function build_dynamic_archive_query_args( array $attributes, ?string $skip_taxonomy = null ): array {
	return ( new Archive_Query( Block_Config::wrap( $attributes ), Page_Context::from_main_query() ) )->args( $skip_taxonomy );
}

/**
 * Builds a parameter name for the dynamic archive block, based on the instance id and the parameter name.
 *
 * @param string     $name The name of the parameter.
 * @param int|string $instance_id The instance id of the dynamic archive block.
 * @param array      $attributes The block attributes (for fetching the prefix).
 *
 * @return string
 */
function build_param_name( string $name, int|string $instance_id, array $attributes = array() ): string {
	return Param_Names::build( $name, $instance_id, $attributes );
}

/**
 * Handles getting a parameter from the URL, and sanitizes it.
 *
 * @param string     $name The name of the parameter.
 * @param mixed|null $default_value The default value to return if the parameter is not set.
 *
 * @return mixed
 */
function get_parameter( string $name, mixed $default_value = null ): mixed {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public, read-only archive state; the value is sanitized.
	return Request_State::read( $_GET, $name, $default_value );
}

/**
 * Gets a scalar parameter from the URL. Arrays (e.g. `?name[]=x`) are treated as missing.
 *
 * @param string $name The name of the parameter.
 * @param string $default_value The default value to return if the parameter is not set or not a string.
 *
 * @return string
 */
function get_string_parameter( string $name, string $default_value = '' ): string {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public, read-only archive state; the value is sanitized.
	return Request_State::read_string( $_GET, $name, $default_value );
}

/**
 * Gets an array parameter from the URL. Scalars (e.g. `?name=x`) are treated as missing.
 *
 * @param string $name The name of the parameter.
 *
 * @return array
 */
function get_array_parameter( string $name ): array {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public, read-only archive state; the value is sanitized.
	return Request_State::read_array( $_GET, $name );
}

/**
 * Returns the current page number for the dynamic archive block, clamped to a safe range.
 *
 * With infinite scroll the page number multiplies posts_per_page, so it is capped to avoid
 * loading an unbounded number of posts.
 *
 * @param array $attributes The block attributes.
 *
 * @return int
 */
function get_current_page( array $attributes ): int {
	$config = Block_Config::wrap( $attributes );
	return ( new Archive_Query( $config, Page_Context::from_main_query() ) )->current_page( $config );
}

/**
 * Sanitizes the block instance id, as it is output in HTML attributes and used in parameter names.
 *
 * @param mixed $instance_id The instance id.
 *
 * @return string
 */
function sanitize_instance_id( mixed $instance_id ): string {
	return Block_Config::sanitize_instance_id( $instance_id );
}

/**
 * Recursively sanitize a value or an array of values.
 *
 * @param mixed $value The value to be sanitized.
 * @param bool  $preserve_keys Whether to preserve the keys of the array or not.
 *
 * @return mixed The sanitized value.
 */
function sanitize_value_deep( mixed $value, bool $preserve_keys = false ): mixed {
	return Request_State::sanitize_deep( $value, $preserve_keys );
}

/**
 * Safely gets the nested value from an array.
 *
 * @param array      $arr The array in question.
 * @param array      $keys The keys to be used to get the value.
 * @param mixed|null $default_value The default value to return in case the value does not exist.
 *
 * @return mixed
 */
function get_nested_value( array $arr, array $keys, mixed $default_value = null ): mixed {
	return Arrays::get( $arr, $keys, $default_value );
}

/**
 * Handles setting a nested value in an array. Modifies the array directly.
 *
 * @param array $arr The array in question.
 * @param array $keys The keys to be used to set the value.
 * @param mixed $value The value to be set.
 *
 * @return void
 */
function set_nested_value( array &$arr, array $keys, mixed $value ): void {
	Arrays::set( $arr, $keys, $value );
}

/**
 * Extracts taxonomy filter attributes from the given attributes array, applying overrides if 'inherit' is set.
 *
 * @param array $attributes The attributes of the dynamic archive block.
 *
 * @return array An array containing taxonomy_filters, filter_types, filter_types_child, hierarchical_filter.
 */
function extract_taxonomy_filter_attributes( array $attributes ): array {
	return Block_Config::wrap( $attributes )->taxonomy_filter_settings();
}

/**
 * Handles constructing the taxonomies filter for the dynamic archive block.
 *
 * @param array $attributes The attributes of the dynamic archive block.
 * @param array $base_args The base query arguments.
 *
 * @return array
 */
function build_taxonomies_filter( array $attributes, array $base_args = array() ): array {
	if ( empty( $base_args ) ) {
		[ $attributes ] = build_dynamic_archive_block_base_args( $attributes );
	}
	$config = Block_Config::wrap( $attributes );

	return ( new Facets( new Archive_Query( $config, Page_Context::from_main_query() ) ) )->options( $config );
}

/**
 * Returns the post type for the taxonomies filter, based on the attributes.
 *
 * @param array $attributes The block attributes.
 *
 * @return string The post type.
 */
function get_taxonomies_filter_post_type( array $attributes ): string {
	$config = Block_Config::wrap( $attributes );

	return ( new Facets( new Archive_Query( $config, Page_Context::from_main_query() ) ) )->post_type( $config );
}

/**
 * Handles building pagination url.
 *
 * @param array $attributes The attributes of the dynamic archive block.
 * @param int   $page The page number.
 * @return string
 */
function build_pagination_url( array $attributes, int $page ): string {
	return ( new Pagination( Page_Context::from_main_query(), new Param_Names( $attributes ) ) )->url( $page );
}

/**
 * Returns the filter field type for the taxonomy (slug or id).
 *
 * @param array $attributes The block attributes.
 * @return string 'slug' or 'id'.
 */
function get_taxonomy_param_field_type( array $attributes ): string {
	return Block_Config::wrap( $attributes )->taxonomy_field_type();
}

/**
 * Returns WP_Query-compatible arguments for the current main query (e.g. on a term or author archive).
 *
 * @return array
 */
function get_inherited_query_args(): array {
	return Page_Context::from_main_query()->inherited_query_args();
}

/**
 * Handles generating the sort options for the dynamic archive block.
 *
 * @param array $attributes The attributes of the dynamic archive block.
 *
 * @return array
 */
function build_sort_options( array $attributes ): array {
	return Sorting::options( $attributes, Request_State::from_query( new Param_Names( $attributes ) ) );
}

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
