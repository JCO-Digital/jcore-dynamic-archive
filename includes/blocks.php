<?php
/**
 * Block registration, the Timber location of the plugin templates and the Twig functions.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Blocks;

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Exit if accessed directly.
}

/**
 * Setups the Timber location.
 *
 * @return void
 */
function dynamic_archive_setup_timber() {
	$path = JCORE_DYNAMIC_ARCHIVE_PATH . 'templates/';
	if ( ! is_dir( $path ) ) {
		return;
	}
	add_filter(
		'timber/locations',
		static function ( $locations ) use ( $path ) {
			$locations['__main__'][] = $path;
			return $locations;
		},
		1,
		1
	);
}

/**
 * Registers the blocks listed in build/blocks-manifest.php.
 *
 * @see https://developer.wordpress.org/reference/functions/register_block_type/
 */
function init_dynamic_archive_block(): void {
	$build_dir = JCORE_DYNAMIC_ARCHIVE_PATH . 'build';
	$manifest  = $build_dir . '/blocks-manifest.php';
	$success   = array();

	if ( is_readable( $manifest ) ) {
		wp_register_block_metadata_collection( $build_dir, $manifest );
		foreach ( array_keys( require $manifest ) as $block ) {
			$success[] = register_block_type( $build_dir . '/' . $block );
		}
	}
	if ( ( empty( $success ) || in_array( false, $success, true ) ) && wp_get_environment_type() !== 'production' ) {
		wp_admin_notice( 'Dynamic Archive blocks could not be registered.' );
	}
	// Point the editor scripts at the plugin's own translation files. Until 1.2 this checked
	// is_a( $block, WP_Block_Type::class ), which inside this namespace named a class that does
	// not exist, so it never ran.
	foreach ( $success as $block ) {
		if ( ! $block instanceof \WP_Block_Type ) {
			continue;
		}
		foreach ( $block->editor_script_handles as $handle ) {
			wp_set_script_translations( $handle, 'jcore-dynamic-archive', JCORE_DYNAMIC_ARCHIVE_PATH . 'languages/' );
		}
	}
}
add_action( 'init', __NAMESPACE__ . '\init_dynamic_archive_block' );

add_filter(
	'timber/twig/functions',
	static function ( array $functions ): array {
		$functions['build_param_name'] = array(
			'callable' => '\Jcore\DynamicArchive\Helpers\build_param_name',
		);
		$functions['get_parameter']    = array(
			'callable' => '\Jcore\DynamicArchive\Helpers\get_parameter',
		);

		return $functions;
	}
);
