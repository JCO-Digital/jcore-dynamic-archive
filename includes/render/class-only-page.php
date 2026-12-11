<?php
/**
 * The posts of one "load more" page, for the client to append.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Fetches the posts of page N of a "load more" block alone, such that the pages the client
 * already shows followed by these posts equal the full render of pages 1 to N (one query of
 * N × page size).
 *
 * Without sticky posts, page N alone (`paged` N) is exactly that list's last page. With sticky
 * posts, WP_Query moves every sticky post to the top of page 1, so they are on screen already:
 * they are taken out of page N. The top of the list itself must not change between N - 1 and N
 * pages either. It does when a sticky post WP_Query found in the results comes before one it
 * fetched separately in the one order but not in the other (a sort other than by date, or a
 * sticky post that a filter leaves out). Then posts() returns null and the block renders all
 * pages, as without this request.
 */
final class Only_Page {

	/**
	 * The query var that marks the block's query, for the_posts().
	 */
	private const QUERY_VAR = 'jcore_dynamic_archive_only_page';

	/**
	 * Whether the_posts() saw the block's query.
	 *
	 * @var bool
	 */
	private bool $seen = false;

	/**
	 * Whether page N cannot be appended to the pages before it.
	 *
	 * @var bool
	 */
	private bool $unusable = false;

	/**
	 * How many posts the full list shows before page N.
	 *
	 * @var int
	 */
	private int $offset = 0;

	/**
	 * Creates the fetch of one page.
	 *
	 * @param Rendering_Engine $engine The engine that fetches the posts.
	 * @param int              $page   The page, 2 or more.
	 */
	public function __construct(
		private readonly Rendering_Engine $engine,
		private readonly int $page,
	) {
	}

	/**
	 * Fetches the page.
	 *
	 * @param array $args The block's args for the page (`paged` set, the page size as per page),
	 *                    after the `jcore_dynamic_archive_args` filter.
	 *
	 * @return Post_Result|null The posts, or null when the page cannot be appended: render the
	 *                          full list instead.
	 */
	public function posts( array $args ): ?Post_Result {
		if ( (int) ( $args['posts_per_page'] ?? 0 ) <= 0 || ! empty( $args['offset'] ) || ! empty( $args['nopaging'] ) ) {
			return null;
		}

		$args[ self::QUERY_VAR ] = $this->page;
		add_filter( 'the_posts', array( $this, 'the_posts' ), PHP_INT_MAX, 2 );
		try {
			$result = $this->engine->posts( $args );
		} finally {
			remove_filter( 'the_posts', array( $this, 'the_posts' ), PHP_INT_MAX );
		}

		// Unseen: the filters were suppressed, so sticky posts could not be taken out. Empty: the
		// page would show the "No posts found" text under the posts already shown.
		if ( ! $this->seen || $this->unusable || array() === $result->to_array() ) {
			return null;
		}

		return $result;
	}

	/**
	 * How many posts the full list shows before page N: the page's first post is number offset
	 * + 1 (the `nr` of its tease). Known once posts() returned a result.
	 *
	 * @return int
	 */
	public function offset(): int {
		return $this->offset;
	}

	/**
	 * Takes the sticky posts WP_Query puts on page 1 out of page N. Hooked on `the_posts` while
	 * posts() runs.
	 *
	 * @param mixed $posts The posts.
	 * @param mixed $query The query.
	 *
	 * @return mixed
	 */
	public function the_posts( mixed $posts, mixed $query ): mixed {
		if ( ! $query instanceof \WP_Query || $this->page !== (int) $query->get( self::QUERY_VAR ) || ! is_array( $posts ) ) {
			return $posts;
		}
		$this->seen = true;

		$per_page     = (int) $query->get( 'posts_per_page' );
		$this->offset = ( $this->page - 1 ) * $per_page;

		$stickies = self::moved_stickies( $query );
		if ( array() === $stickies ) {
			return $posts;
		}

		[ $before, $found_before ] = self::sticky_order( $query, $stickies, ( $this->page - 1 ) * $per_page );
		[ $after ]                 = self::sticky_order( $query, $stickies, $this->page * $per_page );
		if ( $before !== $after ) {
			$this->unusable = true;
			return $posts;
		}
		// The sticky posts on top, then the other posts of pages 1 to N - 1.
		$this->offset += count( $before ) - $found_before;

		return array_values(
			array_filter(
				$posts,
				static fn( $post ) => ! in_array( (int) ( is_object( $post ) ? $post->ID : $post ), $stickies, true )
			)
		);
	}

	/**
	 * The sticky posts WP_Query moves to the top of page 1 of this query, as it decides it in
	 * WP_Query::get_posts(): on a home query (one that is not singular, an archive or a search)
	 * that does not ignore sticky posts, every sticky post the query does not exclude.
	 *
	 * @param \WP_Query $query The query.
	 *
	 * @return int[] Post ids; empty when WP_Query moves none.
	 */
	private static function moved_stickies( \WP_Query $query ): array {
		$stickies = get_option( 'sticky_posts' );
		if ( ! $query->is_home || $query->get( 'ignore_sticky_posts' ) || ! is_array( $stickies ) || array() === $stickies ) {
			return array();
		}
		$excluded = $query->get( 'post__not_in' );

		return array_values( array_diff( array_map( 'intval', $stickies ), is_array( $excluded ) ? array_map( 'intval', $excluded ) : array() ) );
	}

	/**
	 * The order of the sticky posts at the top of the list of the first `$window` posts, as
	 * WP_Query builds it: the sticky posts it found in the results, in their order, then the
	 * others of the post type, newest first.
	 *
	 * @param \WP_Query $query    The query of page N.
	 * @param int[]     $stickies The sticky posts WP_Query moves.
	 * @param int       $window   The number of posts in the list.
	 *
	 * @return array{0: int[], 1: int} The sticky posts in order, and how many of them are among
	 *                                  the first `$window` posts.
	 */
	private static function sticky_order( \WP_Query $query, array $stickies, int $window ): array {
		$args = array_merge(
			$query->query,
			array(
				'fields'              => 'ids',
				'paged'               => 1,
				'posts_per_page'      => $window,
				'no_found_rows'       => true,
				'ignore_sticky_posts' => true,
			)
		);
		unset( $args[ self::QUERY_VAR ] );
		$found = array_values( array_intersect( array_map( 'intval', ( new \WP_Query( $args ) )->posts ), $stickies ) );
		$count = count( $found );

		$rest = array_values( array_diff( $stickies, $found ) );
		if ( array() !== $rest ) {
			$others = get_posts(
				array(
					'post__in'         => $rest,
					'post_type'        => $query->get( 'post_type' ),
					'post_status'      => 'publish',
					'posts_per_page'   => count( $rest ),
					'fields'           => 'ids',
					'suppress_filters' => $query->get( 'suppress_filters' ),
				)
			);
			$found  = array_merge( $found, array_map( 'intval', $others ) );
		}

		return array( $found, $count );
	}
}
