<?php
/**
 * Shared parts of the author, date and meta filter sources.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

use Jcore\DynamicArchive\Config\Filter_Config;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A filter source configured in the block's `filters` attribute, whose options are a list of
 * values with labels: user ids, years, months, meta values.
 *
 * The URL holds the values under `dynamic-archive-{id}-filter[{filter id}][]`, never the field
 * they come from (docs/design.md, D10). A value that is not a list item of the right form is
 * left out, and so is everything past the first MAX_VALUES values.
 *
 * The template data has the shape of a taxonomy filter (`taxonomies_filter`), with one option
 * per "term", so the plugin's checkbox, radio, dropdown and multiselect templates show it as
 * they show terms. The entry names its URL parameter (`param`), which is how the front end
 * writes the values to `…-filter` instead of `…-taxonomy`.
 */
abstract class Value_Source implements Filter_Source {

	/**
	 * The most values one filter takes from the request.
	 */
	public const MAX_VALUES = 50;

	/**
	 * The longest value taken from the request, in characters.
	 */
	public const MAX_VALUE_LENGTH = 200;

	/**
	 * Creates the source.
	 *
	 * @param Control_Registry $controls The registered controls.
	 */
	public function __construct( protected readonly Control_Registry $controls ) {
	}

	/**
	 * Every registered control that picks values from a list: all but the range controls.
	 *
	 * @return string[]
	 */
	public function controls(): array {
		$ids = array();
		foreach ( $this->controls->all() as $control ) {
			if ( 'range' !== $control->mode ) {
				$ids[] = $control->id;
			}
		}

		return $ids;
	}

	/**
	 * Whether a value from the request is one this filter can have, e.g. a user id.
	 *
	 * @param string        $value  The value, already text-sanitized.
	 * @param Filter_Config $filter The filter.
	 *
	 * @return bool
	 */
	abstract protected function is_valid_value( string $value, Filter_Config $filter ): bool;

	/**
	 * The values this filter offers, with their labels, for the template data.
	 *
	 * @param Filter_Config  $filter  The filter.
	 * @param Option_Context $context The request, the block and its query.
	 * @param int[]|null     $post_ids In faceted mode the posts that match the block's query
	 *                                 without this filter; null for every published post of the
	 *                                 post type.
	 *
	 * @return array<string, string> Label (plain text) by value, in display order.
	 */
	abstract protected function values( Filter_Config $filter, Option_Context $context, ?array $post_ids ): array;

	/**
	 * The requested values: a list of distinct strings this filter can have, at most MAX_VALUES.
	 * A scalar where a list is expected, a nested array, or a named key (`[x]=1`) is left out.
	 *
	 * @param mixed         $raw    The request value.
	 * @param Filter_Config $filter The filter.
	 *
	 * @return string[]
	 */
	public function sanitize( mixed $raw, Filter_Config $filter ): array {
		if ( ! is_array( $raw ) ) {
			return array();
		}
		$values = array();
		foreach ( $raw as $key => $value ) {
			if ( ! is_int( $key ) || ! ( is_string( $value ) || is_int( $value ) ) ) {
				continue;
			}
			$value = (string) $value;
			if ( '' === $value || mb_strlen( $value ) > self::MAX_VALUE_LENGTH || ! $this->is_valid_value( $value, $filter ) ) {
				continue;
			}
			$values[ $value ] = $value;
			if ( count( $values ) >= self::MAX_VALUES ) {
				break;
			}
		}

		return array_values( $values );
	}

	/**
	 * The template data of one filter: its options and which of them are active.
	 *
	 * In the default mode a filter lists every value of the post type. In faceted mode
	 * (`jcore_dynamic_archive_taxonomies_filter_query_aware`) it lists the values of the posts
	 * that match the block's query without this filter's own values, plus the active ones, and is
	 * left out when that leaves nothing, as taxonomy filters are.
	 *
	 * @param Filter_Config  $filter  The filter.
	 * @param Option_Context $context The request, the block and its query.
	 *
	 * @return array
	 */
	public function options( Filter_Config $filter, Option_Context $context ): array {
		$all    = $this->values( $filter, $context, null );
		$active = array_values( array_filter( $this->sanitize( $context->raw_value( $filter ), $filter ), static fn( $value ) => isset( $all[ $value ] ) ) );
		$values = $all;
		if ( $context->query_aware ) {
			$values = $this->values( $filter, $context, $this->facet_post_ids( $filter, $context ) );
			foreach ( $active as $value ) {
				$values[ $value ] = $all[ $value ];
			}
			// Keep the order of the full list.
			$values = array_intersect_key( $all, $values );
		}

		return $this->entry( $filter, $context, $this->filtered_options( $values, $filter, $context ), $active );
	}

