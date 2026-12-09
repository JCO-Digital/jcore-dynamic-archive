<?php
/**
 * Rendering engine selection.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Picks the rendering engine of a block.
 */
final class Engine {

	/**
	 * The engine a block renders with: Twig_Engine unless the
	 * `jcore_dynamic_archive_rendering_engine` filter returns another Rendering_Engine.
	 *
	 * @param string $block_name The block being rendered, e.g. `jcore/dynamic-archive`.
	 *
	 * @return Rendering_Engine
	 */
	public static function for_block( string $block_name ): Rendering_Engine {
		$default = new Twig_Engine();

		/**
		 * Filters the rendering engine of a block.
		 *
		 * The engine fetches the posts and renders the templates, so its templates decide what
		 * a post object is. Anything but a Rendering_Engine is ignored.
		 *
		 * @param Rendering_Engine $engine     The engine, Twig_Engine by default.
		 * @param string           $block_name The block being rendered.
		 */
		$engine = apply_filters( 'jcore_dynamic_archive_rendering_engine', $default, $block_name );

		return $engine instanceof Rendering_Engine ? $engine : $default;
	}
}
