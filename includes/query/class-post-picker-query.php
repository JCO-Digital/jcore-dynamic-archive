<?php
/**
 * The WP_Query args of a Post Picker block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Request\Page_Context;
use WP_Term;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds the WP_Query args of a Post Picker block: the posts picked by hand, in the picked
 * order, or the posts of one term.
 */
final class Post_Picker_Query {

	/**
	 * Creates the query of one block.
	 *
	 * @param array        $attributes The block attributes, as the render callback receives them.
	 * @param Page_Context $page       The page the block renders on.
	 */
	public function __construct(
		private readonly array $attributes,
		private readonly Page_Context $page,
	) {
	}

	/**
	 * The query args, before the `jcore_post_picker_args` filter. Null when there is nothing to
	 * query: no post picked, or the term or its taxonomy is gone or not public.
	 *
	 * @return array|null
	 */
	public function args(): ?array {
		$attributes = $this->attributes;

		if ( 'term' === Arrays::get( $attributes, array( 'mode' ), 'posts' ) ) {
			$taxonomy = get_taxonomy( (string) Arrays::get( $attributes, array( 'taxonomy' ), '' ) );
			$term     = $taxonomy ? get_term( (int) Arrays::get( $attributes, array( 'termId' ), 0 ), $taxonomy->name ) : null;

			if ( ! ( $taxonomy && $taxonomy->publicly_queryable && $term instanceof WP_Term ) ) {
				return null;
			}

			$args = array(
				'post_type'           => array_values( array_filter( $taxonomy->object_type, 'is_post_type_viewable' ) ),
				'posts_per_page'      => max( 1, (int) Arrays::get( $attributes, array( 'postsPerPage' ), 6 ) ),
				'order'               => 'asc' === Arrays::get( $attributes, array( 'order' ), 'desc' ) ? 'ASC' : 'DESC',
				'orderby'             => 'title' === Arrays::get( $attributes, array( 'orderBy' ), 'date' ) ? 'title' : 'date',
				'ignore_sticky_posts' => true,
				'no_found_rows'       => true,
				'tax_query'           => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- The posts of the picked term are what term mode lists.
					array(
						'taxonomy'         => $taxonomy->name,
						'field'            => 'term_id',
						'terms'            => array( $term->term_id ),
						'include_children' => true,
					),
				),
			);
			// Don't list the post the block is shown on.
			if ( $this->page->is_singular() && $this->page->post_id() ) {
				$args['post__not_in'] = array( $this->page->post_id() ); // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- One id, the post the block is on; leaving it out after the query would list one post too few.
			}

			return $args;
		}

		$post_ids = array_values( array_filter( array_map( 'absint', (array) Arrays::get( $attributes, array( 'postIds' ), array() ) ) ) );

		if ( empty( $post_ids ) ) {
			return null;
		}

		return array(
			'post_type'           => array_values( array_filter( get_post_types(), 'is_post_type_viewable' ) ),
			'post__in'            => $post_ids,
			'orderby'             => 'post__in',
			'posts_per_page'      => count( $post_ids ),
			'ignore_sticky_posts' => true,
			'no_found_rows'       => true,
		);
	}
}
