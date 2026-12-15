<?php
/**
 * Object cache of the archive block's rendered template.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Caches the HTML the rendering engine returns for the archive block. On by default; the
 * `jcore_dynamic_archive_output_cache` filter turns it off.
 *
 * Only the template output is cached. The block still builds its whole context on every request
 * (the posts query, the filter options, every hook, the Interactivity API state), and the
 * directives are processed afterwards; a hit skips only the template run, which in Timber also
 * runs the teaser's own lookups (terms, meta, authors).
 *
 * The key is the template plus everything passed to it (as Timber's own output cache does), and,
 * because a teaser looks up data that is not in that context, the times WordPress last changed
 * posts and their meta, terms, users and comments, the sticky posts, the locale, the theme and the
 * plugin version.
 * Nothing is cached for logged-in users, for previews, or when a listed post has a password.
 *
 * What it cannot see is a theme template that shows something per visitor (a nonce, a cookie,
 * the visitor's location, "x minutes ago"): a site with such a teaser turns the cache off.
 */
final class Output_Cache {

	/**
	 * Object cache group.
	 */
	public const GROUP = 'jcore_dynamic_archive_output';

	/**
	 * Object cache key prefix.
	 */
	private const PREFIX = 'jcore_dao_';

	/**
	 * Core cache groups whose last-changed time is part of the key.
	 */
	private const LAST_CHANGED = array( 'posts', 'terms', 'users', 'comments' );

	/**
	 * The rendered template, from the cache when it holds it.
	 *
	 * @param array|string $templates  The template paths, in lookup order.
	 * @param array        $context    The template context.
	 * @param array        $attributes The block attributes.
	 * @param callable     $render     Renders the template: fn(): string.
	 *
	 * @return string
	 */
	public static function remember( array|string $templates, array $context, array $attributes, callable $render ): string {
		$key = self::key( $templates, $context, $attributes );
		if ( null === $key ) {
			return (string) $render();
		}

		$found  = false;
		$cached = wp_cache_get( $key, self::GROUP, false, $found );
		if ( $found && is_string( $cached ) ) {
			return $cached;
		}

		$output = (string) $render();

		/**
		 * Filters how long a rendered archive block stays in the output cache, in seconds.
		 * Zero keeps it until the object cache drops it.
		 *
		 * @param int   $ttl        Seconds. Default one hour.
		 * @param array $attributes The attributes of the dynamic archive block.
		 */
		$ttl = absint( apply_filters( 'jcore_dynamic_archive_output_cache_ttl', HOUR_IN_SECONDS, $attributes ) );
		wp_cache_set( $key, $output, self::GROUP, $ttl );

		return $output;
	}

	/**
	 * The cache key, or null when this render must not be cached.
	 *
	 * @param array|string $templates  The template paths, in lookup order.
	 * @param array        $context    The template context.
	 * @param array        $attributes The block attributes.
	 *
	 * @return string|null
	 */
	private static function key( array|string $templates, array $context, array $attributes ): ?string {
		/**
		 * Filters whether the archive block's rendered template is cached in the object cache.
		 *
		 * On by default. Turn it off when the theme's archive or teaser templates show anything
		 * per visitor: the key holds the template context and when posts, meta, terms, users and
		 * comments last changed, not what a template reads from the request, cookies or the clock.
		 *
		 * @param bool  $enabled    Whether to cache. Default true.
		 * @param array $attributes The attributes of the dynamic archive block.
		 */
		if ( ! apply_filters( 'jcore_dynamic_archive_output_cache', true, $attributes ) ) {
			return null;
		}

		if ( is_user_logged_in() || is_preview() || is_customize_preview() || self::has_protected_post( $context['posts'] ?? array() ) ) {
			return null;
		}

		ksort( $context );
		$encoded = wp_json_encode( $context );
		if ( false === $encoded ) {
			return null;
		}

		$last_changed = array();
		foreach ( self::LAST_CHANGED as $group ) {
			$last_changed[] = wp_cache_get_last_changed( $group );
		}

		$theme = wp_get_theme();

		return self::PREFIX . md5(
			implode(
				"\n",
				array(
					defined( 'JCORE_DYNAMIC_ARCHIVE_VERSION' ) ? JCORE_DYNAMIC_ARCHIVE_VERSION : '',
					get_stylesheet(),
					(string) $theme->get( 'Version' ),
					determine_locale(),
					implode( '|', $last_changed ),
					// Sticky posts are an option, which no last-changed time covers.
					implode( ',', array_map( 'intval', (array) get_option( 'sticky_posts', array() ) ) ),
					implode( '|', (array) $templates ),
					$encoded,
				)
			)
		);
	}

	/**
	 * Whether a listed post has a password: its teaser depends on the visitor's password cookie.
	 *
	 * @param mixed $posts The posts in the template context.
	 *
	 * @return bool
	 */
	private static function has_protected_post( mixed $posts ): bool {
		if ( ! is_iterable( $posts ) ) {
			return false;
		}

		foreach ( $posts as $post ) {
			$password = is_object( $post ) ? ( $post->post_password ?? '' ) : ( is_array( $post ) ? ( $post['post_password'] ?? '' ) : '' );
			if ( '' !== (string) $password ) {
				return true;
			}
		}

		return false;
	}
}
