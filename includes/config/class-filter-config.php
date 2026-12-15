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
 * One configured filter: which source it reads, which key of that source (the taxonomy name, the
 * meta key), how it is shown, and where its values are in the URL.
 *
 * A taxonomy filter comes from the block's taxonomy attributes; every other filter is one entry
 * of the block's `filters` attribute (see Block_Config::filters()).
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
	 * @param array  $settings      The filter's entry in the `filters` attribute (`label`,
	 *                              `granularity`, …); empty for a taxonomy filter.
	 */
	public function __construct(
		public readonly string $source,
		public readonly mixed $key,
		public readonly mixed $control = 'checkbox',
		public readonly mixed $child_control = 'checkbox',
		public readonly mixed $hierarchical = false,
		public readonly string $param = 'taxonomy',
		public readonly mixed $id = null,
		public readonly array $settings = array(),
	) {
	}

	/**
	 * One setting of the filter's `filters` entry.
	 *
	 * @param string $name          The setting, e.g. `label`.
	 * @param mixed  $default_value Returned when the entry does not have it.
	 *
	 * @return mixed
	 */
	public function setting( string $name, mixed $default_value = null ): mixed {
		return $this->settings[ $name ] ?? $default_value;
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
