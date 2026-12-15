<?php
/**
 * Plugin bootstrap.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive;

use Jcore\DynamicArchive\Filters\Option_Cache;
use Jcore\DynamicArchive\Query\Stable_Order;
use Jcore\DynamicArchive\Query\Taxonomy_Order;
use Jcore\DynamicArchive\Render\Twig_Engine;
use Jcore\DynamicArchive\Rest\Preview_Controller;
use Jcore\Update\Config\UpdateConfig;
use Jcore\Update\Hooks\PluginUpdateHooks;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Wires the plugin to its hooks.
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
	 * Registers the hooks 1.1 added while the plugin file loaded. Called from the main plugin
	 * file, before `plugins_loaded`.
	 *
	 * They stay that early because callbacks on the same hook and priority run in the order
	 * they were added: registered later, they would run after other plugins' callbacks instead
	 * of before. The term usage and block registration callbacks keep their 1.1 function names
	 * (see includes/compat/), so code that unhooks them by name keeps working.
	 *
	 * @return void
	 */
	public function register_early_hooks(): void {
		Taxonomy_Order::register();
		Stable_Order::register();

		add_action( 'save_post', 'Jcore\\DynamicArchive\\Helpers\\handle_term_post_type_usage_save_post', 10, 3 );
		add_action( 'deleted_post', 'Jcore\\DynamicArchive\\Helpers\\handle_term_post_type_usage_deleted_post', 10, 2 );
		add_action( 'before_delete_post', 'Jcore\\DynamicArchive\\Helpers\\handle_term_post_type_usage_deleted_post', 10, 2 );
		add_action( 'set_object_terms', 'Jcore\\DynamicArchive\\Helpers\\handle_term_post_type_usage_set_object_terms', 10, 6 );

		add_action( 'init', 'Jcore\\DynamicArchive\\Blocks\\init_dynamic_archive_block' );
		add_filter( 'timber/twig/functions', array( Blocks::class, 'twig_functions' ) );

		Blocks::setup_timber();
	}

	/**
	 * Registers every hook. Called once on `plugins_loaded`.
	 *
	 * @return void
	 */
	public function boot(): void {
		$this->register_updater();

		add_action( 'init', array( $this, 'load_textdomain' ) );
		add_action( 'init', array( Registry::instance(), 'fire' ), 20 );
		add_action( 'enqueue_block_editor_assets', array( Blocks::class, 'add_editor_data' ) );
		add_action( 'rest_api_init', array( $this, 'register_rest_routes' ) );

		Option_Cache::register();

		add_filter( 'timber/twig/environment/options', array( Twig_Engine::class, 'environment_options' ), 5 );

		if ( ! class_exists( 'Timber\\Timber' ) && is_admin() ) {
			add_action( 'admin_notices', array( $this, 'timber_missing_notice' ) );
		}
	}

	/**
	 * Registers the REST routes.
	 *
	 * @return void
	 */
	public function register_rest_routes(): void {
		( new Preview_Controller() )->register_routes();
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
