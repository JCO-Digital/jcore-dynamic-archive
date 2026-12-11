<?php
/**
 * Taxonomy filters.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Config\Filter_Config;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Filters by the terms of a taxonomy: the block's `taxonomies` attribute. The URL holds term ids
 * (or slugs, see `jcore_dynamic_archive_taxonomy_field_type`) under
 * `dynamic-archive-{id}-taxonomy[{taxonomy}][]`.
 */
final class Taxonomy_Source implements Filter_Source {

	/**
	 * The most values of one taxonomy filter a request may name; the rest are ignored.
	 */
	public const MAX_VALUES = 50;

	/**
	 * Creates the source.
	 *
	 * @param Control_Registry $controls The registered controls, for controls().
	 */
	public function __construct( private readonly Control_Registry $controls ) {
	}

	/**
	 * The source id.
	 *
	 * @return string
	 */
	public function id(): string {
		return 'taxonomy';
	}

	/**
	 * The name the editor shows.
	 *
	 * @return string
	 */
	public function label(): string {
		return __( 'Taxonomy', 'jcore-dynamic-archive' );
	}

	/**
	 * Every registered control that picks values from a list: all but the range controls.
	 *
	 * @return string[]
	 */
	public function controls(): array {
		$ids = array();
		foreach ( $this->controls->all() as $control ) {
			if ( 'range' !== $control->mode ) {
				$ids[] = $control->id;
			}
		}

		return $ids;
	}

	/**
	 * Whether a block may list, filter or sort by a taxonomy.
	 *
	 * A publicly queryable taxonomy may always be used: a visitor can browse its terms anyway. One
	 * that is not may be used where the block is set up with it, as a filter, as forced or selected
	 * terms or as one of its sort options: only someone who may edit posts can set a block up. A
	 * taxonomy that only the request names, such as a `tax:` sort value in the URL, is not one the
	 * block is set up with.
	 *
	 * @param mixed $taxonomy   The taxonomy name.
	 * @param array $attributes The block attributes; empty where they are not known.
	 * @param bool  $configured Whether the block is set up with the taxonomy.
	 *
	 * @return bool
	 */
	public static function is_allowed( mixed $taxonomy, array $attributes, bool $configured = false ): bool {
		$object = is_string( $taxonomy ) && '' !== $taxonomy ? get_taxonomy( $taxonomy ) : false;
		if ( ! $object ) {
			return false;
		}

		/**
		 * Filters whether the plugin's blocks may list, filter or sort by a taxonomy. Return false
		 * to keep a taxonomy out of every block, or true to allow one on purpose.
		 *
		 * @param bool   $allowed    Whether the taxonomy may be used. Default: whether it is
		 *                           publicly queryable or the block is set up with it.
		 * @param string $taxonomy   The taxonomy name.
		 * @param array  $attributes The block attributes; empty where they are not known.
		 */
		return (bool) apply_filters( 'jcore_dynamic_archive_filterable_taxonomy', $object->publicly_queryable || $configured, $object->name, $attributes );
	}

	/**
	 * The requested terms of one taxonomy, as given (ids, or slugs in slug mode).
	 *
	 * @param mixed         $raw    The request value.
	 * @param Filter_Config $filter The filter.
	 *
	 * @return array
	 */
	public function sanitize( mixed $raw, Filter_Config $filter ): array {
		if ( empty( $raw ) ) {
			return array();
		}
		$values = is_array( $raw ) ? $raw : array( $raw );

		return array_slice( $values, 0, self::MAX_VALUES, true );
	}

	/**
	 * Adds a tax_query for the requested terms, each with its child terms. A term that is an
	 * ancestor of another requested term is left out (see without_ancestors()), so a child picked
	 * under its parent narrows the list to that child. With `showAllLanguages` every Polylang
	 * translation of the terms matches too.
	 *
	 * @param array         $args   The query args.
	 * @param array         $values The requested terms, from sanitize().
	 * @param Filter_Config $filter The filter.
	 * @param Block_Config  $block  The block attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function apply( array $args, array $values, Filter_Config $filter, Block_Config $block ): array {
		$attributes     = $block->attributes();
		$taxonomy       = $filter->key;
		$active_filters = $values;
		if ( ! self::is_allowed( $taxonomy, $attributes, true ) ) {
			return $args;
		}

		if ( $block->taxonomy_field_type() === 'slug' ) {
			$active_filters = self::slugs_to_ids( $active_filters, $taxonomy );
		}
		$active_filters = self::without_ancestors( array_map( 'absint', $active_filters ), $taxonomy );

		if ( $attributes['showAllLanguages'] && function_exists( 'pll_get_term_translations' ) ) {
			$new_filters = array();
			foreach ( $active_filters as $term_id ) {
				$translations = pll_get_term_translations( $term_id );
				if ( is_array( $translations ) ) {
					foreach ( $translations as $translation ) {
						$new_filters[] = $translation;
					}
				}
			}
			$active_filters = array_unique( array_merge( $active_filters, $new_filters ) );
		}

		$tax_query = array(
			'taxonomy'         => $taxonomy,
			'field'            => 'id',
			'terms'            => $active_filters,
			'include_children' => true,
		);

		if ( count( $active_filters ) > 1 ) {
			$tax_query['operator'] = 'IN';
		}

		$args['tax_query'][] = $tax_query;

		return $args;
	}

	/**
	 * Leaves out the terms that are an ancestor of another term in the list.
	 *
	 * In a hierarchical filter the parent stays selected when one of its children is picked. The
	 * child narrows the parent, so only the child is queried: with both in one IN clause, every
	 * post in the parent would match where posts carry the parent and the child.
	 *
	 * @param int[]  $term_ids The requested term ids.
	 * @param string $taxonomy The taxonomy of the terms.
	 *
	 * @return int[]
	 */
	public static function without_ancestors( array $term_ids, string $taxonomy ): array {
		$ancestors = array();
		foreach ( $term_ids as $term_id ) {
			$ancestors = array_merge( $ancestors, get_ancestors( $term_id, $taxonomy, 'taxonomy' ) );
		}

		return array_values( array_diff( $term_ids, $ancestors ) );
	}

