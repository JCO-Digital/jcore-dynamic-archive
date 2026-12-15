<?php
/**
 * What a filter source needs to build its options.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Config\Filter_Config;
use Jcore\DynamicArchive\Query\Archive_Query;
use Jcore\DynamicArchive\Request\Request_State;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The block, the visitor's request and the block's query, as Facets hands them to each filter
 * source's options(). The values the plugin's filters receive (`$all_filters`, the post type, the
 * query aware flag) are worked out once by Facets, in the order 1.1 ran those filters.
 */
final class Option_Context {

	/**
	 * Creates the context of one block.
	 *
	 * @param Archive_Query $query       The block's query.
	 * @param Block_Config  $config      The block attributes after Archive_Query::base().
	 * @param Request_State $request     The visitor's request.
	 * @param array         $all_filters The taxonomy filter values of the request, as the plugin's
	 *                                   filters receive them.
	 * @param string        $post_type   The post type whose terms the filters offer.
	 * @param bool          $query_aware Whether options only list values that still match posts
	 *                                   (`jcore_dynamic_archive_taxonomies_filter_query_aware`).
	 */
	public function __construct(
		private readonly Archive_Query $query,
		public readonly Block_Config $config,
		public readonly Request_State $request,
		public readonly array $all_filters,
		public readonly string $post_type,
		public readonly bool $query_aware,
	) {
	}

	/**
	 * The block attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function attributes(): array {
		return $this->config->attributes();
	}

	/**
	 * The raw request value of one filter, before the source's sanitize().
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return mixed An empty array when the request has none.
	 */
	public function raw_value( Filter_Config $filter ): mixed {
		$values = 'taxonomy' === $filter->param ? $this->all_filters : $this->request->values( $filter->param );

		return Arrays::get( $values, array( $filter->id() ), array() );
	}

	/**
	 * The block's query with every request value applied except this filter's own, which is
	 * what faceted options are counted against.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return array{0: Block_Config, 1: array} The attributes after base(), and the args.
	 */
	public function query_without( Filter_Config $filter ): array {
		return $this->query->build( $filter->id() );
	}
}
