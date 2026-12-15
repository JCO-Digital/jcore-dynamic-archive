<?php
/**
 * The registered filter controls.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The filter controls, by id: the plugin's checkbox, radio, dropdown, multiselect and range (two
 * date inputs, for date filters), and any a theme registers on `jcore_dynamic_archive_register`.
 */
final class Control_Registry {

	/**
	 * The plugin's own controls and their modes. The front end knows these modes itself.
	 */
	public const BUILT_IN = array(
		'checkbox'    => 'toggle',
		'radio'       => 'single',
		'dropdown'    => 'single',
		'multiselect' => 'set',
		'range'       => 'range',
	);

	/**
	 * The controls by id, in registration order.
	 *
	 * @var array<string, Filter_Control>
	 */
	private array $controls = array();

	/**
	 * A registry with the plugin's controls: the four of 1.1 with their 1.1 templates, and the
	 * range control.
	 *
	 * @return self
	 */
	public static function with_built_ins(): self {
		$labels = array(
			'checkbox'    => static fn() => __( 'Checkbox', 'jcore-dynamic-archive' ),
			'radio'       => static fn() => __( 'Radio', 'jcore-dynamic-archive' ),
			'dropdown'    => static fn() => __( 'Dropdown', 'jcore-dynamic-archive' ),
			'multiselect' => static fn() => __( 'Multiselect', 'jcore-dynamic-archive' ),
			'range'       => static fn() => __( 'Range', 'jcore-dynamic-archive' ),
		);

		$registry = new self();
		foreach ( self::BUILT_IN as $id => $mode ) {
			$registry->register( new Filter_Control( $id, $labels[ $id ], $mode, 'dynamic-archive/partials/filters/filter-' . $id . '.twig' ) );
		}

		return $registry;
	}

	/**
	 * Adds a control, or replaces the one with the same id. A plugin control can get another
	 * template this way, but not another mode, since the front end has its mode built in.
	 *
	 * @param Filter_Control $control The control.
	 *
	 * @return bool False when the control was refused.
	 */
	public function register( Filter_Control $control ): bool {
		if ( isset( self::BUILT_IN[ $control->id ] ) && self::BUILT_IN[ $control->id ] !== $control->mode ) {
			_doing_it_wrong(
				__METHOD__,
				esc_html( sprintf( 'The "%1$s" filter control keeps the "%2$s" mode.', $control->id, self::BUILT_IN[ $control->id ] ) ),
				'1.2.0'
			);
			return false;
		}
		$this->controls[ $control->id ] = $control;

		return true;
	}

	/**
	 * Removes a control.
	 *
	 * @param string $id The control id.
	 *
	 * @return void
	 */
	public function unregister( string $id ): void {
		unset( $this->controls[ $id ] );
	}

	/**
	 * The control with the given id.
	 *
	 * @param mixed $id The control id.
	 *
	 * @return Filter_Control|null Null when no control has that id.
	 */
	public function get( mixed $id ): ?Filter_Control {
		return is_string( $id ) ? ( $this->controls[ $id ] ?? null ) : null;
	}

	/**
	 * Every control, by id.
	 *
	 * @return array<string, Filter_Control>
	 */
	public function all(): array {
		return $this->controls;
	}

	/**
	 * The templates of every control, by id, as `filter-content.twig` looks them up.
	 *
	 * @return array<string, string[]>
	 */
	public function templates(): array {
		return array_map( static fn( Filter_Control $control ) => $control->templates(), $this->controls );
	}

	/**
	 * The modes of the given controls that the front end does not know by itself: registered
	 * controls other than the plugin's four.
	 *
	 * @param array $ids Control ids, e.g. the filter types a block uses.
	 *
	 * @return array<string, string> Mode by control id.
	 */
	public function custom_modes( array $ids ): array {
		$modes = array();
		foreach ( $ids as $id ) {
			$control = $this->get( $id );
			if ( null !== $control && ! isset( self::BUILT_IN[ $control->id ] ) ) {
				$modes[ $control->id ] = $control->mode;
			}
		}

		return $modes;
	}
}
