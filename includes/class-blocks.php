<?php
/**
 * Block registration and the template setup.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers the blocks from build/blocks-manifest.php, the Timber location of the plugin's
 * templates, and the Twig functions the templates call.
 */
final class Blocks {

	/**
	 * Registers the plugin's templates/ directory as a Timber location, after the theme's own
	 * locations, so a theme can override any template.
	 *
	 * @return void
	 */
	public static function setup_timber(): void {
		if ( ! is_dir( self::template_path() ) ) {
			return;
		}
		add_filter( 'timber/locations', array( self::class, 'add_template_location' ), 1, 1 );
	}

	/**
	 * Appends the plugin's templates/ directory to Timber's main locations.
	 *
	 * @param array $locations Timber's locations per namespace.
	 *
	 * @return array
	 */
	public static function add_template_location( $locations ) {
		$locations['__main__'][] = self::template_path();
		return $locations;
	}

	/**
	 * Registers the blocks listed in build/blocks-manifest.php, and points their editor scripts
	 * at the plugin's own translation files.
	 *
	 * @see https://developer.wordpress.org/reference/functions/register_block_type/
	 *
	 * @return void
	 */
	public static function register(): void {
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
			// Printed with the other admin notices; during init it would land before the page markup.
			add_action( 'admin_notices', array( self::class, 'registration_failed_notice' ) );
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

	/**
	 * Prints the registered filter sources, controls and sort options before the Dynamic
	 * Archive editor script, as `window.jcoreDynamicArchiveRegistry`, and the attribute names
	 * each block type registers before every block's editor script, as
	 * `window.jcoreDynamicArchivePreview` (the preview route accepts no others).
	 *
	 * @return void
	 */
	public static function add_editor_data(): void {
		$registry   = \WP_Block_Type_Registry::get_instance();
		$attributes = array();
		$handles    = array();
		foreach ( array_keys( Rest\Preview_Controller::BLOCKS ) as $name ) {
			$block = $registry->get_registered( $name );
			if ( ! $block instanceof \WP_Block_Type ) {
				continue;
			}
			$attributes[ $name ] = array_keys( $block->get_attributes() );
			$handles             = array_merge( $handles, $block->editor_script_handles );
		}
		$preview = 'window.jcoreDynamicArchivePreview = ' . wp_json_encode( array( 'attributes' => $attributes ) ) . ';';
		foreach ( array_unique( $handles ) as $handle ) {
			wp_add_inline_script( $handle, $preview, 'before' );
		}

		$block = $registry->get_registered( 'jcore/dynamic-archive' );
		if ( ! $block instanceof \WP_Block_Type ) {
			return;
		}
		$script = 'window.jcoreDynamicArchiveRegistry = ' . wp_json_encode( Registry::instance()->editor_data() ) . ';';
		foreach ( $block->editor_script_handles as $handle ) {
			wp_add_inline_script( $handle, $script, 'before' );
		}
	}

	/**
	 * Tells administrators of a non-production site that block registration failed.
	 *
	 * @return void
	 */
	public static function registration_failed_notice(): void {
		wp_admin_notice( esc_html__( 'Dynamic Archive blocks could not be registered.', 'jcore-dynamic-archive' ) );
	}

	/**
	 * Adds the Twig functions the templates use: `build_param_name()` and `get_parameter()`.
	 *
	 * @param array $functions Timber's Twig functions.
	 *
	 * @return array
	 */
	public static function twig_functions( array $functions ): array {
		$functions['build_param_name'] = array(
			'callable' => '\Jcore\DynamicArchive\Helpers\build_param_name',
		);
		$functions['get_parameter']    = array(
			'callable' => '\Jcore\DynamicArchive\Helpers\get_parameter',
		);

		return $functions;
	}

	/**
	 * The plugin's templates/ directory.
	 *
	 * @return string
	 */
	private static function template_path(): string {
		return JCORE_DYNAMIC_ARCHIVE_PATH . 'templates/';
	}
}
