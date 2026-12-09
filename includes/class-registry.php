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

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Holds the filter sources and the filter controls, with the plugin's own registered.
 */
final class Registry {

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
	 * Creates the registries with the plugin's taxonomy source and its four controls.
	 */
	public function __construct() {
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
}
