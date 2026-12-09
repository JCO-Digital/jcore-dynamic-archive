<?php
/**
 * Nested array access.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Reads and writes values in nested arrays, such as block attributes.
 */
final class Arrays {

	/**
	 * Returns the value at the given path, or the default when a key on the way is not set.
	 *
	 * Every level on the way has to be an array; a scalar in between is a type error, as it was
	 * for Helpers\get_nested_value().
	 *
	 * @param array      $arr           The array to read.
	 * @param array      $keys          The keys to follow, outermost first.
	 * @param mixed|null $default_value Returned when the value is not set.
	 *
	 * @return mixed
	 */
	public static function get( array $arr, array $keys, mixed $default_value = null ): mixed {
		$key = array_shift( $keys );

		if ( ! isset( $arr[ $key ] ) ) {
			return $default_value;
		}

		if ( empty( $keys ) ) {
			return $arr[ $key ];
		}

		return self::get( $arr[ $key ], $keys, $default_value );
	}

	/**
	 * Sets the value at the given path, creating the levels on the way.
	 *
	 * @param array $arr   The array to change.
	 * @param array $keys  The keys to follow, outermost first.
	 * @param mixed $value The value to set.
	 *
	 * @return void
	 */
	public static function set( array &$arr, array $keys, mixed $value ): void {
		$key = array_shift( $keys );

		if ( empty( $keys ) ) {
			$arr[ $key ] = $value;
			return;
		}

		if ( ! isset( $arr[ $key ] ) ) {
			$arr[ $key ] = array();
		}

		self::set( $arr[ $key ], $keys, $value );
	}
}
