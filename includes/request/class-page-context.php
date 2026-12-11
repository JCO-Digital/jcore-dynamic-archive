<?php
/**
 * Where a block is being rendered.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Request;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The page a block renders on: the current post, the query args a block inherits from the
 * main query, and the current URL.
 *
 * Built from the main query on the front end, or from explicit values with from_array() (the
 * editor preview and tests). Nothing below this class reads the main query conditionals.
 *
 * Built from the main query, every value is read when it is asked for, at the moments 1.1 read
 * it: the global post can move while a page renders, and the inherited args run a filter on
 * every read.
 */
final class Page_Context {

	/**
	 * Use from_main_query() or from_array().
	 *
	 * @param array|null $values Explicit values, or null to read the main query.
	 */
	private function __construct( private readonly ?array $values ) {
	}

	/**
	 * Reads the page from the main query and the global post.
	 *
	 * @return self
	 */
	public static function from_main_query(): self {
		return new self( null );
	}

	/**
	 * Builds the page from explicit values.
	 *
	 * @param array $context {
	 *     Every key is optional.
	 *
	 *     @type bool   $singular  Whether the page shows a single post (its post is left out of archives).
	 *     @type int    $post_id   The current post id.
	 *     @type array  $inherited WP_Query args an inheriting block takes over (post_type,
	 *                            tax_query, author, s, year, monthnum, day).
	 *     @type string $url       The current URL, used for pagination links.
	 * }
	 *
	 * @return self
	 */
	public static function from_array( array $context ): self {
		$post_id = absint( is_scalar( $context['post_id'] ?? null ) ? $context['post_id'] : 0 );

		return new self(
			array(
				'singular'  => (bool) ( $context['singular'] ?? false ),
				'post_id'   => $post_id > 0 ? $post_id : false,
				'inherited' => is_array( $context['inherited'] ?? null ) ? $context['inherited'] : array(),
				'url'       => is_string( $context['url'] ?? null ) ? $context['url'] : home_url( '/' ),
			)
		);
	}

	/**
	 * Whether the page shows a single post.
	 *
	 * @return bool
	 */
	public function is_singular(): bool {
		return null === $this->values ? is_singular() : $this->values['singular'];
	}

	/**
	 * The current post id, or false when there is none.
	 *
	 * @return int|false
	 */
	public function post_id(): int|false {
		return null === $this->values ? get_the_ID() : $this->values['post_id'];
	}

	/**
	 * WP_Query args for a block that inherits the main query (a term, author, post type, date or
	 * search archive, or the blog page).
	 *
	 * @return array
	 */
	public function inherited_query_args(): array {
		$args = null === $this->values ? self::main_query_args() : $this->values['inherited'];

		/**
		 * Filters the inherited query args for the dynamic archive block.
		 *
		 * @param array $args The inherited query args.
		 */
		return apply_filters( 'jcore_dynamic_archive_inherited_query_args', $args );
	}

	/**
	 * The current URL with its query string.
	 *
	 * The same URL Timber's URLHelper::get_current_url() builds, so pagination links stay as
	 * they were without this class needing Timber, minus any `…-archive-only-page` parameter: a
	 * "load more" request for one page builds the links of the full page.
	 *
	 * @return string
	 */
	public function current_url(): string {
		if ( null !== $this->values ) {
			return $this->values['url'];
		}

		// phpcs:disable WordPress.Security.ValidatedSanitizedInput -- Same raw values Timber used; the URL is escaped where it is printed.
		$host = '';
		if ( isset( $_SERVER['HTTP_HOST'] ) && $_SERVER['HTTP_HOST'] ) {
			$host = $_SERVER['HTTP_HOST'];
		} elseif ( isset( $_SERVER['SERVER_NAME'] ) && $_SERVER['SERVER_NAME'] ) {
			$host = $_SERVER['SERVER_NAME'];
		}

		$url = ( is_ssl() ? 'https' : 'http' ) . '://';
		if ( isset( $_SERVER['SERVER_PORT'] ) && $_SERVER['SERVER_PORT'] && '80' != $_SERVER['SERVER_PORT'] && '443' != $_SERVER['SERVER_PORT'] ) { // phpcs:ignore Universal.Operators.StrictComparisons.LooseNotEqual -- The port may be an int or a string.
			$url .= $host . ':' . $_SERVER['SERVER_PORT'] . $_SERVER['REQUEST_URI'];
		} else {
			$url .= $host . $_SERVER['REQUEST_URI'];
		}
		// phpcs:enable

		return self::without_only_page( $url );
	}

	/**
	 * Removes every `…-archive-only-page` parameter from a URL, leaving the rest of the query
	 * string exactly as it was.
	 *
	 * @param string $url The URL.
	 *
	 * @return string
	 */
	public static function without_only_page( string $url ): string {
		if ( ! str_contains( $url, '-archive-only-page' ) ) {
			return $url;
		}

		return (string) preg_replace(
			array( '/(?<=[?&])[^&#=]*-archive-only-page(?:=[^&#]*)?(?:&|(?=#)|$)/', '/[?&](?=#|$)/' ),
			array( '', '' ),
			$url
		);
	}

	/**
	 * WP_Query-compatible arguments for the current main query (e.g. on a term or author archive).
	 *
	 * @return array
	 */
	private static function main_query_args(): array {
		$args = array();

		if ( is_category() || is_tag() || is_tax() ) {
			$obj               = get_queried_object();
			$args['post_type'] = get_post_type() ? get_post_type() : 'post';
			$args['tax_query'] = array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- The archive's own term.
				array(
					'taxonomy' => $obj->taxonomy,
					'field'    => 'id',
					'terms'    => $obj->term_id,
				),
			);
			$args['post_type'] = get_taxonomy( $obj->taxonomy )->object_type;
		} elseif ( is_author() ) {
			$args['post_type'] = get_post_type() ? get_post_type() : 'post';
			$args['author']    = get_queried_object_id();
		} elseif ( is_post_type_archive() ) {
			$args['post_type'] = get_queried_object()->name;
		} elseif ( is_home() ) {
			$args['post_type'] = 'post';
		} elseif ( is_search() ) {
			$args['s'] = get_search_query();
		}

		if ( is_date() ) {
			if ( is_year() ) {
				$args['year'] = get_query_var( 'year' );
			}
			if ( is_month() ) {
				$args['monthnum'] = get_query_var( 'monthnum' );
			}
			if ( is_day() ) {
				$args['day'] = get_query_var( 'day' );
			}
		}

		return $args;
	}
}
