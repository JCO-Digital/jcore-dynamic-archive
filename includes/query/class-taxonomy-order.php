<?php
/**
 * Sorting by taxonomy term name.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Orders posts by the name of their term in a taxonomy (the `tax:{taxonomy}-ASC|DESC` sort).
 *
 * The archive query carries `jcore_dynamic_archive_sort_taxonomy` and `…_sort_order` query vars;
 * this prepends the term name to the ORDER BY of any query that has them.
 */
final class Taxonomy_Order {

	/**
	 * Hooks the clause filter.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_filter( 'posts_clauses', array( self::class, 'posts_clauses' ), 10, 2 );
	}

	/**
	 * Adds the term join and ordering to a query that sorts by taxonomy.
	 *
	 * Posts with several terms sort by their first (ascending) or last (descending) term name.
	 *
	 * @param array     $clauses The query clauses.
	 * @param \WP_Query $query   The query.
	 *
	 * @return array
	 */
	public static function posts_clauses( $clauses, $query ) {
		global $wpdb;
		$taxonomy = $query->get( 'jcore_dynamic_archive_sort_taxonomy' );
		$order    = strtoupper( $query->get( 'jcore_dynamic_archive_sort_order' ) ) === 'DESC' ? 'DESC' : 'ASC';
		if ( $taxonomy && taxonomy_exists( $taxonomy ) ) {
			$clauses['join'] .= " LEFT JOIN {$wpdb->term_relationships} AS jcore_tr ON {$wpdb->posts}.ID = jcore_tr.object_id";
			$clauses['join'] .= " LEFT JOIN {$wpdb->term_taxonomy} AS jcore_tt ON jcore_tr.term_taxonomy_id = jcore_tt.term_taxonomy_id AND jcore_tt.taxonomy = " . $wpdb->prepare( '%s', $taxonomy );
			$clauses['join'] .= " LEFT JOIN {$wpdb->terms} AS jcore_t ON jcore_tt.term_id = jcore_t.term_id";

			if ( empty( $clauses['groupby'] ) ) {
				$clauses['groupby'] = "{$wpdb->posts}.ID";
			} elseif ( ! str_contains( $clauses['groupby'], "{$wpdb->posts}.ID" ) ) {
				$clauses['groupby'] .= ", {$wpdb->posts}.ID";
			}

			$aggregate   = 'ASC' === $order ? 'MIN' : 'MAX';
			$tax_orderby = "$aggregate(jcore_t.name) $order";
			if ( ! empty( $clauses['orderby'] ) ) {
				$clauses['orderby'] = "$tax_orderby, {$clauses['orderby']}";
			} else {
				$clauses['orderby'] = $tax_orderby;
			}
		}
		return $clauses;
	}
}
