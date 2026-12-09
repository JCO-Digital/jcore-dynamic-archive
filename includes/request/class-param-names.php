<?php
/**
 * URL parameter names of one archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Request;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds the URL parameter names of one block instance: `dynamic-archive-{id}-{name}`.
 *
 * Every name runs the `jcore_dynamic_archive_param_prefix` filter when it is asked for, as
 * every call to Helpers\build_param_name() did, so hooked callbacks see the same calls.
 */
final class Param_Names {

	/**
	 * Builds the names from the block attributes (after the inherit merge).
	 *
	 * @param array $attributes The block attributes; `instanceId` names the instance.
	 */
	public function __construct( private readonly array $attributes ) {
	}

	/**
	 * Returns the full parameter name, e.g. `dynamic-archive-3-sort` for `sort`.
	 *
	 * @param string $name The short name (`taxonomy`, `sort`, `search`, `archive-paged`, …), or
	 *                     an empty string for the prefix alone.
	 *
	 * @return string
	 */
	public function name( string $name ): string {
		return self::build( $name, $this->attributes['instanceId'] ?? '', $this->attributes );
	}

	/**
	 * Builds a parameter name, based on the instance id and the parameter name.
	 *
	 * @param string     $name        The name of the parameter.
	 * @param int|string $instance_id The instance id of the dynamic archive block.
	 * @param array      $attributes  The block attributes (for fetching the prefix).
	 *
	 * @return string
	 */
	public static function build( string $name, int|string $instance_id, array $attributes = array() ): string {
		$prefix = 'dynamic-archive-' . $instance_id;

		/**
		 * Filters the parameter name prefix for the dynamic archive block.
		 *
		 * @param string     $prefix      The parameter name prefix.
		 * @param int|string $instance_id The instance id of the dynamic archive block.
		 * @param array      $attributes  The block attributes.
		 */
		$prefix = apply_filters( 'jcore_dynamic_archive_param_prefix', $prefix, $instance_id, $attributes );

		return $prefix . ( empty( $name ) ? '' : '-' . $name );
	}
}
