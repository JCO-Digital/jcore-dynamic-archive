<?php
/**
 * Sticky post handling.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Turns the `sticky` block attribute into query args.
 *
 * `include` adds nothing, so WP_Query puts sticky posts on top of page 1 as it always does
 * (on top of the page size, and again on their own place in later pages).
 */
final class Sticky {

	/**
	 * Query args for a sticky mode.
	 *
	 * @param mixed $mode `include`, `exclude` or `only`.
	 *
	 * @return array Args to merge over the query args.
	 */
	public static function args( mixed $mode ): array {
		return match ( $mode ) {
			'exclude' => array(
				'post__not_in' => get_option( 'sticky_posts' ), // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- The block's exclude sticky posts setting; the list is the site's sticky posts.
			),
			// ignore_sticky_posts only saves WP_Query the work of moving them to the top again.
			'only'    => array(
				'post__in'            => get_option( 'sticky_posts' ),
				'ignore_sticky_posts' => true,
			),
			default   => array(),
		};
	}
}
