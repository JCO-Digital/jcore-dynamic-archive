<?php
/**
 * What the visitor asked one archive block for.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Request;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The active filter values, sort, search and page of one block instance.
 *
 * Built from the query string with from_query(), or from a plain array with from_array() (the
 * editor preview and tests). Nothing below this class reads `$_GET`.
 *
 * Read from the query string, every value is looked up when it is asked for: the parameter name
 * runs the `jcore_dynamic_archive_param_prefix` filter at that moment, as each read did in 1.1.
 */
final class Request_State {

	/**
	 * Keys of the array form, see from_array().
	 */
	private const KEYS = array( 'taxonomy', 'sort', 'search', 'order', 'orderby', 'page', 'filter' );

	/**
	 * Use from_query() or from_array().
	 *
	 * @param Param_Names|null $names The parameter names (query string form only).
	 * @param array|null       $query The raw query parameters, or null for `$_GET` at read time.
	 * @param array|null       $state The sanitized array form, or null for the query string form.
	 */
	private function __construct(
		private readonly ?Param_Names $names,
		private readonly ?array $query,
		private readonly ?array $state,
	) {
	}

	/**
	 * Reads the state from the query string.
	 *
	 * @param Param_Names $names The parameter names of the block instance.
	 * @param array|null  $query Raw query parameters, slashed as WordPress leaves `$_GET`. Null
	 *                           reads `$_GET` each time a value is asked for.
	 *
	 * @return self
	 */
	public static function from_query( Param_Names $names, ?array $query = null ): self {
		return new self( $names, $query, null );
	}

	/**
	 * Builds the state from a plain array.
	 *
	 * @param array $state {
	 *     Every key is optional.
	 *
	 *     @type array  $taxonomy Active term ids (or slugs) per taxonomy: `{ category: [ 12 ] }`.
	 *     @type array  $filter   Active values of the `filters` attribute's filters, by filter id:
	 *                            `{ author: [ 3 ], when: { from: '2025-01-01' } }`.
	 *     @type string $sort     Sort option, e.g. `title-ASC` or `tax:category-DESC`.
	 *     @type string $search   Search text.
	 *     @type string $order    `ASC` or `DESC`, used when no sort is set.
	 *     @type string $orderby  Order by field, used when no sort is set.
	 *     @type int    $page     Page number, 1 or more.
	 * }
	 *
	 * @return self
	 */
	public static function from_array( array $state ): self {
		$taxonomy = $state['taxonomy'] ?? array();
		$filter   = $state['filter'] ?? array();

		return new self(
			null,
			null,
			array(
				'taxonomy' => is_array( $taxonomy ) ? self::sanitize_deep( $taxonomy, true ) : array(),
				'sort'     => self::string_or( $state['sort'] ?? null, '' ),
				'search'   => self::string_or( $state['search'] ?? null, '' ),
				'order'    => self::string_or( $state['order'] ?? null, null ),
				'orderby'  => self::string_or( $state['orderby'] ?? null, null ),
				'page'     => max( 1, absint( is_scalar( $state['page'] ?? null ) ? $state['page'] : 1 ) ),
				'filter'   => is_array( $filter ) ? self::sanitize_deep( $filter, true ) : array(),
			)
		);
	}

	/**
	 * Active filter values per taxonomy, as given (ids, or slugs in slug mode).
	 *
	 * @param string|null $name The full parameter name when the caller already built it.
	 *
	 * @return array
	 */
	public function taxonomy_values( ?string $name = null ): array {
		if ( null !== $this->state ) {
			return $this->state['taxonomy'];
		}

		return self::read_array( $this->query(), $name ?? $this->names->name( 'taxonomy' ) );
	}

	/**
	 * Active filter values of one URL parameter, by filter id. `taxonomy` is taxonomy_values();
	 * the array form carries that one and `filter`.
	 *
	 * @param string $param The parameter, by short name (see Filter_Config::$param).
	 *
	 * @return array
	 */
	public function values( string $param ): array {
		if ( 'taxonomy' === $param ) {
			return $this->taxonomy_values();
		}
		if ( null !== $this->state ) {
			return is_array( $this->state[ $param ] ?? null ) && in_array( $param, self::KEYS, true ) ? $this->state[ $param ] : array();
		}

		return self::read_array( $this->query(), $this->names->name( $param ) );
	}

	/**
	 * The chosen sort option, or an empty string.
	 *
	 * @param string|null $name The full parameter name when the caller already built it.
	 *
	 * @return string
	 */
	public function sort( ?string $name = null ): string {
		if ( null !== $this->state ) {
			return $this->state['sort'];
		}

		return self::read_string( $this->query(), $name ?? $this->names->name( 'sort' ) );
	}

	/**
	 * The sort parameter as the sort options compare it: null when it is not set, and
	 * sanitize_text_field() of the raw value otherwise (so an array gives an empty string).
	 *
	 * @return string|null
	 */
	public function selected_sort(): ?string {
		if ( null !== $this->state ) {
			return '' === $this->state['sort'] ? null : $this->state['sort'];
		}

		return self::read( $this->query(), $this->names->name( 'sort' ) );
	}

	/**
	 * The search text, or an empty string.
	 *
	 * @return string
	 */
	public function search(): string {
		if ( null !== $this->state ) {
			return $this->state['search'];
		}

		return self::read_string( $this->query(), $this->names->name( 'search' ) );
	}

