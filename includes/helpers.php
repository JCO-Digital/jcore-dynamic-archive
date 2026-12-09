<?php // phpcs:ignore WordPress.Files.FileName.InvalidClassFileName

namespace Jcore\DynamicArchive\Helpers;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Query\Archive_Query;
use Jcore\DynamicArchive\Query\Sorting;
use Jcore\DynamicArchive\Query\Taxonomy_Order;
use Jcore\DynamicArchive\Request\Page_Context;
use Jcore\DynamicArchive\Request\Param_Names;
use Jcore\DynamicArchive\Request\Request_State;
use Timber\URLHelper;

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Exit if accessed directly.
}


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

Taxonomy_Order::register();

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
	unset( $args['paged'] );
	$args['posts_per_page']         = -1;
	$args['fields']                 = 'ids';
	$args['no_found_rows']          = true;
	$args['update_post_meta_cache'] = false;
	$args['update_post_term_cache'] = false;
	return $args;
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
	[ $merged_attributes, $base_args ] = build_dynamic_archive_block_base_args( $attributes );
	$facet_args                        = handle_dynamic_args( $base_args, $merged_attributes, $taxonomy );
	$facet_args                        = apply_filters( 'jcore_dynamic_archive_args', $facet_args, $merged_attributes );
	$facet_args                        = normalize_dynamic_archive_query_args_for_facet( $facet_args );
	/**
	 * Filters WP_Query args used to discover applicable terms for a taxonomy (faceted filters).
	 *
	 * @param array  $facet_args        Query args (post IDs enumeration).
	 * @param string $taxonomy          Taxonomy being faceted.
	 * @param array  $merged_attributes Block attributes after inherit merge.
	 */
	$facet_args = apply_filters( 'jcore_dynamic_archive_facet_term_query_args', $facet_args, $taxonomy, $merged_attributes );

	$query = new \WP_Query( $facet_args );
	$ids   = $query->posts;

	if ( empty( $ids ) ) {
		return array();
	}

	global $wpdb;
	$ids_list     = implode( ',', array_map( 'intval', $ids ) );
	$taxonomy_sql = $wpdb->prepare( '%s', $taxonomy );

	// The IDs are cast to integers and the taxonomy is prepared above, so the interpolated values are safe.
	// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$term_ids = $wpdb->get_col(
		"SELECT DISTINCT tt.term_id
         FROM {$wpdb->term_relationships} tr
         JOIN {$wpdb->term_taxonomy} tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
         WHERE tr.object_id IN ($ids_list) AND tt.taxonomy = $taxonomy_sql"
	);
	// phpcs:enable

	return array_map( 'intval', $term_ids );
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
	if ( ! is_taxonomy_hierarchical( $taxonomy ) ) {
		return $term_ids;
	}
	$all = $term_ids;
	foreach ( $term_ids as $term_id ) {
		foreach ( get_ancestors( (int) $term_id, $taxonomy, 'taxonomy' ) as $ancestor_id ) {
			$all[] = (int) $ancestor_id;
		}
	}
	return array_values( array_unique( $all ) );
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
		[ $attributes, $base_args ] = build_dynamic_archive_block_base_args( $attributes );
	}

	// Extract the taxonomy filters, filter types, filter types child, and hierarchical filter from the attributes.
	[$taxonomy_filters, $filter_types, $filter_types_child, $hierarchical_filter] = extract_taxonomy_filter_attributes( $attributes );

	$taxonomies         = array();
	$instance_id        = $attributes['instanceId'] ?? '';
	$all_filters        = get_array_parameter( build_param_name( 'taxonomy', $instance_id, $attributes ) );
	$selected_post_type = get_taxonomies_filter_post_type( $attributes );
	$query_aware        = apply_filters( 'jcore_dynamic_archive_taxonomies_filter_query_aware', false, $attributes, $all_filters );

	foreach ( $taxonomy_filters as $taxonomy ) {
		// Get taxonomy object.
		$tax_object   = get_taxonomy( $taxonomy );
		$forced_terms = get_nested_value( $attributes, array( 'forcedCategories', $taxonomy ), array() );
		if ( ! $tax_object ) {
			continue;
		}

		$use_post_type_term_usage    = ! ( $attributes['showAllLanguages'] ?? false )
			&& '' !== $selected_post_type
			&& apply_filters( 'jcore_dynamic_archive_use_post_type_term_usage', false, $taxonomy, $selected_post_type, $attributes, $all_filters );
		$post_type_used_term_ids     = $use_post_type_term_usage ? with_ancestor_term_ids( get_term_ids_in_use_for_post_type( $taxonomy, $selected_post_type ), $taxonomy ) : array();
		$post_type_used_term_ids_map = $use_post_type_term_usage ? array_fill_keys( $post_type_used_term_ids, true ) : array();

		if ( ! is_array( $forced_terms ) || $attributes['inherit'] ) {
			$forced_terms = array();
		}
		$forced_terms = array_map( 'absint', $forced_terms );
		$has_forced   = count( $forced_terms ) > 0;

		$active_filters = get_nested_value( $all_filters, array( $taxonomy ), array() );
		if ( ! is_array( $active_filters ) ) {
			$active_filters = array( $active_filters );
		}

		if ( get_taxonomy_param_field_type( $attributes ) === 'slug' ) {
			foreach ( $active_filters as $key => $slug ) {
				$term = get_term_by( 'slug', $slug, $taxonomy );
				if ( $term ) {
					$active_filters[ $key ] = $term->term_id;
				}
			}
		}
		$active_filters = array_map( 'absint', $active_filters );

		$applicable_map = array();
		if ( $query_aware ) {
			$applicable_ids = with_ancestor_term_ids( get_applicable_term_ids_for_taxonomy( $taxonomy, $attributes ), $taxonomy );
			$applicable_map = array_fill_keys( $applicable_ids, true );
			foreach ( $active_filters as $active_filter ) {
				$applicable_map[ absint( $active_filter ) ] = true;
			}
		}

		$terms                   = get_terms(
			array(
				'taxonomy'   => $taxonomy,
				'hide_empty' => ! ( $attributes['showAllLanguages'] ?? false ) && ! $use_post_type_term_usage,
			)
		);
		$taxonomies[ $taxonomy ] = array(
			'name'            => $tax_object->name,
			'label'           => $tax_object->label,
			'filterType'      => get_nested_value( $filter_types, array( $taxonomy ), 'checkbox' ),
			'filterTypeChild' => get_nested_value( $filter_types_child, array( $taxonomy ), 'checkbox' ),
			'hierarchical'    => $tax_object->hierarchical ? get_nested_value( $hierarchical_filter, array( $taxonomy ), false ) : false,
			'forcedTerms'     => $forced_terms,
			'terms'           => array(),
		);
		foreach ( $terms as $term ) {
			$filter_type = $taxonomies[ $taxonomy ]['filterType'] ?? 'checkbox';
			if ( ( $taxonomies[ $taxonomy ]['hierarchical'] ?? false ) && $term->parent > 0 ) {
				$filter_type = $taxonomies[ $taxonomy ]['filterTypeChild'] ?? 'checkbox';
			}
			if ( $use_post_type_term_usage && ! isset( $post_type_used_term_ids_map[ $term->term_id ] ) ) {
				continue;
			}
			// Handles only showing forced categories.
			if ( $has_forced && ! in_array( $term->term_id, $forced_terms, true ) ) {
				continue;
			}
			if ( $query_aware && ! isset( $applicable_map[ $term->term_id ] ) ) {
				continue;
			}

			$term_data = array(
				'id'           => $term->term_id,
				'type'         => $term->taxonomy,
				'slug'         => $term->slug,
				'name'         => $term->name,
				'isChild'      => $term->parent > 0,
				'parent'       => $term->parent,
				'parentActive' => in_array( $term->parent, $active_filters, true ),
				'filterType'   => $filter_type,
				'active'       => in_array( $term->term_id, $active_filters, true ),
			);

			if ( ! $query_aware ) {
				$term_data['disabled'] = false;
			}

			$taxonomies[ $taxonomy ]['terms'][] = $term_data;
		}

		if ( $query_aware && empty( $taxonomies[ $taxonomy ]['terms'] ) ) {
			unset( $taxonomies[ $taxonomy ] );
		}
	}
	/**
	 * Filters the taxonomies filter for the dynamic archive block.
	 *
	 * @param array $taxonomies The taxonomies filter.
	 * @param array $attributes The attributes of the dynamic archive block.
	 * @param array $all_filters All currently active filters.
	 *
	 * @hooked jcore_dynamic_archive_taxonomies_filter
	 */
	return apply_filters( 'jcore_dynamic_archive_taxonomies_filter', $taxonomies, $attributes, $all_filters );
}

/**
 * Returns the post type for the taxonomies filter, based on the attributes.
 *
 * @param array $attributes The block attributes.
 *
 * @return string The post type.
 */
function get_taxonomies_filter_post_type( array $attributes ): string {
	if ( ! empty( $attributes['inherit'] ) ) {
		$inherited = get_inherited_query_args();
		if ( ! empty( $inherited['post_type'] ) ) {
			return is_array( $inherited['post_type'] ) ? $inherited['post_type'][0] : $inherited['post_type'];
		}
	}

	return $attributes['postType'] ?? 'post';
}

/**
 * Handles building pagination url.
 *
 * @param array $attributes The attributes of the dynamic archive block.
 * @param int   $page The page number.
 * @return string
 */
function build_pagination_url( array $attributes, int $page ): string {
	$url        = URLHelper::get_current_url();
	$param_name = rawurlencode( build_param_name( 'archive-paged', $attributes['instanceId'] ?? '', $attributes ) );
	$url        = remove_query_arg( $param_name, $url );
	return esc_attr( rawurldecode( add_query_arg( $param_name, absint( $page ), $url ) ) );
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
