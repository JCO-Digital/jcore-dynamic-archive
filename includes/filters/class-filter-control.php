<?php
/**
 * How a filter is shown.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A filter control: a Twig partial plus the mode the front end applies its values with.
 *
 * - `toggle`: each value switches on and off (checkbox);
 * - `single`: one value at a time, with the parent/child rule of hierarchical taxonomies (radio, dropdown);
 * - `set`: the control gives the whole selection (multiselect);
 * - `range`: `{ from, to }`.
 *
 * The partial is rendered once per term with `term` and `taxonomy`, as the checkbox and radio
 * partials are; it marks its input with `data-filter-type="{id}"` and calls `actions.filterChange`.
 */
final class Filter_Control {

	/**
	 * The modes the front end knows.
	 */
	public const MODES = array( 'toggle', 'single', 'set', 'range' );

	/**
	 * Creates a control.
	 *
	 * @param string          $id       The control id, stored in the block's `filterTypes` attribute.
	 * @param string|\Closure $label    The name the editor shows, or a function that returns it
	 *                                  (so it is translated when it is shown).
	 * @param string          $mode     One of self::MODES.
	 * @param string          $template The Twig partial, e.g. `dynamic-archive/partials/filters/filter-pills.twig`.
	 *
	 * @throws \InvalidArgumentException For an unknown mode or an empty id.
	 */
	public function __construct(
		public readonly string $id,
		private readonly string|\Closure $label,
		public readonly string $mode,
		public readonly string $template,
	) {
		if ( '' === $id ) {
			throw new \InvalidArgumentException( 'A filter control needs an id.' );
		}
		if ( ! in_array( $mode, self::MODES, true ) ) {
			throw new \InvalidArgumentException( esc_html( sprintf( 'Unknown filter control mode "%s".', $mode ) ) );
		}
	}

	/**
	 * The name the editor shows.
	 *
	 * @return string
	 */
	public function label(): string {
		return $this->label instanceof \Closure ? (string) ( $this->label )() : $this->label;
	}

	/**
	 * The templates to try, in order: the partial, then the same path without its
	 * `dynamic-archive/` prefix, which is where 1.1 also looked.
	 *
	 * @return string[]
	 */
	public function templates(): array {
		$templates = array( $this->template );
		if ( str_starts_with( $this->template, 'dynamic-archive/' ) ) {
			$templates[] = substr( $this->template, strlen( 'dynamic-archive/' ) );
		}

		return $templates;
	}
}
