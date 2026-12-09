<?php
/**
 * One filter of an archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Config;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * One configured filter: which source it reads (only `taxonomy` today), which key of that
 * source (the taxonomy name), and how it is shown.
 *
 * The values are kept exactly as they were configured, because the templates and the
 * `jcore_dynamic_archive_taxonomies_filter` data receive them unchanged.
 */
final class Filter_Config {

	/**
	 * Creates a filter.
	 *
	 * @param string $source        The filter source, e.g. `taxonomy`.
	 * @param mixed  $key           What the source filters by: the taxonomy name.
	 * @param mixed  $control       How the filter is shown: `checkbox`, `radio`, `dropdown` or `multiselect`.
	 * @param mixed  $child_control How child terms are shown in a hierarchical filter.
	 * @param mixed  $hierarchical  Whether child terms only show under their selected parent.
	 */
	public function __construct(
		public readonly string $source,
		public readonly mixed $key,
		public readonly mixed $control = 'checkbox',
		public readonly mixed $child_control = 'checkbox',
		public readonly mixed $hierarchical = false,
	) {
	}
}
