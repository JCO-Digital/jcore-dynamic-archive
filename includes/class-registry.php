<?php
/**
 * The plugin's registries.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive;

use Jcore\DynamicArchive\Filters\Control_Registry;
use Jcore\DynamicArchive\Filters\Filter_Registry;
use Jcore\DynamicArchive\Filters\Taxonomy_Source;
use Jcore\DynamicArchive\Sort\Sort_Registry;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Holds the filter sources, the filter controls and the sort options, with the plugin's own
 * registered, and hands them to `jcore_dynamic_archive_register` once on `init` so a theme or
 * plugin can add its own (see the README).
 */
final class Registry {

	/**
	 * The action that receives the registries.
	 */
	public const ACTION = 'jcore_dynamic_archive_register';

	/**
	 * The single instance.
	 *
	 * @var Registry|null
	 */
	private static ?Registry $instance = null;

	/**
	 * The filter sources.
	 *
	 * @var Filter_Registry
	 */
	private readonly Filter_Registry $filter_sources;

	/**
	 * The filter controls.
	 *
	 * @var Control_Registry
	 */
	private readonly Control_Registry $controls;

	/**
	 * The sort options.
	 *
	 * @var Sort_Registry
	 */
	private readonly Sort_Registry $sort;

	/**
	 * Whether the action has run.
	 *
	 * @var bool
	 */
	private bool $fired = false;

	/**
	 * Returns the plugin's registries.
	 *
	 * @return Registry
	 */
	public static function instance(): Registry {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}

		return self::$instance;
	}

	/**
	 * Creates the registries with the plugin's taxonomy source, its four controls and its date
	 * and title sort options.
	 */
	public function __construct() {
		$this->sort           = Sort_Registry::with_built_ins();
		$this->controls       = Control_Registry::with_built_ins();
		$this->filter_sources = new Filter_Registry();
		$this->filter_sources->register( new Taxonomy_Source( $this->controls ) );
	}

	/**
	 * The filter sources: what a filter filters by.
	 *
	 * @return Filter_Registry
	 */
	public function filter_sources(): Filter_Registry {
		return $this->filter_sources;
	}

	/**
	 * The filter controls: how a filter is shown.
	 *
	 * @return Control_Registry
	 */
	public function controls(): Control_Registry {
		return $this->controls;
	}

	/**
	 * The sort options the sort select offers.
	 *
	 * @return Sort_Registry
	 */
	public function sort(): Sort_Registry {
		return $this->sort;
	}

	/**
	 * Fires `jcore_dynamic_archive_register` with the registries, once. Hooked on `init` at
	 * priority 20, after the post types and taxonomies registered at the default priority.
	 *
	 * @return void
	 */
	public function fire(): void {
		if ( $this->fired ) {
			return;
		}
		$this->fired = true;

		/**
		 * Registers filter sources, filter controls and sort options.
		 *
		 * @param Registry $registry The plugin's registries.
		 */
		do_action( 'jcore_dynamic_archive_register', $this );
	}
}
