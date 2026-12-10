<?php
/**
 * Date filters.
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
 * Filters by publish date (`post_date`): `{ "id": "date", "source": "date" }` in the `filters`
 * attribute.
 *
 * With a list control the filter offers the years (`"granularity": "year"`, the default) or the
 * months (`"granularity": "month"`) that have published posts of the post type, newest first, and
 * the URL holds `2025` or `2025-02`: `dynamic-archive-{id}-filter[date][]=2025-02`. Several values
 * match posts of any of them.
 *
 * With a range control (mode `range`, e.g. the built-in `range`) it offers two dates and the URL
 * holds `filter[date][from]=2025-01-01&filter[date][to]=2025-06-30`. Either end may be left out;
 * both ends are inclusive.
 */
final class Date_Source extends Value_Source {

	/**
	 * The granularities of a list filter.
	 */
	public const GRANULARITIES = array( 'year', 'month' );

	/**
	 * The ends of a range value.
	 */
	public const RANGE_ENDS = array( 'from', 'to' );

	/**
	 * The source id.
	 *
	 * @return string
	 */
	public function id(): string {
		return 'date';
	}

	/**
	 * The name the editor shows.
	 *
	 * @return string
	 */
	public function label(): string {
		return __( 'Date', 'jcore-dynamic-archive' );
	}

	/**
	 * Every registered control: list controls for years and months, range controls for a range.
	 *
	 * @return string[]
	 */
	public function controls(): array {
		return array_keys( $this->controls->all() );
	}

	/**
	 * The granularity of a list filter: `year` or `month`.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return string
	 */
	public static function granularity( Filter_Config $filter ): string {
		$granularity = $filter->setting( 'granularity' );

		return in_array( $granularity, self::GRANULARITIES, true ) ? $granularity : 'year';
	}

	/**
	 * Whether the filter takes a range: its control has the `range` mode.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return bool
	 */
	public function is_range( Filter_Config $filter ): bool {
		return 'range' === $this->controls->get( $this->control( $filter ) )?->mode;
	}

	/**
	 * The control that shows the filter: the configured one when it is registered, otherwise the
	 * first list control.
	 *
	 * @param Filter_Config $filter The filter.
	 *
	 * @return string
	 */
	protected function control( Filter_Config $filter ): string {
		if ( null !== $this->controls->get( $filter->control ) ) {
			return (string) $filter->control;
		}

		return parent::controls()[0] ?? 'checkbox';
	}

	/**
	 * A year (`2025`) or a month (`2025-02`), by the filter's granularity.
	 *
	 * @param string        $value  The value.
	 * @param Filter_Config $filter The filter.
	 *
	 * @return bool
	 */
	protected function is_valid_value( string $value, Filter_Config $filter ): bool {
		$pattern = 'month' === self::granularity( $filter ) ? '/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/' : '/^[1-9][0-9]{3}$/';

		return 1 === preg_match( $pattern, $value );
	}

	/**
	 * The requested values. A list filter takes a list of years or months (see
	 * Value_Source::sanitize()). A range filter takes `{ from, to }`, each a real date as
	 * `YYYY-MM-DD`; an end of another form is left out, and so is anything else in the value.
	 *
	 * @param mixed         $raw    The request value.
	 * @param Filter_Config $filter The filter.
	 *
	 * @return array A list of strings, or `[ 'from' => …, 'to' => … ]` with the ends that are set.
	 */
	public function sanitize( mixed $raw, Filter_Config $filter ): array {
		if ( ! $this->is_range( $filter ) ) {
			return parent::sanitize( $raw, $filter );
		}
		if ( ! is_array( $raw ) ) {
			return array();
		}
		$range = array();
		foreach ( self::RANGE_ENDS as $end ) {
			$value = $raw[ $end ] ?? null;
			if ( is_string( $value ) && null !== self::date_parts( $value ) ) {
				$range[ $end ] = $value;
			}
		}

		return $range;
	}

	/**
	 * The year, month and day of a `YYYY-MM-DD` date that exists.
	 *
	 * @param string $value The date.
	 *
	 * @return array{year: int, month: int, day: int}|null
	 */
	private static function date_parts( string $value ): ?array {
		if ( 1 !== preg_match( '/^([1-9][0-9]{3})-([0-9]{2})-([0-9]{2})$/', $value, $matches ) ) {
			return null;
		}
		$parts = array(
			'year'  => (int) $matches[1],
			'month' => (int) $matches[2],
			'day'   => (int) $matches[3],
		);

		return checkdate( $parts['month'], $parts['day'], $parts['year'] ) ? $parts : null;
	}

