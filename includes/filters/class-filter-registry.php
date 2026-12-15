<?php
/**
 * The registered filter sources.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Filters;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The filter sources, by id. The plugin registers `taxonomy`; more come from the
 * `jcore_dynamic_archive_register` action.
 */
final class Filter_Registry {

	/**
	 * The sources by id, in registration order.
	 *
	 * @var array<string, Filter_Source>
	 */
	private array $sources = array();

	/**
	 * Adds a source, or replaces the one with the same id.
	 *
	 * @param Filter_Source $source The source.
	 *
	 * @return void
	 */
	public function register( Filter_Source $source ): void {
		$this->sources[ $source->id() ] = $source;
	}

	/**
	 * Removes a source.
	 *
	 * @param string $id The source id.
	 *
	 * @return void
	 */
	public function unregister( string $id ): void {
		unset( $this->sources[ $id ] );
	}

	/**
	 * The source with the given id.
	 *
	 * @param mixed $id The source id.
	 *
	 * @return Filter_Source|null Null when no source has that id.
	 */
	public function get( mixed $id ): ?Filter_Source {
		return is_string( $id ) ? ( $this->sources[ $id ] ?? null ) : null;
	}

	/**
	 * Every source, by id.
	 *
	 * @return array<string, Filter_Source>
	 */
	public function all(): array {
		return $this->sources;
	}
}
