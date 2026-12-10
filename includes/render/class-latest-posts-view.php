<?php
/**
 * The Latest Posts block view.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

use Jcore\DynamicArchive\Query\Latest_Posts_Query;
use Jcore\DynamicArchive\Request\Page_Context;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Renders the Latest Posts block (and its Related Posts variation) with
 * `latest-posts/latest-posts.twig`.
 */
final class Latest_Posts_View {

	/**
	 * The block name.
	 */
	public const BLOCK_NAME = 'jcore/latest-posts';

	/**
	 * The template.
	 */
	public const TEMPLATE = 'latest-posts/latest-posts.twig';

	/**
	 * Creates the view of one block.
	 *
	 * @param Rendering_Engine $engine     The engine that fetches posts and renders templates.
	 * @param array            $attributes The block attributes.
	 * @param Page_Context     $page       The page the block renders on.
	 * @param mixed            $block      The WP_Block being rendered (the template's `block`).
	 */
	public function __construct(
		private readonly Rendering_Engine $engine,
		private readonly array $attributes,
		private readonly Page_Context $page,
		private readonly mixed $block = null,
	) {
	}

	/**
	 * Renders the block on the front end, from its render.php.
	 *
	 * @param array $attributes The block attributes.
	 * @param mixed $block      The WP_Block being rendered.
	 *
	 * @return string
	 */
	public static function render_block( array $attributes, mixed $block ): string {
		return ( new self( Engine::for_block( self::BLOCK_NAME ), $attributes, Page_Context::from_main_query(), $block ) )->render();
	}

	/**
	 * Renders the block.
	 *
	 * @return string
	 */
	public function render(): string {
		// Without its engine (Timber, by default) the block cannot render: show nothing rather
		// than fail the page. The editor preview says why.
		if ( ! $this->engine->available() ) {
			return '';
		}

		$attributes = $this->attributes;

		// First, before any query: the engine's context may set up the global post.
		$context               = $this->engine->context();
		$context['block']      = $this->block;
		$context['attributes'] = $attributes;

		$query = new Latest_Posts_Query( $attributes, $this->page );

		/**
		 * Filters the latest posts args for the latest posts block.
		 *
		 * @param array $args       The latest posts args.
		 * @param array $attributes The attributes of the latest posts block.
		 */
		$args        = apply_filters( 'jcore_latest_posts_args', $query->args(), $attributes ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Public hook name, kept as it is for existing callbacks.
		$found_posts = $this->engine->posts( $args )->to_array();

		$fallback_args = $query->backfill_args( $args, $found_posts );
		if ( null !== $fallback_args ) {
			/** This filter is documented above. */
			$fallback_args  = apply_filters( 'jcore_latest_posts_args', $fallback_args, $attributes ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Public hook name, kept as it is for existing callbacks.
			$fallback_posts = $this->engine->posts( $fallback_args )->to_array();
			$found_posts    = array_merge( $found_posts, $fallback_posts );
		}

		$context['posts']                    = $found_posts;
		$context['block_wrapper_attributes'] = $this->engine->block_wrapper_attributes();

		return $this->engine->render( self::TEMPLATE, $context, true );
	}
}