	/**
	 * Narrows the query by publish date (`date_query` on `post_date`): to the requested years or
	 * months, or to the range. A `date_query` the query already has is kept, and both apply.
	 *
	 * @param array         $args   The query args.
	 * @param array         $values The requested values, from sanitize().
	 * @param Filter_Config $filter The filter.
	 * @param Block_Config  $block  The block attributes after Archive_Query::base().
	 *
	 * @return array
	 */
	public function apply( array $args, array $values, Filter_Config $filter, Block_Config $block ): array {
		$query = $this->is_range( $filter ) ? self::range_query( $values ) : self::list_query( $values );
		if ( null === $query ) {
			return $args;
		}
		$args['date_query'] = empty( $args['date_query'] ) || ! is_array( $args['date_query'] )
			? $query
			: array(
				'relation' => 'AND',
				$args['date_query'],
				$query,
			);

		return $args;
	}

	/**
	 * The date query for years or months: posts of any of them.
	 *
	 * @param array $values `2025` or `2025-02` values.
	 *
	 * @return array|null
	 */
	private static function list_query( array $values ): ?array {
		$query = array(
			'relation' => 'OR',
		);
		foreach ( $values as $value ) {
			if ( ! is_string( $value ) || 1 !== preg_match( '/^([0-9]{4})(?:-([0-9]{2}))?$/', $value, $matches ) ) {
				continue;
			}
			$clause = array(
				'column' => 'post_date',
				'year'   => (int) $matches[1],
			);
			if ( isset( $matches[2] ) ) {
				$clause['month'] = (int) $matches[2];
			}
			$query[] = $clause;
		}

		return count( $query ) > 1 ? $query : null;
	}

	/**
	 * The date query for a range: from the start of `from` to the end of `to`.
	 *
	 * @param array $values `[ 'from' => 'YYYY-MM-DD', 'to' => 'YYYY-MM-DD' ]`, either end optional.
	 *
	 * @return array|null
	 */
	private static function range_query( array $values ): ?array {
		$clause = array(
			'column'    => 'post_date',
			'inclusive' => true,
		);
		$keys   = array(
			'from' => 'after',
			'to'   => 'before',
		);
		foreach ( $keys as $end => $key ) {
			$parts = is_string( $values[ $end ] ?? null ) ? self::date_parts( $values[ $end ] ) : null;
			if ( null !== $parts ) {
				$clause[ $key ] = $parts;
			}
		}

		return count( $clause ) > 2 ? array( $clause ) : null;
	}

	/**
	 * The template data of one filter. A list filter is built by Value_Source::options(). A range
	 * filter has one option, `range`, which carries the active ends (`from`, `to`) and the dates of
	 * the first and the last post (`min`, `max`). In faceted mode those are the dates among the
	 * posts that match the block's query without this filter, and the filter is left out when there
	 * are none and no range is set.
	 *
	 * @param Filter_Config  $filter  The filter.
	 * @param Option_Context $context The request, the block and its query.
	 *
	 * @return array
	 */
	public function options( Filter_Config $filter, Option_Context $context ): array {
		if ( ! $this->is_range( $filter ) ) {
			return parent::options( $filter, $context );
		}
		$active    = $this->sanitize( $context->raw_value( $filter ), $filter );
		$post_type = $context->post_type;
		if ( $context->query_aware ) {
			$post_ids = $this->facet_post_ids( $filter, $context );
			$bounds   = Option_Cache::remember_for_posts( $post_ids, array( $this->id(), 'range' ), static fn() => self::bounds( $post_type, $post_ids ) );
			if ( empty( $bounds ) && empty( $active ) ) {
				return array();
			}
		} else {
			$bounds = Option_Cache::remember( $this->id(), $post_type, array( 'range' ), static fn() => self::bounds( $post_type, null ) );
		}

		$control = $this->control( $filter );
		$term    = array(
			'id'           => 'range',
			'type'         => (string) $filter->id(),
			'slug'         => 'range',
			'name'         => esc_html( $this->filter_label( $filter ) ),
			'isChild'      => false,
			'parent'       => 0,
			'parentActive' => false,
			'filterType'   => $control,
			'active'       => ! empty( $active ),
		);
		if ( ! $context->query_aware ) {
			$term['disabled'] = false;
		}
		$term['value'] = '';
		$term['from']  = $active['from'] ?? '';
		$term['to']    = $active['to'] ?? '';
		$term['min']   = (string) ( $bounds['min'] ?? '' );
		$term['max']   = (string) ( $bounds['max'] ?? '' );

		return $this->entry_data( $filter, $control, array( $term ) );
	}