	/**
	 * Runs the `jcore_dynamic_archive_filter_options` filter over the options of one filter.
	 *
	 * @param array<string, string> $options Label by value.
	 * @param Filter_Config         $filter  The filter.
	 * @param Option_Context        $context The request, the block and its query.
	 *
	 * @return array<string, string>
	 */
	protected function filtered_options( array $options, Filter_Config $filter, Option_Context $context ): array {
		/**
		 * Filters the options of an author, date or meta filter: their labels and their order.
		 *
		 * @param array<string, string> $options   Label (plain text, escaped when printed) by value.
		 * @param string                $source    The filter source: `author`, `date` or `meta`.
		 * @param string                $filter_id The filter id.
		 * @param string                $post_type The post type the block lists.
		 * @param array                 $settings  The filter's entry in the `filters` attribute.
		 */
		$filtered = apply_filters( 'jcore_dynamic_archive_filter_options', $options, $this->id(), (string) $filter->id(), $context->post_type, $filter->settings );
		if ( ! is_array( $filtered ) ) {
			return $options;
		}
		$result = array();
		foreach ( $filtered as $value => $label ) {
			if ( is_scalar( $label ) ) {
				$result[ (string) $value ] = (string) $label;
			}
		}

		return $result;
	}

	/**
	 * The filter's entry in the template data.
	 *
	 * @param Filter_Config         $filter  The filter.
	 * @param Option_Context        $context The request, the block and its query.
	 * @param array<string, string> $options Label by value.
	 * @param string[]              $active  The active values.
	 *
	 * @return array The entry, or an empty array in faceted mode when no option is left.
	 */
	protected function entry( Filter_Config $filter, Option_Context $context, array $options, array $active ): array {
		if ( $context->query_aware && empty( $options ) ) {
			return array();
		}
		$control = $this->control( $filter );
		$terms   = array();
		foreach ( $options as $value => $label ) {
			$value = (string) $value;
			$term  = array(
				'id'           => esc_attr( $value ),
				'type'         => (string) $filter->id(),
				'slug'         => esc_attr( $value ),
				'name'         => esc_html( $label ),
				'isChild'      => false,
				'parent'       => 0,
				'parentActive' => false,
				'filterType'   => $control,
				'active'       => in_array( $value, $active, true ),
			);
			if ( ! $context->query_aware ) {
				$term['disabled'] = false;
			}
			$term['value'] = $value;
			$terms[]       = $term;
		}

		return $this->entry_data( $filter, $control, $terms );
	}

	/**
	 * The entry around its options: the keys of a taxonomy entry, plus the URL parameter and the
	 * source.
	 *
	 * @param Filter_Config $filter  The filter.
	 * @param string        $control The control id.
	 * @param array         $terms   The options.
	 *
	 * @return array
	 */
	protected function entry_data( Filter_Config $filter, string $control, array $terms ): array {
		return array(
			'name'            => (string) $filter->id(),
			'label'           => esc_html( $this->filter_label( $filter ) ),
			'filterType'      => $control,
			'filterTypeChild' => $control,
			'hierarchical'    => false,
			'forcedTerms'     => array(),
			'terms'           => $terms,
			'param'           => $filter->param,
			'source'          => $this->id(),
		);
	}

	/**
	 * The heading of a filter: its `label` setting, or the source's default.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return string Plain text.
	 */
	protected function filter_label( Filter_Config $filter ): string {
		$label = $filter->setting( 'label' );

		return is_string( $label ) && '' !== $label ? $label : $this->default_label( $filter );
	}

	/**
	 * The heading of a filter without a label of its own.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return string
	 */
	protected function default_label( Filter_Config $filter ): string {
		unset( $filter );

		return $this->label();
	}

	/**
	 * The control that shows the filter: the configured one when this source can use it,
	 * otherwise the first the source can use.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return string
	 */
	protected function control( Filter_Config $filter ): string {
		$supported = $this->controls();
		if ( is_string( $filter->control ) && in_array( $filter->control, $supported, true ) ) {
			return $filter->control;
		}

		return $supported[0] ?? 'checkbox';
	}

	/**
	 * The posts that match the block's query without this filter's own values, for faceted
	 * options.
	 *
	 * @param Filter_Config  $filter  The filter.
	 * @param Option_Context $context The request, the block and its query.
	 *
	 * @return int[]
	 */
	protected function facet_post_ids( Filter_Config $filter, Option_Context $context ): array {
		[ $config, $args ] = $context->query_without( $filter );
		$args              = Facets::normalize_query_args( $args );
		/**
		 * Filters the WP_Query args that find the posts whose values an author, date or meta
		 * filter offers in faceted mode (see `jcore_dynamic_archive_facet_term_query_args` for
		 * taxonomy filters).
		 *
		 * @param array  $args       Query args (post ids only, no paging).
		 * @param string $filter_id  The filter id.
		 * @param string $source     The filter source: `author`, `date` or `meta`.
		 * @param array  $attributes The block attributes after the inherit merge.
		 */
		$args = apply_filters( 'jcore_dynamic_archive_facet_filter_query_args', $args, (string) $filter->id(), $this->id(), $config->attributes() );

		return array_map( 'intval', ( new \WP_Query( $args ) )->posts );
	}

	/**
	 * A comma-separated list of post ids for an SQL `IN ()`, or null when there are none.
	 *
	 * @param int[] $post_ids Post ids.
	 *
	 * @return string|null
	 */
	protected static function id_list( array $post_ids ): ?string {
		$post_ids = array_filter( array_map( 'intval', $post_ids ) );

		return empty( $post_ids ) ? null : implode( ',', $post_ids );
	}
}
