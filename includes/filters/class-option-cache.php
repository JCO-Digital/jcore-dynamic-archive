<?php
/**
 * Cache of the options the author, date and meta filters offer.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Caches what the author, date and meta filter sources look up in the database, so a page view
 * does not query it again.
 *
 * - What a post type has (all authors, years, months or values of a meta key) is kept in a
 *   transient, or in the object cache when the site has a persistent one, for a day
 *   (`jcore_dynamic_archive_filter_options_cache_ttl`). Every key carries a version number,
 *   stored in an option; bumping it invalidates them all. It is bumped when a post of a public
 *   or admin-editable post type is saved or deleted, when a user's profile changes or the user is
 *   deleted, and when a value of a meta key that meta filters may use
 *   (`jcore_dynamic_archive_filterable_meta_keys`) is added, changed or deleted.
 * - What the posts of one faceted query have is kept in the object cache only, keyed by the
 *   query and the `posts` last-changed time that core bumps on every post and meta change (and
 *   for their terms also the `terms` one, bumped when a post's terms or a term change). With
 *   a persistent object cache that spares the database; without one it only lasts the request,
 *   and no transient is written per filter combination a visitor tries.
 */
final class Option_Cache {

	/**
	 * Object cache group.
	 */
	public const CACHE_GROUP = 'jcore_dynamic_archive_filter_options';

	/**
	 * Option holding the cache version; bumping it invalidates every key.
	 */
	public const VERSION_OPTION = 'jcore_dynamic_archive_filter_options_version';

	/**
	 * Prefix of the cache keys (and so of the transient names).
	 */
	public const KEY_PREFIX = 'jcore_dafo_';

	/**
	 * Whether the hooks have been added.
	 *
	 * @var bool
	 */
	private static bool $registered = false;

	/**
	 * Hooks the invalidation.
	 *
	 * @return void
	 */
	public static function register(): void {
		if ( self::$registered ) {
			return;
		}
		self::$registered = true;

		add_action( 'save_post', array( self::class, 'on_save_post' ), 10, 2 );
		add_action( 'deleted_post', array( self::class, 'on_deleted_post' ), 10, 2 );
		add_action( 'profile_update', array( self::class, 'invalidate' ), 10, 0 );
		add_action( 'deleted_user', array( self::class, 'invalidate' ), 10, 0 );
		foreach ( array( 'added_post_meta', 'updated_post_meta', 'deleted_post_meta' ) as $hook ) {
			add_action( $hook, array( self::class, 'on_meta_change' ), 10, 3 );
		}
	}

	/**
	 * The value of a lookup over every published post of a post type, from the cache or computed
	 * and stored.
	 *
	 * @param string   $source    The filter source id, e.g. `author`.
	 * @param string   $post_type The post type.
	 * @param array    $parts     What else the value depends on (e.g. the meta key).
	 * @param callable $compute   Computes the value (an array) on a cache miss.
	 *
	 * @return array
	 */
	public static function remember( string $source, string $post_type, array $parts, callable $compute ): array {
		$key    = self::KEY_PREFIX . md5( self::version() . '|' . $source . '|' . $post_type . '|' . wp_json_encode( $parts ) );
		$cached = wp_using_ext_object_cache() ? wp_cache_get( $key, self::CACHE_GROUP ) : get_transient( $key );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$value = $compute();
		$value = is_array( $value ) ? $value : array();
		$ttl   = self::ttl( $source, $post_type );
		if ( wp_using_ext_object_cache() ) {
			wp_cache_set( $key, $value, self::CACHE_GROUP, $ttl );
		} else {
			set_transient( $key, $value, $ttl );
		}

		return $value;
	}

