<?php
/**
 * The registered sort options.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Sort;

use Jcore\DynamicArchive\Filters\Taxonomy_Source;
use Jcore\DynamicArchive\Query\Sorting;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The sort options, by id: the plugin's four date and title options, any registered on
 * `jcore_dynamic_archive_register`, and the `tax:{taxonomy}-ASC|DESC` options generated for the
 * taxonomies of the block's post type.
 */
final class Sort_Registry {

	/**
	 * The registered options by id, in registration order.
	 *
	 * @var array<string, Sort_Option>
	 */
	private array $options = array();

	/**
	 * A registry with the plugin's date and title options.
	 *
	 * @return self
	 */
	public static function with_built_ins(): self {
		$labels = array(
			'date-DESC'  => static fn() => __( 'Date ↓', 'jcore-dynamic-archive' ),
			'date-ASC'   => static fn() => __( 'Date ↑', 'jcore-dynamic-archive' ),
			'title-ASC'  => static fn() => __( 'Title ↑', 'jcore-dynamic-archive' ),
			'title-DESC' => static fn() => __( 'Title ↓', 'jcore-dynamic-archive' ),
		);

		$registry = new self();
		foreach ( $labels as $id => $label ) {
			$registry->register( new Sort_Option( $id, $label, self::parsed( $id ) ) );
		}

		return $registry;
	}

	/**
	 * Adds an option, or replaces the one with the same id.
	 *
	 * @param Sort_Option $option The option.
	 *
	 * @return void
	 */
	public function register( Sort_Option $option ): void {
		$this->options[ $option->id ] = $option;
	}

	/**
	 * Removes an option.
	 *
	 * @param string $id The option id.
	 *
	 * @return void
	 */
	public function unregister( string $id ): void {
		unset( $this->options[ $id ] );
	}

	/**
	 * The registered option with the given id (generated taxonomy options are not registered).
	 *
	 * @param mixed $id The option id.
	 *
	 * @return Sort_Option|null
	 */
	public function get( mixed $id ): ?Sort_Option {
		return is_string( $id ) ? ( $this->options[ $id ] ?? null ) : null;
	}

	/**
	 * Every registered option, by id.
	 *
	 * @return array<string, Sort_Option>
	 */
	public function all(): array {
		return $this->options;
	}

	/**
	 * The generated options for the taxonomies of a post type: `tax:{taxonomy}-ASC` labelled
	 * "{label} ↑" and `tax:{taxonomy}-DESC` labelled "{label} ↓", per taxonomy.
	 *
	 * Only taxonomies a block may use get one (see Taxonomy_Source::is_allowed()): a taxonomy
	 * that is not public only where the block already lists one of its options.
	 *
	 * @param mixed $post_type  The post type.
	 * @param array $attributes The block attributes; empty where they are not known.
	 *
	 * @return array<string, Sort_Option>
	 */
	public function taxonomy_options( mixed $post_type, array $attributes = array() ): array {
		$options = array();
		foreach ( get_object_taxonomies( $post_type, 'objects' ) as $taxonomy ) {
			if ( ! Taxonomy_Source::is_allowed( $taxonomy->name, $attributes, self::block_offers( $taxonomy->name, $attributes ) ) ) {
				continue;
			}
			$arrows = array(
				'ASC'  => ' ↑',
				'DESC' => ' ↓',
			);
			foreach ( $arrows as $direction => $arrow ) {
				$id             = 'tax:' . $taxonomy->name . '-' . $direction;
				$options[ $id ] = new Sort_Option( $id, $taxonomy->label . $arrow, self::parsed( $id ) );
			}
		}

		return $options;
	}

	/**
	 * Whether the block's `sortOptions` attribute lists a sort by the taxonomy.
	 *
	 * @param mixed $taxonomy   The taxonomy name.
	 * @param array $attributes The block attributes.
	 *
	 * @return bool
	 */
	public static function block_offers( mixed $taxonomy, array $attributes ): bool {
		$options = $attributes['sortOptions'] ?? array();
		if ( ! is_string( $taxonomy ) || '' === $taxonomy || ! is_array( $options ) ) {
			return false;
		}

		return in_array( 'tax:' . $taxonomy . '-ASC', $options, true ) || in_array( 'tax:' . $taxonomy . '-DESC', $options, true );
	}

	/**
	 * A function that applies a sort value the way the sort parameter has always been read.
	 *
	 * @param string $value The sort value.
	 *
	 * @return \Closure
	 */
	private static function parsed( string $value ): \Closure {
		return static fn( array $args ): array => Sorting::apply_value( $args, $value );
	}
}
