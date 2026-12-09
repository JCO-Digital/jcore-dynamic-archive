<?php
/**
 * Inherited query args.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Merges the args a block inherits from the main query (Page_Context::inherited_query_args())
 * into its own query args.
 */
final class Inherited_Query {

	/**
	 * The date archive keys a block inherits.
	 */
	private const DATE_KEYS = array( 'year', 'monthnum', 'day' );

	/**
	 * Merges inherited args into a Dynamic Archive query.
	 *
	 * The archive's post type follows the inherited one (the first, when it is a list), and an
	 * unknown post type falls back to `post`. A block with its own search keeps it; otherwise the
	 * inherited search applies.
	 *
	 * @param array $attributes The block attributes.
	 * @param array $args       The query args so far.
	 * @param array $inherited  The inherited args.
	 *
	 * @return array{0: array, 1: array} The attributes with the post type that applies, and the args.
	 */
	public static function merge_into_archive( array $attributes, array $args, array $inherited ): array {
		if ( ! empty( $inherited['post_type'] ) ) {
			$args['post_type']      = $inherited['post_type'];
			$attributes['postType'] = is_array( $inherited['post_type'] ) ? $inherited['post_type'][0] : $inherited['post_type'];
		}

		if ( ! empty( $inherited['tax_query'] ) ) {
			$args['tax_query'] = array_merge( $args['tax_query'] ?? array(), $inherited['tax_query'] ); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- The archive's own term.
		}

		if ( ! empty( $inherited['author'] ) ) {
			$args['author'] = $inherited['author'];
		}

		if ( ! ( $attributes['search'] ?? false ) && ! empty( $inherited['s'] ) ) {
			$args['s'] = $inherited['s'];
		}

		foreach ( self::DATE_KEYS as $date_key ) {
			if ( ! empty( $inherited[ $date_key ] ) ) {
				$args[ $date_key ] = $inherited[ $date_key ];
			}
		}

		$selected_post_type = get_post_type_object( $attributes['postType'] );
		if ( ! $selected_post_type ) {
			$selected_post_type = get_post_type_object( 'post' );
		}
		$attributes['postType'] = $selected_post_type->name;

		return array( $attributes, $args );
	}

	/**
	 * Merges inherited args into a Latest Posts query. The inherited term replaces any other.
	 *
	 * @param array $args      The query args so far.
	 * @param array $inherited The inherited args.
	 *
	 * @return array
	 */
	public static function merge_into_latest( array $args, array $inherited ): array {
		if ( ! empty( $inherited['post_type'] ) ) {
			$args['post_type'] = $inherited['post_type'];
		}
		if ( ! empty( $inherited['tax_query'] ) ) {
			$args['tax_query'] = $inherited['tax_query']; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- The archive's own term.
		}
		if ( ! empty( $inherited['author'] ) ) {
			$args['author'] = $inherited['author'];
		}
		if ( ! empty( $inherited['s'] ) ) {
			$args['s'] = $inherited['s'];
		}
		foreach ( self::DATE_KEYS as $date_key ) {
			if ( ! empty( $inherited[ $date_key ] ) ) {
				$args[ $date_key ] = $inherited[ $date_key ];
			}
		}

		return $args;
	}
}