	/**
	 * The value of a lookup over the posts of one faceted query, from the object cache or
	 * computed and stored there (see the class description).
	 *
	 * @param int[]    $post_ids The posts the value is looked up for.
	 * @param array    $parts    What else the value depends on (source, key, granularity).
	 * @param callable $compute  Computes the value (an array) on a cache miss.
	 * @param string[] $changed  The cache groups whose last-changed time the value depends on:
	 *                           `posts` (posts and their meta) by default, plus `terms` for a
	 *                           lookup of the posts' terms, which core bumps when a post's terms
	 *                           or a term change.
	 *
	 * @return array
	 */
	public static function remember_for_posts( array $post_ids, array $parts, callable $compute, array $changed = array( 'posts' ) ): array {
		$last_changed = implode( '|', array_map( 'wp_cache_get_last_changed', $changed ) );
		$key          = 'posts_' . md5( implode( ',', $post_ids ) . '|' . wp_json_encode( $parts ) . '|' . $last_changed . '|' . self::version() );
		$cached       = wp_cache_get( $key, self::CACHE_GROUP );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$value = $compute();
		$value = is_array( $value ) ? $value : array();
		wp_cache_set( $key, $value, self::CACHE_GROUP, HOUR_IN_SECONDS );

		return $value;
	}

	/**
	 * How long a lookup is kept.
	 *
	 * @param string $source    The filter source id.
	 * @param string $post_type The post type.
	 *
	 * @return int Seconds.
	 */
	public static function ttl( string $source, string $post_type ): int {
		/**
		 * Filters how long the options of the author, date and meta filters are cached.
		 *
		 * @param int    $ttl       Seconds, one day by default.
		 * @param string $source    The filter source: `author`, `date` or `meta`.
		 * @param string $post_type The post type.
		 */
		$ttl = (int) apply_filters( 'jcore_dynamic_archive_filter_options_cache_ttl', DAY_IN_SECONDS, $source, $post_type );

		return $ttl > 0 ? $ttl : DAY_IN_SECONDS;
	}

	/**
	 * The cache version.
	 *
	 * @return int
	 */
	public static function version(): int {
		return max( 1, absint( get_option( self::VERSION_OPTION, 1 ) ) );
	}

	/**
	 * Invalidates every cached lookup.
	 *
	 * @return void
	 */
	public static function invalidate(): void {
		update_option( self::VERSION_OPTION, self::version() + 1, false );
	}

	/**
	 * Whether posts of a post type can be listed by an archive: public or editable in the admin.
	 * Menu items, templates, revisions and the like are not.
	 *
	 * @param string $post_type The post type.
	 *
	 * @return bool
	 */
	private static function is_listed( string $post_type ): bool {
		$object = get_post_type_object( $post_type );

		return null !== $object && ( $object->public || $object->show_ui );
	}

	/**
	 * Invalidates when a post of a listed post type is saved (a new post, another author, date
	 * or status).
	 *
	 * @param int      $post_id The post ID.
	 * @param \WP_Post $post    The post.
	 *
	 * @return void
	 */
	public static function on_save_post( int $post_id, \WP_Post $post ): void {
		if ( wp_is_post_autosave( $post_id ) || wp_is_post_revision( $post_id ) || ! self::is_listed( $post->post_type ) ) {
			return;
		}

		self::invalidate();
	}

	/**
	 * Invalidates when a post of a listed post type is deleted.
	 *
	 * @param int           $post_id The post ID.
	 * @param \WP_Post|null $post    The post.
	 *
	 * @return void
	 */
	public static function on_deleted_post( int $post_id, mixed $post = null ): void {
		$post_type = $post instanceof \WP_Post ? $post->post_type : get_post_type( $post_id );
		if ( ! is_string( $post_type ) || ! self::is_listed( $post_type ) ) {
			return;
		}

		self::invalidate();
	}

	/**
	 * Invalidates when a value of a meta key that meta filters may use for the post's type is
	 * added, changed or deleted. Other keys (edit locks, caches, fields nobody filters by) are
	 * left alone, so routine meta writes do not empty the cache.
	 *
	 * @param mixed $meta_ids The meta id, or ids when deleting.
	 * @param mixed $post_id  The post ID.
	 * @param mixed $meta_key The meta key.
	 *
	 * @return void
	 */
	public static function on_meta_change( mixed $meta_ids, mixed $post_id, mixed $meta_key ): void {
		unset( $meta_ids );
		if ( ! is_string( $meta_key ) || '' === $meta_key ) {
			return;
		}
		$post_type = get_post_type( (int) $post_id );
		if ( ! is_string( $post_type ) || ! self::is_listed( $post_type ) ) {
			return;
		}
		if ( Meta_Source::is_allowed_key( $meta_key, $post_type, array() ) ) {
			self::invalidate();
		}
	}
}
