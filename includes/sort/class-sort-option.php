<?php
/**
 * One sort option.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Sort;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A sort option: the value the sort parameter carries (`date-DESC`), the label the sort select
 * shows, and a function that sets the order on the query args.
 */
final class Sort_Option {

	/**
	 * Creates a sort option.
	 *
	 * @param string          $id    The value in the URL and in the block's `sortOptions` attribute.
	 * @param string|\Closure $label The label, or a function that returns it (so it is translated
	 *                               when it is shown).
	 * @param \Closure        $apply Takes the WP_Query args and returns them with the order set.
	 *
	 * @throws \InvalidArgumentException For an empty id.
	 */
	public function __construct(
		public readonly string $id,
		private readonly string|\Closure $label,
		private readonly \Closure $apply,
	) {
		if ( '' === $id ) {
			throw new \InvalidArgumentException( 'A sort option needs an id.' );
		}
	}

	/**
	 * The label the sort select shows.
	 *
	 * @return string
	 */
	public function label(): string {
		return $this->label instanceof \Closure ? (string) ( $this->label )() : $this->label;
	}

	/**
	 * Sets the order on the query args.
	 *
	 * @param array $args The WP_Query args.
	 *
	 * @return array
	 */
	public function apply( array $args ): array {
		return ( $this->apply )( $args );
	}
}
