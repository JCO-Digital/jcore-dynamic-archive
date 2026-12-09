<?php
/**
 * The attributes of an archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Config;

use Jcore\DynamicArchive\Arrays;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The attributes of a Dynamic Archive block, normalized: the instance id sanitized, the post
 * type validated, and the taxonomy filter attributes read as one ordered list of filters.
 *
 * The attribute array itself stays available unchanged, because every PHP filter of the plugin
 * passes it to its callbacks.
 */
final class Block_Config {

	/**
	 * Use from_attributes() or wrap().
	 *
	 * @param array $attributes The block attributes.
	 */
	private function __construct( private readonly array $attributes ) {
	}

	/**
	 * Normalizes block attributes.
	 *
	 * @param array $attributes The block attributes, as the block render callback receives them.
	 *
	 * @return self
	 */
	public static function from_attributes( array $attributes ): self {
		return new self( self::normalize( $attributes ) );
	}

	/**
	 * Takes attributes as they are, for callers that already normalized and merged them (the
	 * 1.1 helper functions received them that way).
	 *
	 * @param array $attributes The block attributes.
	 *
	 * @return self
	 */
	public static function wrap( array $attributes ): self {
		return new self( $attributes );
	}

	/**
	 * Sanitizes the instance id and falls back to the `post` post type for an unknown one.
	 *
	 * @param array $attributes The block attributes.
	 *
	 * @return array
	 */
	public static function normalize( array $attributes ): array {
		$attributes['instanceId'] = self::sanitize_instance_id( $attributes['instanceId'] ?? '' );

		if ( ! self::is_post_type( $attributes['postType'] ?? '' ) ) {
			$attributes['postType'] = 'post';
		}

		return $attributes;
	}

	/**
	 * The attribute array.
	 *
	 * @return array
	 */
	public function attributes(): array {
		return $this->attributes;
	}

	/**
	 * The sanitized instance id that names the block's URL parameters.
	 *
	 * @return string
	 */
	public function instance_id(): string {
		return (string) ( $this->attributes['instanceId'] ?? '' );
	}

	/**
	 * The post type the block lists.
	 *
	 * @return string
	 */
	public function post_type(): string {
		return (string) ( $this->attributes['postType'] ?? 'post' );
	}

	/**
	 * The configured filters, in order.
	 *
	 * An inheriting block takes them from the `jcore_dynamic_archive_taxonomies_inherit` filter,
	 * which runs on every call, as it did on every use in 1.1.
	 *
	 * @return Filter_Config[]
	 */
	public function filters(): array {
		[ $taxonomies, $filter_types, $filter_types_child, $hierarchical_filter ] = $this->taxonomy_filter_settings();

		$filters = array();
		foreach ( $taxonomies as $taxonomy ) {
			$filters[] = new Filter_Config(
				'taxonomy',
				$taxonomy,
				Arrays::get( $filter_types, array( $taxonomy ), 'checkbox' ),
				Arrays::get( $filter_types_child, array( $taxonomy ), 'checkbox' ),
				Arrays::get( $hierarchical_filter, array( $taxonomy ), false )
			);
		}

		return $filters;
	}

	/**
	 * The four taxonomy filter attributes, replaced by the `jcore_dynamic_archive_taxonomies_inherit`
	 * filter when the block inherits the query.
	 *
	 * @return array{0: mixed, 1: mixed, 2: mixed, 3: mixed} taxonomies, filterTypes, filterTypesChild, hierarchicalFilter.
	 */
	public function taxonomy_filter_settings(): array {
		$attributes          = $this->attributes;
		$taxonomy_filters    = Arrays::get( $attributes, array( 'taxonomies' ), array() );
		$filter_types        = Arrays::get( $attributes, array( 'filterTypes' ), array() );
		$filter_types_child  = Arrays::get( $attributes, array( 'filterTypesChild' ), array() );
		$hierarchical_filter = Arrays::get( $attributes, array( 'hierarchicalFilter' ), array() );

		if ( $attributes['inherit'] ) {
			// Override the taxonomy filters with developer defined filters.
			/**
			 * Filters the taxonomy filters for the dynamic archive block.
			 *
			 * @param array $overrides  The filters, empty by default.
			 * @param array $attributes The attributes of the dynamic archive block.
			 *
			 * The return value should be in this form:
			 *
			 * array(
			 *  'taxonomies' => array(
			 *   'taxonomy_name'
			 *  ),
			 *  'filterTypes' => array(
			 *   'taxonomy_name' => 'filter_type',
			 *  ),
			 *  'filterTypesChild' => array(
			 *   'taxonomy_name' => 'filter_type',
			 *  ),
			 *  'hierarchicalFilter' => array(
			 *   'taxonomy_name' => true|false
			 *  ),
			 * );
			 */
			$overrides = apply_filters( 'jcore_dynamic_archive_taxonomies_inherit', array(), $attributes );
			if ( ! is_array( $overrides ) ) {
				$overrides = array();
			}
			$taxonomy_filters    = Arrays::get( $overrides, array( 'taxonomies' ), array() );
			$filter_types        = Arrays::get( $overrides, array( 'filterTypes' ), array() );
			$filter_types_child  = Arrays::get( $overrides, array( 'filterTypesChild' ), array() );
			$hierarchical_filter = Arrays::get( $overrides, array( 'hierarchicalFilter' ), array() );
		}

		return array( $taxonomy_filters, $filter_types, $filter_types_child, $hierarchical_filter );
	}

	/**
	 * Whether taxonomy filter values in the URL are term ids or slugs.
	 *
	 * @return string 'id' or 'slug'.
	 */
	public function taxonomy_field_type(): string {
		/**
		 * Filters the field taxonomy filter values in the URL use.
		 *
		 * @param string $type       'id' (default) or 'slug'.
		 * @param array  $attributes The block attributes.
		 */
		return apply_filters( 'jcore_dynamic_archive_taxonomy_field_type', 'id', $this->attributes );
	}

	/**
	 * Sanitizes the block instance id, as it is output in HTML attributes and used in parameter names.
	 *
	 * @param mixed $instance_id The instance id.
	 *
	 * @return string
	 */
	public static function sanitize_instance_id( mixed $instance_id ): string {
		if ( ! is_scalar( $instance_id ) ) {
			return '';
		}

		return (string) preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $instance_id );
	}

	/**
	 * Checks if the given post type is a registered post type.
	 *
	 * @param string $post_type The post type to check.
	 *
	 * @return bool
	 */
	public static function is_post_type( string $post_type ): bool {
		return in_array( $post_type, get_post_types(), true );
	}
}
