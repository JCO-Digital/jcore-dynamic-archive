<?php
/**
 * What a filter filters by.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Config\Filter_Config;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A filter source: what a filter filters by (taxonomy terms today). The query and the filter
 * options reach every source through this interface, so a new source is one class registered
 * on `jcore_dynamic_archive_register`.
 */
interface Filter_Source {

	/**
	 * The source id, which Filter_Config::$source names: `taxonomy`.
	 *
	 * @return string
	 */
	public function id(): string;

	/**
	 * The name the editor shows.
	 *
	 * @return string
	 */
	public function label(): string;

	/**
	 * The ids of the controls that can show this source's filters.
	 *
	 * @return string[]
	 */
	public function controls(): array;

	/**
	 * The active values of one filter, from the raw request value. An empty array means the
	 * filter is not active and apply() is not called.
	 *
	 * @param mixed         $raw    The value read from the request (already text-sanitized).
	 * @param Filter_Config $filter The filter.
	 *
	 * @return array
	 */
	public function sanitize( mixed $raw, Filter_Config $filter ): array;

	/**
	 * Narrows the query args to the active values of one filter.
	 *
	 * @param array         $args   The WP_Query args.
	 * @param array         $values The active values, from sanitize().
	 * @param Filter_Config $filter The filter.
	 * @param Block_Config  $block  The block attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function apply( array $args, array $values, Filter_Config $filter, Block_Config $block ): array;

	/**
	 * The template data of one filter: what it offers and which options are active. The context
	 * gives the query without this filter's own values, for faceted ("query aware") options.
	 *
	 * @param Filter_Config  $filter  The filter.
	 * @param Option_Context $context The request, the block and its query.
	 *
	 * @return array The filter data, or an empty array to leave the filter out.
	 */
	public function options( Filter_Config $filter, Option_Context $context ): array;
}
