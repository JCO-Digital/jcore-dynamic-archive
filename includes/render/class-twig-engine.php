<?php
/**
 * The Timber/Twig rendering engine.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

use Timber\FunctionWrapper;
use Timber\Loader;
use Timber\Timber;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Renders with Timber: Timber posts and the Twig templates under templates/ (and their theme
 * overrides).
 *
 * Calls Timber exactly as the 1.1 render files did, so the templates, the post objects and
 * Timber's own hooks see the same thing.
 */
final class Twig_Engine implements Rendering_Engine {

	/**
	 * Turns on Twig's compile cache unless the site configured caching itself. Hooked on
	 * `timber/twig/environment/options` at priority 5, so a site's own callback on the default
	 * priority still has the last word.
	 *
	 * Without it Twig parses and compiles every template on every request, which was about half
	 * of the time spent in Twig when rendering the block. The cache holds compiled templates
	 * only, never rendered output or data, in Timber's cache folder (`cache/twig` in Timber's
	 * directory). Timber has one Twig environment, so this applies to the theme's templates too.
	 *
	 * @param mixed $options The Twig environment options.
	 *
	 * @return mixed
	 */
	public static function environment_options( mixed $options ): mixed {
		if ( ! is_array( $options ) || ! empty( $options['cache'] ) ) {
			return $options;
		}

		/**
		 * Filters whether the plugin turns on Twig's compile cache for the site. Default true.
		 * Return false to keep Timber's default (no cache). A site that sets `cache` itself
		 * through `timber/twig/environment/options` is left alone either way.
		 *
		 * @param bool $enabled Whether to cache compiled templates.
		 */
		if ( apply_filters( 'jcore_dynamic_archive_twig_cache', true ) ) {
			$options['cache'] = true;
		}

		return $options;
	}

	/**
	 * Whether Timber is loaded.
	 *
	 * @return bool
	 */
	public function available(): bool {
		return class_exists( Timber::class );
	}

	/**
	 * Timber's context.
	 *
	 * @return array
	 */
	public function context(): array {
		return Timber::context();
	}

	/**
	 * A wrapper that calls get_block_wrapper_attributes() when the template prints it.
	 *
	 * @return mixed
	 */
	public function block_wrapper_attributes(): mixed {
		return new FunctionWrapper( 'get_block_wrapper_attributes' );
	}

	/**
	 * Runs the query through Timber::get_posts().
	 *
	 * @param array $args WP_Query args.
	 *
	 * @return Post_Result
	 */
	public function posts( array $args ): Post_Result {
		$posts = Timber::get_posts( $args );

		$found     = is_object( $posts ) && isset( $posts->found_posts ) ? (int) $posts->found_posts : 0;
		$wp_query  = is_object( $posts ) && method_exists( $posts, 'query' ) ? $posts->query() : null;
		$max_pages = $wp_query instanceof \WP_Query ? (int) $wp_query->max_num_pages : 0;

		return new Post_Result( $posts, $found, $max_pages );
	}

	/**
	 * Compiles the first Twig template that exists.
	 *
	 * @param array|string $templates  Template paths, in lookup order.
	 * @param array        $context    The template context.
	 * @param bool         $via_render Run Timber's `timber/render/*` hooks, as Timber::render() does.
	 *
	 * @return string
	 */
	public function render( array|string $templates, array $context, bool $via_render = false ): string {
		$output = Timber::compile( $templates, $context, false, Loader::CACHE_USE_DEFAULT, $via_render );

		return is_string( $output ) ? $output : '';
	}
}
