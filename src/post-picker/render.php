<?php
/**
 * The server-side rendering of the post picker block.
 *
 * @see https://github.com/WordPress/gutenberg/blob/trunk/docs/reference-guides/block-api/block-metadata.md#render
 * @see \Jcore\DynamicArchive\Render\Post_Picker_View
 *
 * @package JCORE\DynamicArchive
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

echo \Jcore\DynamicArchive\Render\Post_Picker_View::render_block( $attributes, $block ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered by the Twig templates, which escape their output.
