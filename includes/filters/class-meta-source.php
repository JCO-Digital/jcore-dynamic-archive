<?php
/**
 * Custom field (post meta) filters.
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
 * Filters by the value of a custom field: `{ "id": "city", "source": "meta", "key": "event_city" }`
 * in the `filters` attribute. The URL holds the stored values,
 * `dynamic-archive-{id}-filter[city][]=Northport`, never the key.
 *
 * A key works only when the block names it and the `jcore_dynamic_archive_filterable_meta_keys`
 * filter lists it for the post type; a filter whose key is not listed is not shown and changes
 * nothing. The list has no default and no wildcard, so a protected key (one that starts with `_`)
 * is never filterable unless a theme lists it on purpose.
 *
 * The options are the distinct non-empty values of the key among the published posts of the post
 * type, sorted by value, at most `jcore_dynamic_archive_meta_filter_max_options` of them (100 by
 * default). The lookup reads the postmeta table, so it is cached (see Option_Cache) and the cache
 * is invalidated when a value of a listed key changes.
 */
final class Meta_Source extends Value_Source {

	/**
	 * The most options a meta filter offers by default.
	 */
	public const DEFAULT_MAX_OPTIONS = 100;

	/**
	 * The longest meta key a filter can name (the meta_key column is indexed on 191 characters).
	 */
	public const MAX_KEY_LENGTH = 191;

	/**
	 * The source id.
	 *
	 * @return string
	 */
	public function id(): string {
		return 'meta';
	}

	/**
	 * The name the editor shows.
	 *
	 * @return string
	 */
	public function label(): string {
		return __( 'Custom field', 'jcore-dynamic-archive' );
	}

	/**
	 * The meta keys a theme allows filters on for a post type.
	 *
	 * @param string $post_type  The post type.
	 * @param array  $attributes The block attributes after the inherit merge; empty when the keys
	 *                           are looked up for every block (cache invalidation).
	 *
	 * @return string[]
	 */
	public static function allowed_keys( string $post_type, array $attributes ): array {
		/**
		 * Filters the custom field (post meta) keys that meta filters may use. A meta filter
		 * whose key is not in the list is not shown and does not change the query. There is no
		 * default and no wildcard: list every key, a protected key (`_` prefix) included, by name.
		 *
		 * @param string[] $keys       Allowed meta keys. Default empty.
		 * @param string   $post_type  The post type the block lists.
		 * @param array    $attributes The block attributes; empty when the plugin checks whether a
		 *                             changed meta value can affect any filter.
		 */
		$keys = apply_filters( 'jcore_dynamic_archive_filterable_meta_keys', array(), $post_type, $attributes );
		if ( ! is_array( $keys ) ) {
			return array();
		}

		return array_values( array_filter( $keys, static fn( $key ) => is_string( $key ) && '' !== $key ) );
	}

	/**
	 * Whether a meta key may be filtered on for a post type: a string the allow-list names.
	 *
	 * @param mixed  $key        The key the block names.
	 * @param string $post_type  The post type.
	 * @param array  $attributes The block attributes.
	 *
	 * @return bool
	 */
	public static function is_allowed_key( mixed $key, string $post_type, array $attributes ): bool {
		if ( ! is_string( $key ) || '' === $key || strlen( $key ) > self::MAX_KEY_LENGTH ) {
			return false;
		}

		return in_array( $key, self::allowed_keys( $post_type, $attributes ), true );
	}

	/**
	 * Any text value: a meta value can be any string.
	 *
	 * @param string        $value  The value.
	 * @param Filter_Config $filter The filter.
	 *
	 * @return bool
	 */
	protected function is_valid_value( string $value, Filter_Config $filter ): bool {
		return true;
	}

	/**
	 * Narrows the query to posts with any of the requested values of the key (`meta_query`), when
	 * the key is allowed for the post type. A `meta_query` the query already has is kept.
	 *
	 * @param array         $args   The query args.
	 * @param array         $values The requested values, from sanitize().
	 * @param Filter_Config $filter The filter.
	 * @param Block_Config  $block  The block attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function apply( array $args, array $values, Filter_Config $filter, Block_Config $block ): array {
		$post_type = self::post_type_of( $args, $block );
		if ( empty( $values ) || ! self::is_allowed_key( $filter->key, $post_type, $block->attributes() ) ) {
			return $args;
		}
		$clause = array(
			'key'     => $filter->key,
			'value'   => array_values( array_map( 'strval', $values ) ),
			'compare' => 'IN',
		);
		if ( empty( $args['meta_query'] ) || ! is_array( $args['meta_query'] ) ) {
			$args['meta_query'] = array( $clause ); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- What a meta filter is for; the README warns about it.
		} else {
			$args['meta_query'] = array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- As above.
				'relation' => 'AND',
				$args['meta_query'],
				$clause,
			);
		}

		return $args;
	}

	/**
	 * The template data of one filter, or nothing when the key is not allowed for the post type.
	 *
	 * @param Filter_Config  $filter  The filter.
	 * @param Option_Context $context The request, the block and its query.
	 *
	 * @return array
	 */
	public function options( Filter_Config $filter, Option_Context $context ): array {
		if ( ! self::is_allowed_key( $filter->key, $context->post_type, $context->attributes() ) ) {
			return array();
		}

		return parent::options( $filter, $context );
	}

