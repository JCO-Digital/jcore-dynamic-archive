<?php
/**
 * The sort step of the archive query.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

use Jcore\DynamicArchive\Filters\Taxonomy_Source;
use Jcore\DynamicArchive\Registry;
use Jcore\DynamicArchive\Request\Request_State;
use Jcore\DynamicArchive\Sort\Sort_Registry;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Applies the visitor's sort choice (or the block's own order) to the query args, and lists
 * the sort options the block offers, from the sort registry.
 *
 * Sort values look like `date-DESC`, `title-ASC` or `tax:{taxonomy}-ASC`.
 */
final class Sorting {

	/**
	 * Fields a sort value or the `orderby` parameter may name. Anything else orders by date.
	 */
	public const ALLOWED_ORDER_BY = array( 'date', 'post_date', 'title', 'post_title', 'modified', 'author', 'ID', 'menu_order' );

	/**
	 * Sets `order` and `orderby` (and the taxonomy sort query vars for `tax:` values): through
	 * the registered sort option with the requested id, else by reading the value as
	 * `{field}-{ASC|DESC}` or `tax:{taxonomy}-{ASC|DESC}`.
	 *
	 * @param array              $args       The query args.
	 * @param array              $attributes The block attributes.
	 * @param Request_State      $request    The visitor's request.
	 * @param Sort_Registry|null $sorts      The sort options, or null for the plugin's registry.
	 *
	 * @return array
	 */
	public static function apply( array $args, array $attributes, Request_State $request, ?Sort_Registry $sorts = null ): array {
		$sort = $request->sort();
		if ( $sort ) {
			$option = ( $sorts ?? Registry::instance()->sort() )->get( $sort );
			$args   = null !== $option ? $option->apply( $args ) : self::apply_value( $args, $sort );
		} else {
			$order           = $request->order( (string) ( $attributes['order'] ?? 'DESC' ) );
			$args['order']   = strtoupper( $order ) === 'ASC' ? 'ASC' : 'DESC';
			$orderby         = $request->orderby( (string) ( $attributes['orderBy'] ?? 'post_date' ) );
			$args['orderby'] = in_array( $orderby, self::ALLOWED_ORDER_BY, true ) ? $orderby : 'post_date';
		}

		// A taxonomy sort only by a taxonomy the block may use; the date order stays. The value
		// comes from the URL, so a taxonomy that is not public needs the block to offer the sort.
		$sort_taxonomy = $args['jcore_dynamic_archive_sort_taxonomy'] ?? null;
		if ( null !== $sort_taxonomy && ! Taxonomy_Source::is_allowed( $sort_taxonomy, $attributes, Sort_Registry::block_offers( $sort_taxonomy, $attributes ) ) ) {
			unset( $args['jcore_dynamic_archive_sort_taxonomy'], $args['jcore_dynamic_archive_sort_order'] );
		}

		// Ensure orderby values are compatible with WP_Query.
		if ( 'date' === ( $args['orderby'] ?? null ) ) {
			$args['orderby'] = 'post_date';
		} elseif ( 'title' === ( $args['orderby'] ?? null ) ) {
			$args['orderby'] = 'post_title';
		}

		return $args;
	}

	/**
	 * Reads a sort value as `{field}-{ASC|DESC}`, `{field}` (ascending) or
	 * `tax:{taxonomy}-{ASC|DESC}`, and sets the order. A field outside ALLOWED_ORDER_BY orders
	 * by date.
	 *
	 * @param array  $args The query args.
	 * @param string $sort The sort value.
	 *
	 * @return array
	 */
	public static function apply_value( array $args, string $sort ): array {
		if ( str_starts_with( $sort, 'tax:' ) ) {
			$tax_sort = str_replace( 'tax:', '', $sort );
			if ( preg_match( '/^(.*)-(ASC|DESC)$/i', $tax_sort, $matches ) ) {
				$args['jcore_dynamic_archive_sort_taxonomy'] = sanitize_key( $matches[1] );
				$args['jcore_dynamic_archive_sort_order']    = strtoupper( $matches[2] );
			} else {
				$args['jcore_dynamic_archive_sort_taxonomy'] = sanitize_key( $tax_sort );
				$args['jcore_dynamic_archive_sort_order']    = 'ASC';
			}
			// Set a default orderby so WP_Query generates an ORDER BY clause we can prepend to.
			$args['orderby'] = 'post_date';
			$args['order']   = $args['jcore_dynamic_archive_sort_order'];
		} elseif ( preg_match( '/^(.*)-(ASC|DESC)$/i', $sort, $matches ) ) {
			$args['orderby'] = in_array( $matches[1], self::ALLOWED_ORDER_BY, true ) ? $matches[1] : 'post_date';
			$args['order']   = strtoupper( $matches[2] );
		} else {
			$args['orderby'] = in_array( $sort, self::ALLOWED_ORDER_BY, true ) ? $sort : 'post_date';
			$args['order']   = 'ASC';
		}

		return $args;
	}

	/**
	 * The sort options the block offers, in the order the block lists them.
	 *
	 * @param array              $attributes The block attributes.
	 * @param Request_State      $request    The visitor's request (marks the chosen option).
	 * @param Sort_Registry|null $sorts      The sort options, or null for the plugin's registry.
	 *
	 * @return array<int, array{value: string, label: string, selected: bool}>
	 */
	public static function options( array $attributes, Request_State $request, ?Sort_Registry $sorts = null ): array {
		if ( ! ( $attributes['showSort'] ?? false ) ) {
			return array();
		}
		$selected_options = $attributes['sortOptions'] ?? array();
		$current_sort     = $request->selected_sort();
		$sorts            = $sorts ?? Registry::instance()->sort();

		$all_options = array();
		foreach ( $sorts->all() as $id => $option ) {
			$all_options[ $id ] = $option->label();
		}

		// Add taxonomies.
		foreach ( $sorts->taxonomy_options( $attributes['postType'], $attributes ) as $id => $option ) {
			$all_options[ $id ] = $option->label();
		}

		$sort_options = array();
		foreach ( $selected_options as $option_value ) {
			if ( isset( $all_options[ $option_value ] ) ) {
				$sort_options[] = array(
					'value'    => $option_value,
					'label'    => $all_options[ $option_value ],
					'selected' => $current_sort === $option_value,
				);
			}
		}

		return $sort_options;
	}
}
