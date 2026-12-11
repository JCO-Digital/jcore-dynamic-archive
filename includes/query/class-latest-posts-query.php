<?php
/**
 * The WP_Query args of a Latest Posts block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Filters\Taxonomy_Source;
use Jcore\DynamicArchive\Request\Page_Context;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds the WP_Query args of a Latest Posts block: the newest posts of the chosen post types
 * and terms, the archive's own query (inherit), or posts related to the current post (sharing
 * a term with it), optionally backfilled with other recent posts.
 */
final class Latest_Posts_Query {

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
	 * The query args, before the `jcore_latest_posts_args` filter.
	 *
	 * @return array
	 */
	public function args(): array {
		$attributes = $this->attributes;

		if ( $attributes['related'] ) {
			$args = array(
				'post_type'      => get_post_type( $this->page->post_id() ),
				'posts_per_page' => Arrays::get( $attributes, array( 'postsPerPage' ), 6 ),
				'order'          => Arrays::get( $attributes, array( 'order' ), 'desc' ),
				'orderby'        => Arrays::get( $attributes, array( 'orderBy' ), 'date' ),
				'post__not_in'   => array( $this->page->post_id() ), // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- One id, the post the related posts are for.
			);
		} elseif ( $attributes['inherit'] ?? false ) {
			$inherited = $this->page->inherited_query_args();
			$args      = array(
				'posts_per_page' => Arrays::get( $attributes, array( 'postsPerPage' ), 6 ),
				'order'          => strtoupper( Arrays::get( $attributes, array( 'order' ), 'desc' ) ),
				'orderby'        => Arrays::get( $attributes, array( 'orderBy' ), 'date' ),
			);
			$args      = Inherited_Query::merge_into_latest( $args, $inherited );
		} else {
			$args = array(
				'post_type'      => Arrays::get( $attributes, array( 'postTypes' ), array() ),
				'posts_per_page' => Arrays::get( $attributes, array( 'postsPerPage' ), 6 ),
				'order'          => Arrays::get( $attributes, array( 'order' ), 'desc' ),
				'orderby'        => Arrays::get( $attributes, array( 'orderBy' ), 'date' ),
			);
		}

		$taxonomies_filter = Arrays::get( $attributes, array( 'selectedTaxonomies' ), array() );
		if ( ! empty( $taxonomies_filter ) && ! $attributes['related'] ) {
			$args['tax_query'] = $args['tax_query'] ?? array(); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- The terms the block is set to list.
			foreach ( $taxonomies_filter as $slug => $terms ) {
				if ( empty( $terms ) || ! Taxonomy_Source::is_allowed( $slug, $attributes, true ) ) {
					continue;
				}
				$args['tax_query'][] = array(
					'taxonomy'         => $slug,
					'field'            => 'id',
					'terms'            => $terms,
					'include_children' => true,
				);
			}
			if ( empty( $args['tax_query'] ) ) {
				unset( $args['tax_query'] );
			}
		} elseif ( $attributes['related'] ) {
			// Related: posts that share a term with the current post, in any public taxonomy.
			$existing_taxonomies = get_object_taxonomies( get_post_type( $this->page->post_id() ), 'objects' );
			foreach ( $existing_taxonomies as $taxo ) {
				if ( ! $taxo->public || ! $taxo->publicly_queryable ) {
					continue;
				}
				$current_terms = get_the_terms( $this->page->post_id(), $taxo->name );
				if ( empty( $current_terms ) || is_wp_error( $current_terms ) ) {
					continue;
				}
				if ( ! isset( $args['tax_query'] ) ) {
					$args['tax_query'] = array(); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- Related posts are the ones that share a term with the post.
				}
				$args['tax_query'][] = array(
					'taxonomy'         => $taxo->name,
					'field'            => 'id',
					'terms'            => wp_list_pluck( $current_terms, 'term_id' ),
					'include_children' => true,
				);
			}
		}

		if ( isset( $attributes['sticky'] ) ) {
			$args_to_add = Sticky::args( $attributes['sticky'] );
			$args        = array_merge( $args, $args_to_add );
			if ( $attributes['related'] && isset( $args_to_add['post__not_in'] ) ) {
				$args['post__not_in'] = array_merge( $args['post__not_in'], $args_to_add['post__not_in'] ); // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- The post itself and the sticky posts.
			}
		}

		return $args;
	}

	/**
	 * Args that fill the slots the related posts left empty with other recent posts, before the
	 * `jcore_latest_posts_args` filter. Null when the block does not backfill or no slot is left.
	 *
	 * @param array $args        The related posts query args, after the filter.
	 * @param array $found_posts The related posts found.
	 *
	 * @return array|null
	 */
	public function backfill_args( array $args, array $found_posts ): ?array {
		if ( ! ( $this->attributes['related'] && ( $this->attributes['backfill'] ?? false ) ) ) {
			return null;
		}

		$related_post_ids = array_map(
			static fn( mixed $post ) => (int) $post->ID,
			$found_posts
		);
		$remaining_posts  = max( 0, (int) Arrays::get( $this->attributes, array( 'postsPerPage' ), 6 ) - count( $related_post_ids ) );

		if ( $remaining_posts <= 0 ) {
			return null;
		}

		$fallback_args = $args;
		unset( $fallback_args['tax_query'] );

		$fallback_args['posts_per_page'] = $remaining_posts;
		$fallback_args['post__not_in']   = array_values( // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- The posts already listed: at most the block's post count plus the sticky posts.
			array_unique(
				array_merge(
					$args['post__not_in'] ?? array(),
					$related_post_ids
				)
			)
		);

		return $fallback_args;
	}
}
