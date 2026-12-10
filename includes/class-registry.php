<?php
/**
 * The plugin's registries.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive;

use Jcore\DynamicArchive\Filters\Author_Source;
use Jcore\DynamicArchive\Filters\Date_Source;
use Jcore\DynamicArchive\Filters\Meta_Source;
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
	 * Creates the registries with the plugin's filter sources (taxonomy, author, date and meta), its five
	 * controls and its date and title sort options.
	 */
	public function __construct() {
		$this->sort           = Sort_Registry::with_built_ins();
		$this->controls       = Control_Registry::with_built_ins();
		$this->filter_sources = new Filter_Registry();
		$this->filter_sources->register( new Taxonomy_Source( $this->controls ) );
		$this->filter_sources->register( new Author_Source( $this->controls ) );
		$this->filter_sources->register( new Date_Source( $this->controls ) );
		$this->filter_sources->register( new Meta_Source( $this->controls ) );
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
	 * What the block editor offers: the filter sources with their controls, the controls and
	 * the sort options (without the taxonomy options, which the editor builds per post type).
	 *
	 * @return array{filterSources: array, controls: array, sortOptions: array}
	 */
	public function editor_data(): array {
		$sources = array();
		foreach ( $this->filter_sources->all() as $source ) {
			$sources[] = array(
				'id'       => $source->id(),
				'label'    => $source->label(),
				'controls' => array_values( $source->controls() ),
			);
		}
		$controls = array();
		foreach ( $this->controls->all() as $control ) {
			$controls[] = array(
				'id'    => $control->id,
				'label' => $control->label(),
				'mode'  => $control->mode,
			);
		}
		$sort_options = array();
		foreach ( $this->sort->all() as $option ) {
			$sort_options[] = array(
				'id'    => $option->id,
				'label' => $option->label(),
			);
		}

		return array(
			'filterSources' => $sources,
			'controls'      => $controls,
			'sortOptions'   => $sort_options,
		);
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
