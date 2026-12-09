<?php
/**
 * Plugin Name:       JCORE Dynamic Archive
 * Plugin URI:        https://github.com/JCO-Digital/jcore-dynamic-archive
 * Description:       JCORE Dynamic Archive module.
 * Version:           1.1.1
 * Requires at least: 7.0
 * Requires PHP:      8.2
 * Author:            J&Co Digital Oy
 * Author URI:        https://jco.fi
 * License:           GPL-2.0-only
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       jcore-dynamic-archive
 * Domain Path:       /languages
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// foonver rewrites this along with the header on every release.
define( 'JCORE_DYNAMIC_ARCHIVE_VERSION', '1.1.1' );
define( 'JCORE_DYNAMIC_ARCHIVE_FILE', __FILE__ );
define( 'JCORE_DYNAMIC_ARCHIVE_PATH', plugin_dir_path( __FILE__ ) );
define( 'JCORE_DYNAMIC_ARCHIVE_URL', plugin_dir_url( __FILE__ ) );

// Older names of the same values, kept for themes and plugins that use them.
defined( 'JCORE_DYNAMIC_ARCHIVE_PLUGIN_FILE' ) || define( 'JCORE_DYNAMIC_ARCHIVE_PLUGIN_FILE', __FILE__ );
define( 'DYNAMIC_ARCHIVE_URL', JCORE_DYNAMIC_ARCHIVE_URL ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- Public name since 1.0, kept for compatibility.
define( 'DYNAMIC_ARCHIVE_PATH', JCORE_DYNAMIC_ARCHIVE_PATH ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- Public name since 1.0, kept for compatibility.

// The blocks use editor and Interactivity APIs from WordPress 7.0. On an older
// site, say so in the admin instead of loading half-working blocks.
if ( ! is_wp_version_compatible( '7.0' ) ) {
	add_action(
		'admin_notices',
		static function (): void {
			printf(
				'<div class="notice notice-error"><p>%s</p></div>',
				esc_html__( 'JCORE Dynamic Archive needs WordPress 7.0 or newer. Update WordPress to use its blocks.', 'jcore-dynamic-archive' )
			);
		}
	);

	return;
}

// The update library is vendored into the release, but a source checkout has
// no vendor directory until `composer install` has run.
if ( is_readable( JCORE_DYNAMIC_ARCHIVE_PATH . 'vendor/autoload.php' ) ) {
	require_once JCORE_DYNAMIC_ARCHIVE_PATH . 'vendor/autoload.php';
}

/**
 * Autoloads classes from the Jcore\DynamicArchive namespace.
 *
 * Maps `Jcore\DynamicArchive\Foo\Bar_Baz` to `includes/foo/class-bar-baz.php`,
 * the file naming the WordPress coding standards ask for.
 *
 * @param string $class_name Fully qualified class name.
 *
 * @return void
 */
spl_autoload_register(
	static function ( string $class_name ): void {
		$prefix = __NAMESPACE__ . '\\';
		if ( ! str_starts_with( $class_name, $prefix ) ) {
			return;
		}

		$parts = explode( '\\', substr( $class_name, strlen( $prefix ) ) );
		$parts = array_map(
			static function ( string $part ): string {
				return strtolower( str_replace( '_', '-', $part ) );
			},
			$parts
		);

		$parts[ array_key_last( $parts ) ] = 'class-' . end( $parts );

		$file = JCORE_DYNAMIC_ARCHIVE_PATH . 'includes/' . implode( '/', $parts ) . '.php';

		if ( is_readable( $file ) ) {
			require $file;
		}
	}
);

// The namespaced functions the blocks, the templates and themes call.
require_once JCORE_DYNAMIC_ARCHIVE_PATH . 'includes/helpers.php';
require_once JCORE_DYNAMIC_ARCHIVE_PATH . 'includes/term-post-type-usage.php';
require_once JCORE_DYNAMIC_ARCHIVE_PATH . 'includes/blocks.php';

add_action(
	'plugins_loaded',
	static function (): void {
		Plugin::instance()->boot();
	}
);

// Registered at file scope, not in Plugin::boot(): other JCORE components read
// this list while plugins are still loading.
add_filter(
	'jcore_plugins_loaded',
	static function ( array $plugins ): array {
		$plugins['jcore-dynamic-archive'] = __DIR__;

		return $plugins;
	}
);

// Registers the Timber location of the plugin templates.
Blocks\dynamic_archive_setup_timber();
