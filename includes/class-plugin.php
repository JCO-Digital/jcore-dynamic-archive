<?php
/**
 * Plugin bootstrap.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive;

use Jcore\Update\Config\UpdateConfig;
use Jcore\Update\Hooks\PluginUpdateHooks;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Wires the plugin to its hooks.
 *
 * The blocks, the query helpers and the Timber location still live in the
 * namespaced function files under includes/, which the main plugin file loads.
 */
final class Plugin {

	/**
	 * The single instance.
	 *
	 * @var Plugin|null
	 */
	private static ?Plugin $instance = null;

	/**
	 * Returns the single instance.
	 *
	 * @return Plugin
	 */
	public static function instance(): Plugin {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}

		return self::$instance;
	}

	/**
	 * Registers every hook. Called once on `plugins_loaded`.
	 *
	 * @return void
	 */
	public function boot(): void {
		$this->register_updater();

		add_action( 'init', array( $this, 'load_textdomain' ) );

		if ( ! class_exists( 'Timber\\Timber' ) && is_admin() ) {
			add_action( 'admin_notices', array( $this, 'timber_missing_notice' ) );
		}
	}

	/**
	 * Hooks the plugin into the J&Co Digital update service.
	 *
	 * The library is vendored into the release; a source checkout without a
	 * `composer install` simply runs without update checks.
	 *
	 * @return void
	 */
	private function register_updater(): void {
		if ( ! class_exists( UpdateConfig::class ) ) {
			return;
		}

		$config = new UpdateConfig(
			pluginFile: JCORE_DYNAMIC_ARCHIVE_FILE,
			slug: 'jcore-dynamic-archive',
			version: JCORE_DYNAMIC_ARCHIVE_VERSION,
			apiBaseUrl: 'https://update.jcore.fi/v1',
		);

		( new PluginUpdateHooks( $config ) )->register();
	}

	/**
	 * Loads the PHP translations shipped in languages/.
	 *
	 * Just-in-time loading only looks in wp-content/languages, which these
	 * plugins never ship to, so the bundled files have to be loaded explicitly.
	 *
	 * @return void
	 */
	public function load_textdomain(): void {
		// phpcs:ignore PluginCheck.CodeAnalysis.DiscouragedFunctions.load_plugin_textdomainFound -- Not hosted on WordPress.org; translations ship in this plugin's languages/ folder.
		load_plugin_textdomain( 'jcore-dynamic-archive', false, dirname( plugin_basename( JCORE_DYNAMIC_ARCHIVE_FILE ) ) . '/languages' );
	}

	/**
	 * Tells administrators that the blocks need Timber.
	 *
	 * @return void
	 */
	public function timber_missing_notice(): void {
		if ( ! function_exists( 'wp_admin_notice' ) ) {
			return;
		}

		wp_admin_notice(
			esc_html__( 'Timber is required for JCORE Dynamic Archive to work.', 'jcore-dynamic-archive' ),
			array( 'type' => 'error' )
		);
	}
}
