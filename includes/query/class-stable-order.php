<?php
/**
 * A fixed order for posts the sort field cannot tell apart.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Ends the ORDER BY of a "load more" query with the post id.
 *
 * Posts with the same value in the sort field (one publish time for imported posts, one title,
 * one menu order) have no order of their own, and the database may list them differently from
 * one query to the next: MySQL does, depending on the LIMIT. "Load more" shows the result of
 * several queries as one list (the first pages, then each further page alone, see
 * Render\Only_Page), so one post could come twice and another not at all. With the id as the
 * last sort field, every query of the block lists the posts in the same order.
 *
 * The id follows the direction of the sort field before it. Newest first then also means the
 * highest id first, and MySQL can still read the order from the index on type, status, date and
 * id instead of sorting every post.
 *
 * It applies to queries that carry the QUERY_VAR query var; Archive_View sets it.
 */
final class Stable_Order {

	/**
	 * The query var that marks a query whose order ends with the post id.
	 */
	public const QUERY_VAR = 'jcore_dynamic_archive_stable_order';

	/**
	 * Hooks the clause filter, after every other callback: the id goes last.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_filter( 'posts_clauses', array( self::class, 'posts_clauses' ), PHP_INT_MAX, 2 );
	}

	/**
	 * Adds the post id to the ORDER BY of a marked query.
	 *
	 * Left alone: a query without an order, a random order, and an order that names the id
	 * already (by id, or the given order of `post__in`).
	 *
	 * @param mixed $clauses The query clauses.
	 * @param mixed $query   The query.
	 *
	 * @return mixed
	 */
	public static function posts_clauses( mixed $clauses, mixed $query ): mixed {
		global $wpdb;
		if ( ! is_array( $clauses ) || ! $query instanceof \WP_Query || ! $query->get( self::QUERY_VAR ) ) {
			return $clauses;
		}

		$orderby = is_string( $clauses['orderby'] ?? null ) ? trim( $clauses['orderby'] ) : '';
		$post_id = "{$wpdb->posts}.ID";
		if ( '' === $orderby || str_contains( $orderby, $post_id ) || 1 === preg_match( '/\bRAND\s*\(/i', $orderby ) ) {
			return $clauses;
		}

		$direction          = 1 === preg_match( '/\bDESC$/i', $orderby ) ? 'DESC' : 'ASC';
		$clauses['orderby'] = "$orderby, $post_id $direction";

		return $clauses;
	}
}