	/**
	 * The filter's key as its default heading.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return string
	 */
	protected function default_label( Filter_Config $filter ): string {
		return is_string( $filter->key ) ? $filter->key : $this->label();
	}

	/**
	 * The values of the key among the published posts of the post type (or among the given
	 * posts), sorted, with their labels.
	 *
	 * @param Filter_Config  $filter   The filter.
	 * @param Option_Context $context  The request, the block and its query.
	 * @param int[]|null     $post_ids The posts of a faceted query, or null.
	 *
	 * @return array<string, string> Label by value.
	 */
	protected function values( Filter_Config $filter, Option_Context $context, ?array $post_ids ): array {
		$key       = (string) $filter->key;
		$post_type = $context->post_type;
		$max       = self::max_options( $key, $post_type );
		$stored    = null === $post_ids
			? Option_Cache::remember( $this->id(), $post_type, array( $key, $max ), static fn() => self::stored_values( $key, $post_type, null, $max ) )
			: Option_Cache::remember_for_posts( $post_ids, array( $this->id(), $key, $max ), static fn() => self::stored_values( $key, $post_type, $post_ids, $max ) );

		$values = array();
		foreach ( $stored as $value ) {
			$value = (string) $value;
			/**
			 * Filters the label of a meta filter option. The option's value is the stored meta
			 * value; a field plugin whose choices have labels stored elsewhere (an ACF select,
			 * for example) returns the choice label here.
			 *
			 * @param string $label     The label (plain text). Default the stored value.
			 * @param string $value     The stored value.
			 * @param string $meta_key  The meta key.
			 * @param string $post_type The post type the block lists.
			 */
			$label = apply_filters( 'jcore_dynamic_archive_meta_value_label', $value, $value, $key, $post_type );

			$values[ $value ] = is_scalar( $label ) && '' !== (string) $label ? (string) $label : $value;
		}

		return $values;
	}

	/**
	 * The most options a meta filter offers.
	 *
	 * @param string $key       The meta key.
	 * @param string $post_type The post type.
	 *
	 * @return int
	 */
	private static function max_options( string $key, string $post_type ): int {
		/**
		 * Filters the most options a meta filter offers: the first values, sorted, of the key
		 * among the published posts of the post type. A value past the limit is not offered,
		 * but a URL that names it still filters by it.
		 *
		 * @param int    $max       The most options. Default 100.
		 * @param string $meta_key  The meta key.
		 * @param string $post_type The post type.
		 */
		$max = (int) apply_filters( 'jcore_dynamic_archive_meta_filter_max_options', self::DEFAULT_MAX_OPTIONS, $key, $post_type );

		return max( 1, min( $max, 1000 ) );
	}

	/**
	 * The distinct values of a key among the published posts of the post type, or among the given
	 * posts, in value order: non-empty, not serialized, at most MAX_VALUE_LENGTH characters, and
	 * unchanged by the request sanitizing, so a value read back from the URL matches it.
	 *
	 * @param string     $key       The meta key.
	 * @param string     $post_type The post type.
	 * @param int[]|null $post_ids  The posts of a faceted query, or null.
	 * @param int        $max       The most values.
	 *
	 * @return string[]
	 */
	private static function stored_values( string $key, string $post_type, ?array $post_ids, int $max ): array {
		global $wpdb;

		if ( null === $post_ids ) {
			// The values that cannot be offered are dropped below, so read a few more than needed.
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Cached by Option_Cache::remember().
			$rows = $wpdb->get_col(
				$wpdb->prepare(
					"SELECT DISTINCT pm.meta_value FROM {$wpdb->postmeta} pm INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id WHERE pm.meta_key = %s AND p.post_type = %s AND p.post_status = 'publish' AND pm.meta_value <> '' ORDER BY pm.meta_value ASC LIMIT %d",
					$key,
					$post_type,
					$max * 2
				)
			);
		} else {
			$id_list = self::id_list( $post_ids );
			if ( null === $id_list ) {
				return array();
			}
			// The ids are cast to integers by id_list(). Cached by Option_Cache::remember_for_posts().
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$rows = $wpdb->get_col(
				$wpdb->prepare(
					"SELECT DISTINCT meta_value FROM {$wpdb->postmeta} WHERE meta_key = %s AND post_id IN ($id_list) AND meta_value <> '' ORDER BY meta_value ASC LIMIT %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- The ids are integers.
					$key,
					$max * 2
				)
			);
		}

		$values = array();
		foreach ( $rows as $value ) {
			$value = (string) $value;
			if ( is_serialized( $value ) || mb_strlen( $value ) > self::MAX_VALUE_LENGTH || sanitize_text_field( $value ) !== $value ) {
				continue;
			}
			$values[] = $value;
			if ( count( $values ) >= $max ) {
				break;
			}
		}

		return $values;
	}

	/**
	 * The post type a query lists, for the allow-list.
	 *
	 * @param array        $args  The query args.
	 * @param Block_Config $block The block attributes.
	 *
	 * @return string
	 */
	private static function post_type_of( array $args, Block_Config $block ): string {
		$post_type = $args['post_type'] ?? null;
		if ( is_array( $post_type ) ) {
			$post_type = reset( $post_type );
		}
		if ( ! is_string( $post_type ) || '' === $post_type ) {
			$post_type = Arrays::get( $block->attributes(), array( 'postType' ), 'post' );
		}

		return is_string( $post_type ) ? $post_type : 'post';
	}
}
