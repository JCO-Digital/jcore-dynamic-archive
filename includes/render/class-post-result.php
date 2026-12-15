<?php
/**
 * The posts a query returned.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The posts of one query, in the engine's own form, plus the totals.
 */
final class Post_Result {

	/**
	 * Creates a result.
	 *
	 * @param mixed $items     The posts as the engine's templates take them (Timber's PostQuery
	 *                         for Twig_Engine), passed to the templates unchanged.
	 * @param int   $found     How many posts match the query over all pages.
	 * @param int   $max_pages How many pages WP_Query counts (0 when unknown).
	 */
	public function __construct(
		public readonly mixed $items,
		public readonly int $found = 0,
		public readonly int $max_pages = 0,
	) {
	}

	/**
	 * The posts as a plain list.
	 *
	 * @return array
	 */
	public function to_array(): array {
		if ( ! is_iterable( $this->items ) ) {
			return array();
		}
		if ( ! is_array( $this->items ) ) {
			return iterator_to_array( $this->items );
		}

		return $this->items;
	}
}