	/**
	 * The requested order, or the default when none is given.
	 *
	 * @param string $default_value The block's own order.
	 *
	 * @return string
	 */
	public function order( string $default_value ): string {
		if ( null !== $this->state ) {
			return $this->state['order'] ?? $default_value;
		}

		return self::read_string( $this->query(), $this->names->name( 'order' ), $default_value );
	}

	/**
	 * The requested order by field, or the default when none is given.
	 *
	 * @param string $default_value The block's own order by field.
	 *
	 * @return string
	 */
	public function orderby( string $default_value ): string {
		if ( null !== $this->state ) {
			return $this->state['orderby'] ?? $default_value;
		}

		return self::read_string( $this->query(), $this->names->name( 'orderby' ), $default_value );
	}

	/**
	 * The requested page, at least 1. Not capped; Archive_Query caps it for "load more".
	 *
	 * @return int
	 */
	public function page(): int {
		if ( null !== $this->state ) {
			return $this->state['page'];
		}

		return max( 1, absint( self::read_string( $this->query(), $this->names->name( 'archive-paged' ), '1' ) ) );
	}

	/**
	 * Whether the client asked for the posts of the current page only (`-archive-only-page=1`),
	 * to append them to the pages it already shows. Only "load more" honours it, see
	 * Archive_Query::only_page(). The array form never asks for it.
	 *
	 * @return bool
	 */
	public function only_page(): bool {
		if ( null !== $this->state ) {
			return false;
		}

		return '1' === self::read_string( $this->query(), $this->names->name( 'archive-only-page' ) );
	}

	/**
	 * The state as an array in the shape from_array() takes.
	 *
	 * @return array
	 */
	public function to_array(): array {
		if ( null !== $this->state ) {
			return $this->state;
		}

		return array_combine(
			self::KEYS,
			array(
				$this->taxonomy_values(),
				$this->sort(),
				$this->search(),
				self::read( $this->query(), $this->names->name( 'order' ) ),
				self::read( $this->query(), $this->names->name( 'orderby' ) ),
				$this->page(),
				$this->values( 'filter' ),
			)
		);
	}

	/**
	 * Reads one parameter and sanitizes it.
	 *
	 * Without a default the value is passed through sanitize_text_field() (an array becomes an
	 * empty string); with one, arrays keep their shape and every leaf is sanitized.
	 *
	 * @param array      $query         Raw query parameters (slashed).
	 * @param string     $name          The full parameter name.
	 * @param mixed|null $default_value Returned when the parameter is not set.
	 *
	 * @return mixed
	 */
	public static function read( array $query, string $name, mixed $default_value = null ): mixed {
		if ( ! isset( $query[ $name ] ) ) {
			return $default_value;
		}
		$value = wp_unslash( $query[ $name ] );

		if ( null === $default_value ) {
			return sanitize_text_field( $value );
		}

		return self::sanitize_deep( $value, true );
	}

	/**
	 * Reads a scalar parameter. Arrays (e.g. `?name[]=x`) are treated as missing.
	 *
	 * @param array  $query         Raw query parameters (slashed).
	 * @param string $name          The full parameter name.
	 * @param string $default_value Returned when the parameter is not set or not a string.
	 *
	 * @return string
	 */
	public static function read_string( array $query, string $name, string $default_value = '' ): string {
		$value = self::read( $query, $name, $default_value );

		return is_string( $value ) ? $value : $default_value;
	}

	/**
	 * Reads an array parameter. Scalars (e.g. `?name=x`) are treated as missing.
	 *
	 * @param array  $query Raw query parameters (slashed).
	 * @param string $name  The full parameter name.
	 *
	 * @return array
	 */
	public static function read_array( array $query, string $name ): array {
		$value = self::read( $query, $name, array() );

		return is_array( $value ) ? $value : array();
	}

	/**
	 * Recursively sanitizes a value or an array of values.
	 *
	 * @param mixed $value         The value to be sanitized.
	 * @param bool  $preserve_keys Whether to preserve the keys of the array or not.
	 *
	 * @return mixed The sanitized value.
	 */
	public static function sanitize_deep( mixed $value, bool $preserve_keys = false ): mixed {
		if ( is_array( $value ) ) {
			if ( $preserve_keys ) {
				return array_map(
					static function ( $item ) {
						return self::sanitize_deep( $item, true );
					},
					$value
				);
			}

			return array_values( array_map( array( self::class, 'sanitize_deep' ), $value ) );
		}

		return match ( gettype( $value ) ) {
			'integer' => absint( $value ),
			'double'  => (float) $value,
			'boolean' => (bool) $value,
			default   => sanitize_text_field( $value ),
		};
	}

	/**
	 * The raw query parameters this state reads.
	 *
	 * @return array
	 */
	private function query(): array {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public, read-only archive state; every value is sanitized in read().
		return $this->query ?? $_GET;
	}

	/**
	 * Sanitizes a string from the array form.
	 *
	 * @param mixed       $value         The given value.
	 * @param string|null $default_value Returned for anything but a string.
	 *
	 * @return string|null
	 */
	private static function string_or( mixed $value, ?string $default_value ): ?string {
		return is_string( $value ) ? sanitize_text_field( $value ) : $default_value;
	}
}
