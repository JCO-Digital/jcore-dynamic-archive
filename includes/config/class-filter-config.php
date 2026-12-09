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
 * source (the taxonomy name), how it is shown, and where its values are in the URL.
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
	 * @param string $param         The URL parameter that holds the values, by short name:
	 *                              `taxonomy` gives `dynamic-archive-{id}-taxonomy[{filter id}][]`.
	 * @param mixed  $id            The filter id within its parameter; null for the key.
	 */
	public function __construct(
		public readonly string $source,
		public readonly mixed $key,
		public readonly mixed $control = 'checkbox',
		public readonly mixed $child_control = 'checkbox',
		public readonly mixed $hierarchical = false,
		public readonly string $param = 'taxonomy',
		public readonly mixed $id = null,
	) {
	}

	/**
	 * The filter id: its key in the URL parameter, in the template data and in the
	 * Interactivity context. A taxonomy filter's id is the taxonomy name.
	 *
	 * @return mixed
	 */
	public function id(): mixed {
		return $this->id ?? $this->key;
	}
}
