<?php
/**
 * The Post Picker block view.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Query\Post_Picker_Query;
use Jcore\DynamicArchive\Request\Page_Context;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Renders the Post Picker block with `post-picker/post-picker.twig`.
 */
final class Post_Picker_View {

	/**
	 * The block name.
	 */
	public const BLOCK_NAME = 'jcore/post-picker';

	/**
	 * The template.
	 */
	public const TEMPLATE = 'post-picker/post-picker.twig';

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
		$context['heading']    = wp_kses( (string) Arrays::get( $attributes, array( 'heading' ), '' ), array() );

		$args        = ( new Post_Picker_Query( $attributes, $this->page ) )->args();
		$found_posts = array();
		if ( null !== $args ) {
			/**
			 * Filters the query args of the post picker block.
			 *
			 * @param array $args       The query args.
			 * @param array $attributes The attributes of the post picker block.
			 */
			$args        = apply_filters( 'jcore_post_picker_args', $args, $attributes ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Public hook name, kept as it is for existing callbacks.
			$found_posts = $this->engine->posts( $args )->to_array();
		}

		$context['posts']                    = $found_posts;
		$context['block_wrapper_attributes'] = $this->engine->block_wrapper_attributes();

		return $this->engine->render( self::TEMPLATE, $context, true );
	}
}