	/**
	 * The terms the filter offers, which of them are active and how they are shown.
	 *
	 * Which terms are offered can be narrowed three ways: forced terms, terms the post type uses
	 * (`jcore_dynamic_archive_use_post_type_term_usage`), and terms that still match posts with
	 * the other filters applied (query aware, faceted filters).
	 *
	 * @param Filter_Config  $filter  The filter.
	 * @param Option_Context $context The request, the block and its query.
	 *
	 * @return array The `taxonomies_filter` entry, or an empty array for an unknown taxonomy, a
	 *               taxonomy that is not allowed (see is_allowed()) and a query aware filter with
	 *               no terms left.
	 */
	public function options( Filter_Config $filter, Option_Context $context ): array {
		$attributes         = $context->attributes();
		$all_filters        = $context->all_filters;
		$selected_post_type = $context->post_type;
		$query_aware        = $context->query_aware;
		$taxonomy           = $filter->key;

		$tax_object   = get_taxonomy( $taxonomy );
		$forced_terms = Arrays::get( $attributes, array( 'forcedCategories', $taxonomy ), array() );
		if ( ! $tax_object || ! self::is_allowed( $taxonomy, $attributes, true ) ) {
			return array();
		}

		$use_post_type_term_usage    = ! ( $attributes['showAllLanguages'] ?? false )
			&& '' !== $selected_post_type
			&& apply_filters( 'jcore_dynamic_archive_use_post_type_term_usage', false, $taxonomy, $selected_post_type, $attributes, $all_filters );
		$post_type_used_term_ids     = $use_post_type_term_usage ? Facets::with_ancestor_term_ids( Term_Usage::term_ids( $taxonomy, $selected_post_type ), $taxonomy ) : array();
		$post_type_used_term_ids_map = $use_post_type_term_usage ? array_fill_keys( $post_type_used_term_ids, true ) : array();

		if ( ! is_array( $forced_terms ) || $attributes['inherit'] ) {
			$forced_terms = array();
		}
		$forced_terms = array_map( 'absint', $forced_terms );
		$has_forced   = count( $forced_terms ) > 0;

		$active_filters = $this->sanitize( $context->raw_value( $filter ), $filter );

		if ( $context->config->taxonomy_field_type() === 'slug' ) {
			$active_filters = self::slugs_to_ids( $active_filters, $taxonomy );
		}
		$active_filters = array_map( 'absint', $active_filters );

		$applicable_map = array();
		if ( $query_aware ) {
			$applicable_ids = Facets::with_ancestor_term_ids( self::applicable_term_ids( $context->query_without( $filter ), $taxonomy, self::sharing_taxonomies( $filter, $context ) ), $taxonomy );
			$applicable_map = array_fill_keys( $applicable_ids, true );
			// An active term stays offered, so it can be switched off again.
			foreach ( $active_filters as $active_filter ) {
				$applicable_map[ absint( $active_filter ) ] = true;
			}
		}

		$terms = get_terms(
			array(
				'taxonomy'   => $taxonomy,
				'hide_empty' => ! ( $attributes['showAllLanguages'] ?? false ) && ! $use_post_type_term_usage,
			)
		);
		$entry = array(
			'name'            => $tax_object->name,
			'label'           => $tax_object->label,
			'filterType'      => $filter->control,
			'filterTypeChild' => $filter->child_control,
			'hierarchical'    => $tax_object->hierarchical ? $filter->hierarchical : false,
			'forcedTerms'     => $forced_terms,
			'terms'           => array(),
		);
		foreach ( $terms as $term ) {
			$filter_type = $entry['filterType'] ?? 'checkbox';
			if ( ( $entry['hierarchical'] ?? false ) && $term->parent > 0 ) {
				$filter_type = $entry['filterTypeChild'] ?? 'checkbox';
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

			$entry['terms'][] = $term_data;
		}

		if ( $query_aware && empty( $entry['terms'] ) ) {
			return array();
		}

		return $entry;
	}

	/**
	 * Term ids that appear on at least one post matching the given query.
	 *
	 * @param array{0: Block_Config, 1: array} $query    The attributes and args of the block's query
	 *                                                   without this taxonomy's filter.
	 * @param string                           $taxonomy Taxonomy slug.
	 * @param string[]                         $sharing  Other taxonomies whose facet query is
	 *                                                   expected to find the same posts; their
	 *                                                   terms are looked up in the same query.
	 *
	 * @return int[] Distinct term IDs.
	 */
	public static function applicable_term_ids( array $query, string $taxonomy, array $sharing = array() ): array {
		[ $config, $facet_args ] = $query;
		$facet_args              = Facets::normalize_query_args( $facet_args );
		/**
		 * Filters WP_Query args used to discover applicable terms for a taxonomy (faceted filters).
		 *
		 * @param array  $facet_args        Query args (post IDs enumeration).
		 * @param string $taxonomy          Taxonomy being faceted.
		 * @param array  $merged_attributes Block attributes after inherit merge.
		 */
		$facet_args = apply_filters( 'jcore_dynamic_archive_facet_term_query_args', $facet_args, $taxonomy, $config->attributes() );

		$query = new \WP_Query( $facet_args );
		$ids   = array_map( 'intval', $query->posts );

		if ( empty( $ids ) ) {
			return array();
		}

		// Taxonomy filters without an active value all look at the same posts, so one query
		// answers all of them. The result is kept per set of posts for the request (and in a
		// persistent object cache, until a post or a term changes), so the next taxonomy of the
		// set finds it there; a taxonomy whose query found other posts gets its own lookup.
		$taxonomies = array_values( array_unique( array_merge( array( $taxonomy ), array_filter( $sharing, 'is_string' ) ) ) );
		sort( $taxonomies );
		$by_taxonomy = Option_Cache::remember_for_posts(
			$ids,
			array( 'taxonomy', $taxonomies ),
			static fn(): array => self::term_ids_by_taxonomy( $ids, $taxonomies ),
			array( 'posts', 'terms' )
		);

		return $by_taxonomy[ $taxonomy ] ?? array();
	}

	/**
	 * The other taxonomy filters whose facet query finds the same posts as this one's: when
	 * neither has an active value, both leave out nothing but their own (empty) filter. A filter
	 * with active values shares with none.
	 *
	 * @param Filter_Config  $filter  The taxonomy filter being faceted.
	 * @param Option_Context $context The request, the block and its query.
	 *
	 * @return string[] Taxonomy slugs.
	 */
	private static function sharing_taxonomies( Filter_Config $filter, Option_Context $context ): array {
		if ( ! empty( $context->raw_value( $filter ) ) ) {
			return array();
		}
		$sharing = array();
		foreach ( $context->config->filters() as $other ) {
			if ( 'taxonomy' === $other->source && is_string( $other->key ) && '' !== $other->key && $other->key !== $filter->key && empty( $context->raw_value( $other ) ) ) {
				$sharing[] = $other->key;
			}
		}

		return $sharing;
	}

	/**
	 * The distinct term ids of the given posts, per taxonomy.
	 *
	 * @param int[]    $ids        Post ids.
	 * @param string[] $taxonomies Taxonomy slugs.
	 *
	 * @return array<string, int[]> Term ids by taxonomy.
	 */
	private static function term_ids_by_taxonomy( array $ids, array $taxonomies ): array {
		global $wpdb;
		$ids_list = implode( ',', array_map( 'intval', $ids ) );

		// The IDs are cast to integers above, so the interpolated list is safe; the taxonomies are placeholders.
		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT DISTINCT tt.term_id, tt.taxonomy
         FROM {$wpdb->term_relationships} tr
         JOIN {$wpdb->term_taxonomy} tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
         WHERE tr.object_id IN ($ids_list) AND tt.taxonomy IN (" . implode( ',', array_fill( 0, count( $taxonomies ), '%s' ) ) . ')',
				$taxonomies
			)
		);
		// phpcs:enable

		$by_taxonomy = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			$by_taxonomy[ (string) $row->taxonomy ][] = (int) $row->term_id;
		}

		return $by_taxonomy;
	}

	/**
	 * Replaces the slugs that name a term of the taxonomy with its id; other values stay.
	 *
	 * @param array $values   Requested values.
	 * @param mixed $taxonomy Taxonomy slug.
	 *
	 * @return array
	 */
	private static function slugs_to_ids( array $values, mixed $taxonomy ): array {
		foreach ( $values as $key => $slug ) {
			$term = get_term_by( 'slug', $slug, $taxonomy );
			if ( $term ) {
				$values[ $key ] = $term->term_id;
			}
		}

		return $values;
	}
}
