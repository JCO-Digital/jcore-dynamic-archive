<?php
/**
 * The server-side rendering of the latest posts block.
 *
 * @see https://github.com/WordPress/gutenberg/blob/trunk/docs/reference-guides/block-api/block-metadata.md#render
 * @see \Jcore\DynamicArchive\Render\Latest_Posts_View
 *
 * @package JCORE\DynamicArchive
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

echo \Jcore\DynamicArchive\Render\Latest_Posts_View::render_block( $attributes, $block ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered by the Twig templates, which escape their output.
