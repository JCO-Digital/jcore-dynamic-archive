<?php
/**
 * The rendering seam.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Fetches posts and renders templates for the blocks.
 *
 * The engine owns both steps, because the post objects are part of the template contract (the
 * Twig templates receive Timber posts). Twig_Engine is the only engine; the
 * `jcore_dynamic_archive_rendering_engine` filter can swap in another one.
 */
interface Rendering_Engine {

	/**
	 * Whether the engine can run on this site.
	 *
	 * @return bool
	 */
	public function available(): bool;

	/**
	 * The base template context, before the block adds its own keys.
	 *
	 * Called first, before any query runs: Twig_Engine's Timber::context() also sets up the
	 * global post on singular pages.
	 *
	 * @return array
	 */
	public function context(): array;

	/**
	 * The value the templates print as `block_wrapper_attributes`: the attributes of the block
	 * being rendered, resolved when the template prints them.
	 *
	 * @return mixed
	 */
	public function block_wrapper_attributes(): mixed;

	/**
	 * Runs a query.
	 *
	 * @param array $args WP_Query args.
	 *
	 * @return Post_Result
	 */
	public function posts( array $args ): Post_Result;

	/**
	 * Renders the first template that exists.
	 *
	 * @param array|string $templates  Template paths, in lookup order.
	 * @param array        $context    The template context.
	 * @param bool         $via_render Run the engine's "render" hooks instead of its "compile"
	 *                                 hooks (Timber's `timber/render/*` instead of
	 *                                 `timber/compile/*`). The Latest Posts and Post Picker blocks
	 *                                 have always rendered that way.
	 *
	 * @return string
	 */
	public function render( array|string $templates, array $context, bool $via_render = false ): string;
}
