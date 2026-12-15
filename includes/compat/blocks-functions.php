<?php
/**
 * The block setup functions of 1.1, kept for themes and plugins that call or unhook them.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Blocks;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Setups the Timber location.
 *
 * @return void
 */
function dynamic_archive_setup_timber() {
	\Jcore\DynamicArchive\Blocks::setup_timber();
}

/**
 * Registers the blocks listed in build/blocks-manifest.php.
 *
 * Still the `init` callback, so remove_action( 'init', … ) with this name keeps working.
 *
 * @see https://developer.wordpress.org/reference/functions/register_block_type/
 */
function init_dynamic_archive_block(): void {
	\Jcore\DynamicArchive\Blocks::register();
}
