<?php
/**
 * The filter options of an archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Query\Archive_Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds the options of the block's taxonomy filters: the terms each filter offers, which of
 * them are active, and how they are shown (the `taxonomies_filter` template data).
 *
 * Which terms are offered can be narrowed three ways: forced terms, terms the post type uses
 * (`jcore_dynamic_archive_use_post_type_term_usage`), and terms that still match posts with the
 * other filters applied (`jcore_dynamic_archive_taxonomies_filter_query_aware`, faceted filters).
 */
final class Facets {

	/**
	 * Creates the options of one block.
	 *
	 * @param Archive_Query $query The block's query; facets re-run it without one filter.
	 */
	public function __construct( private readonly Archive_Query $query ) {
	}

	/**
	 * The filter data per taxonomy, as the templates and the Interactivity context receive it.
	 *
	 * @param Block_Config $config The attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function options( Block_Config $config ): array {
		$attributes = $config->attributes();
		$filters    = $config->filters();

		$taxonomies         = array();
		$all_filters        = $this->query->request( $config )->taxonomy_values();
		$selected_post_type = $this->post_type( $config );
		$query_aware        = apply_filters( 'jcore_dynamic_archive_taxonomies_filter_query_aware', false, $attributes, $all_filters );

		foreach ( $filters as $filter ) {
			$taxonomy = $filter->key;
			// Get taxonomy object.
			$tax_object   = get_taxonomy( $taxonomy );
			$forced_terms = Arrays::get( $attributes, array( 'forcedCategories', $taxonomy ), array() );
			if ( ! $tax_object ) {
				continue;
			}

			$use_post_type_term_usage    = ! ( $attributes['showAllLanguages'] ?? false )
				&& '' !== $selected_post_type
				&& apply_filters( 'jcore_dynamic_archive_use_post_type_term_usage', false, $taxonomy, $selected_post_type, $attributes, $all_filters );
			$post_type_used_term_ids     = $use_post_type_term_usage ? self::with_ancestor_term_ids( Term_Usage::term_ids( $taxonomy, $selected_post_type ), $taxonomy ) : array();
			$post_type_used_term_ids_map = $use_post_type_term_usage ? array_fill_keys( $post_type_used_term_ids, true ) : array();

			if ( ! is_array( $forced_terms ) || $attributes['inherit'] ) {
				$forced_terms = array();
			}
			$forced_terms = array_map( 'absint', $forced_terms );
			$has_forced   = count( $forced_terms ) > 0;

			$active_filters = Arrays::get( $all_filters, array( $taxonomy ), array() );
			if ( ! is_array( $active_filters ) ) {
				$active_filters = array( $active_filters );
			}

			if ( $config->taxonomy_field_type() === 'slug' ) {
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
				$applicable_ids = self::with_ancestor_term_ids( $this->applicable_term_ids( $taxonomy ), $taxonomy );
				$applicable_map = array_fill_keys( $applicable_ids, true );
				// An active term stays offered, so it can be switched off again.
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
				'filterType'      => $filter->control,
				'filterTypeChild' => $filter->child_control,
				'hierarchical'    => $tax_object->hierarchical ? $filter->hierarchical : false,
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
		 * @param array $taxonomies  The taxonomies filter.
		 * @param array $attributes  The attributes of the dynamic archive block.
		 * @param array $all_filters All currently active filters.
		 */
		return apply_filters( 'jcore_dynamic_archive_taxonomies_filter', $taxonomies, $attributes, $all_filters );
	}

	/**
	 * The post type whose terms the filters offer: the inherited one for an inheriting block.
	 *
	 * @param Block_Config $config The block attributes.
	 *
	 * @return string
	 */
	public function post_type( Block_Config $config ): string {
		$attributes = $config->attributes();
		if ( ! empty( $attributes['inherit'] ) ) {
			$inherited = $this->query->page()->inherited_query_args();
			if ( ! empty( $inherited['post_type'] ) ) {
				return is_array( $inherited['post_type'] ) ? $inherited['post_type'][0] : $inherited['post_type'];
			}
		}

		return $attributes['postType'] ?? 'post';
	}

	/**
	 * Term ids that appear on at least one post matching the block's query, with the filter of
	 * the given taxonomy left out.
	 *
	 * @param string $taxonomy Taxonomy slug.
	 *
	 * @return int[] Distinct term IDs.
	 */
	public function applicable_term_ids( string $taxonomy ): array {
		[ $config, $facet_args ] = $this->query->build( $taxonomy );
		$facet_args              = self::normalize_query_args( $facet_args );
		/**
		 * Filters WP_Query args used to discover applicable terms for a taxonomy (faceted filters).
		 *
		 * @param array  $facet_args        Query args (post IDs enumeration).
		 * @param string $taxonomy          Taxonomy being faceted.
		 * @param array  $merged_attributes Block attributes after inherit merge.
		 */
		$facet_args = apply_filters( 'jcore_dynamic_archive_facet_term_query_args', $facet_args, $taxonomy, $config->attributes() );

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
	public static function with_ancestor_term_ids( array $term_ids, string $taxonomy ): array {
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
	 * Strips pagination and limits, to list every matching post id.
	 *
	 * @param array $args WP_Query arguments.
	 *
	 * @return array
	 */
	public static function normalize_query_args( array $args ): array {
		unset( $args['paged'] );
		$args['posts_per_page']         = -1;
		$args['fields']                 = 'ids';
		$args['no_found_rows']          = true;
		$args['update_post_meta_cache'] = false;
		$args['update_post_term_cache'] = false;

		return $args;
	}
}