	/**
	 * The years or months with published posts of the post type (or among the given posts),
	 * newest first.
	 *
	 * @param Filter_Config  $filter   The filter.
	 * @param Option_Context $context  The request, the block and its query.
	 * @param int[]|null     $post_ids The posts of a faceted query, or null.
	 *
	 * @return array<string, string> Label by value.
	 */
	protected function values( Filter_Config $filter, Option_Context $context, ?array $post_ids ): array {
		$granularity = self::granularity( $filter );
		$post_type   = $context->post_type;
		$periods     = null === $post_ids
			? Option_Cache::remember( $this->id(), $post_type, array( $granularity ), static fn() => self::periods( $granularity, $post_type, null ) )
			: Option_Cache::remember_for_posts( $post_ids, array( $this->id(), $granularity ), static fn() => self::periods( $granularity, $post_type, $post_ids ) );

		$values = array();
		foreach ( $periods as $period ) {
			$period = (string) $period;
			if ( $this->is_valid_value( $period, $filter ) ) {
				$values[ $period ] = self::period_label( $period );
			}
		}

		return $values;
	}

	/**
	 * The label of a year (`2025`) or a month (`February 2025`, in the site's language).
	 *
	 * @param string $period `2025` or `2025-02`.
	 *
	 * @return string
	 */
	private static function period_label( string $period ): string {
		if ( 4 === strlen( $period ) ) {
			return $period;
		}
		[ $year, $month ] = array_map( 'intval', explode( '-', $period ) );

		/* translators: Format of a month in a date filter, see https://www.php.net/manual/datetime.format.php */
		return date_i18n( _x( 'F Y', 'date filter month', 'jcore-dynamic-archive' ), (int) gmmktime( 0, 0, 0, $month, 1, $year ) );
	}

	/**
	 * The years or months with published posts of the post type, or among the given posts.
	 *
	 * @param string     $granularity `year` or `month`.
	 * @param string     $post_type   The post type.
	 * @param int[]|null $post_ids    The posts of a faceted query, or null.
	 *
	 * @return string[] Newest first.
	 */
	private static function periods( string $granularity, string $post_type, ?array $post_ids ): array {
		global $wpdb;

		$format = 'month' === $granularity ? '%Y-%m' : '%Y';
		if ( null === $post_ids ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Cached by Option_Cache::remember().
			return $wpdb->get_col(
				$wpdb->prepare(
					"SELECT DISTINCT DATE_FORMAT(post_date, %s) AS period FROM {$wpdb->posts} WHERE post_type = %s AND post_status = 'publish' ORDER BY period DESC",
					$format,
					$post_type
				)
			);
		}

		$post_ids = self::sql_post_ids( $post_ids );
		if ( empty( $post_ids ) ) {
			return array();
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Cached by Option_Cache::remember_for_posts().
		return $wpdb->get_col(
			$wpdb->prepare(
				"SELECT DISTINCT DATE_FORMAT(post_date, %s) AS period FROM {$wpdb->posts} WHERE ID IN (" . implode( ',', array_fill( 0, count( $post_ids ), '%d' ) ) . ') ORDER BY period DESC',
				array_merge( array( $format ), $post_ids )
			)
		);
	}

	/**
	 * The dates of the first and the last published post of the post type, or among the given
	 * posts.
	 *
	 * @param string     $post_type The post type.
	 * @param int[]|null $post_ids  The posts of a faceted query, or null.
	 *
	 * @return array{min?: string, max?: string} `YYYY-MM-DD` dates; empty without posts.
	 */
	private static function bounds( string $post_type, ?array $post_ids ): array {
		global $wpdb;

		if ( null === $post_ids ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Cached by Option_Cache::remember().
			$row = $wpdb->get_row(
				$wpdb->prepare(
					"SELECT DATE_FORMAT(MIN(post_date), '%%Y-%%m-%%d') AS min, DATE_FORMAT(MAX(post_date), '%%Y-%%m-%%d') AS max FROM {$wpdb->posts} WHERE post_type = %s AND post_status = 'publish'",
					$post_type
				),
				ARRAY_A
			);
		} else {
			$post_ids = self::sql_post_ids( $post_ids );
			if ( empty( $post_ids ) ) {
				return array();
			}
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Cached by Option_Cache::remember_for_posts().
			$row = $wpdb->get_row(
				$wpdb->prepare(
					"SELECT DATE_FORMAT(MIN(post_date), '%%Y-%%m-%%d') AS min, DATE_FORMAT(MAX(post_date), '%%Y-%%m-%%d') AS max FROM {$wpdb->posts} WHERE ID IN (" . implode( ',', array_fill( 0, count( $post_ids ), '%d' ) ) . ')',
					$post_ids
				),
				ARRAY_A
			);
		}
		if ( ! is_array( $row ) || empty( $row['min'] ) || empty( $row['max'] ) ) {
			return array();
		}

		return array(
			'min' => (string) $row['min'],
			'max' => (string) $row['max'],
		);
	}
}
