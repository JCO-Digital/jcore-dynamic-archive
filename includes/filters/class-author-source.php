<?php
/**
 * Author filters.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Config\Filter_Config;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Filters by post author: `{ "id": "author", "source": "author" }` in the `filters` attribute.
 * The URL holds user ids, `dynamic-archive-{id}-filter[author][]=3`; the options are the users
 * with published posts of the block's post type, by name.
 */
final class Author_Source extends Value_Source {

	/**
	 * The source id.
	 *
	 * @return string
	 */
	public function id(): string {
		return 'author';
	}

	/**
	 * The name the editor shows.
	 *
	 * @return string
	 */
	public function label(): string {
		return __( 'Author', 'jcore-dynamic-archive' );
	}

	/**
	 * A user id: digits, not zero.
	 *
	 * @param string        $value  The value.
	 * @param Filter_Config $filter The filter.
	 *
	 * @return bool
	 */
	protected function is_valid_value( string $value, Filter_Config $filter ): bool {
		return 1 === preg_match( '/^[1-9][0-9]{0,9}$/', $value );
	}

	/**
	 * Narrows the query to posts by the requested users (`author__in`). Inside an author
	 * restriction the query already has (an inherited author archive), the two are combined.
	 *
	 * @param array         $args   The query args.
	 * @param array         $values The requested user ids, from sanitize().
	 * @param Filter_Config $filter The filter.
	 * @param Block_Config  $block  The block attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function apply( array $args, array $values, Filter_Config $filter, Block_Config $block ): array {
		$ids = array_values( array_unique( array_map( 'absint', $values ) ) );
		if ( ! empty( $args['author__in'] ) && is_array( $args['author__in'] ) ) {
			$ids = array_values( array_intersect( $ids, array_map( 'absint', $args['author__in'] ) ) );
		}
		// An empty author__in would not restrict the query at all.
		$args['author__in'] = empty( $ids ) ? array( 0 ) : $ids;

		return $args;
	}

	/**
	 * The users with published posts of the post type (or among the given posts), by display
	 * name.
	 *
	 * @param Filter_Config  $filter   The filter.
	 * @param Option_Context $context  The request, the block and its query.
	 * @param int[]|null     $post_ids The posts of a faceted query, or null.
	 *
	 * @return array<string, string> Display name by user id.
	 */
	protected function values( Filter_Config $filter, Option_Context $context, ?array $post_ids ): array {
		$post_type = $context->post_type;
		if ( null === $post_ids ) {
			return Option_Cache::remember(
				$this->id(),
				$post_type,
				array(),
				static fn() => self::names( self::author_ids_of_post_type( $post_type ) )
			);
		}

		$all = $this->values( $filter, $context, null );
		$ids = Option_Cache::remember_for_posts( $post_ids, array( $this->id() ), static fn() => self::author_ids_of_posts( $post_ids ) );
		$ids = array_fill_keys( array_map( 'strval', $ids ), true );

		return array_intersect_key( $all, $ids );
	}

	/**
	 * The authors of the published posts of a post type.
	 *
	 * @param string $post_type The post type.
	 *
	 * @return int[]
	 */
	private static function author_ids_of_post_type( string $post_type ): array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Cached by Option_Cache::remember().
		$ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT DISTINCT post_author FROM {$wpdb->posts} WHERE post_type = %s AND post_status = 'publish'",
				$post_type
			)
		);

		return array_map( 'intval', $ids );
	}

	/**
	 * The authors of the given posts.
	 *
	 * @param int[] $post_ids Post ids.
	 *
	 * @return int[]
	 */
	private static function author_ids_of_posts( array $post_ids ): array {
		global $wpdb;

		$post_ids = self::sql_post_ids( $post_ids );
		if ( empty( $post_ids ) ) {
			return array();
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Cached by Option_Cache::remember_for_posts().
		$ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT DISTINCT post_author FROM {$wpdb->posts} WHERE ID IN (" . implode( ',', array_fill( 0, count( $post_ids ), '%d' ) ) . ')',
				$post_ids
			)
		);

		return array_map( 'intval', $ids );
	}

	/**
	 * Display names of existing users, sorted by name.
	 *
	 * @param int[] $ids User ids.
	 *
	 * @return array<string, string> Display name by user id.
	 */
	private static function names( array $ids ): array {
		$ids = array_values( array_filter( $ids ) );
		if ( empty( $ids ) ) {
			return array();
		}
		$users = get_users(
			array(
				'include' => $ids,
				'orderby' => 'display_name',
				'order'   => 'ASC',
				'fields'  => array( 'ID', 'display_name' ),
			)
		);
		$names = array();
		foreach ( $users as $user ) {
			// Display names are stored with HTML special characters escaped.
			$names[ (string) $user->ID ] = wp_specialchars_decode( (string) $user->display_name, ENT_QUOTES );
		}

		return $names;
	}
}
