<?php
/**
 * The filter options of an archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Query\Archive_Query;
use Jcore\DynamicArchive\Registry;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds the options of the block's filters (the `taxonomies_filter` template data): each filter's
 * source, from the filter source registry, builds its entry.
 */
final class Facets {

	/**
	 * Creates the options of one block.
	 *
	 * @param Archive_Query $query    The block's query; facets re-run it without one filter.
	 * @param Registry|null $registry The registries, or null for the plugin's.
	 */
	public function __construct(
		private readonly Archive_Query $query,
		private readonly ?Registry $registry = null,
	) {
	}

	/**
	 * The filter data per filter id (the taxonomy name), as the templates and the Interactivity
	 * context receive it.
	 *
	 * @param Block_Config $config The attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function options( Block_Config $config ): array {
		$attributes = $config->attributes();
		$filters    = $config->filters();
		$sources    = ( $this->registry ?? Registry::instance() )->filter_sources();

		$taxonomies         = array();
		$request            = $this->query->request( $config );
		$all_filters        = $request->taxonomy_values();
		$selected_post_type = $this->post_type( $config );
		$query_aware        = apply_filters( 'jcore_dynamic_archive_taxonomies_filter_query_aware', false, $attributes, $all_filters );
		$context            = new Option_Context( $this->query, $config, $request, $all_filters, $selected_post_type, (bool) $query_aware );

		foreach ( $filters as $filter ) {
			$source = $sources->get( $filter->source );
			if ( null === $source ) {
				continue;
			}
			$entry = $source->options( $filter, $context );
			if ( array() === $entry ) {
				unset( $taxonomies[ $filter->id() ] );
				continue;
			}
			$taxonomies[ $filter->id() ] = $entry;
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
		return Taxonomy_Source::applicable_term_ids( $this->query->build( $taxonomy ), $taxonomy );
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
