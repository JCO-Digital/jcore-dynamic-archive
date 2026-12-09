<?php
/**
 * The WP_Query args of a Dynamic Archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Request\Page_Context;
use Jcore\DynamicArchive\Request\Param_Names;
use Jcore\DynamicArchive\Request\Request_State;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds the WP_Query args of a Dynamic Archive block from its attributes, the visitor's request
 * and the page it renders on, in steps:
 *
 * 1. base(): post type, page size, the current post left out, the inherited query merged in,
 *    child posts and sticky posts;
 * 2. apply_request(): page, sort, language, search, taxonomy filters and taxonomy sorting;
 * 3. args(): both, through the `jcore_dynamic_archive_args` filter.
 *
 * It reads no globals: the request and the page come from Request_State and Page_Context.
 */
final class Archive_Query {

	/**
	 * Creates the query of one block.
	 *
	 * @param Block_Config       $config  The block attributes.
	 * @param Page_Context       $page    The page the block renders on.
	 * @param Request_State|null $request The visitor's request, or null to read it from the query
	 *                                    string with the block's own parameter names.
	 */
	public function __construct(
		private readonly Block_Config $config,
		private readonly Page_Context $page,
		private readonly ?Request_State $request = null,
	) {
	}

	/**
	 * The block attributes the query was created with.
	 *
	 * @return Block_Config
	 */
	public function config(): Block_Config {
		return $this->config;
	}

	/**
	 * The page the query runs on.
	 *
	 * @return Page_Context
	 */
	public function page(): Page_Context {
		return $this->page;
	}

	/**
	 * The visitor's request, read with the parameter names of the given attributes (which carry
	 * the post type an inheriting block ended up with).
	 *
	 * @param Block_Config $config The attributes after base().
	 *
	 * @return Request_State
	 */
	public function request( Block_Config $config ): Request_State {
		return $this->request ?? Request_State::from_query( new Param_Names( $config->attributes() ) );
	}

	/**
	 * Builds the base args, before the visitor's request is applied.
	 *
	 * @return array{0: Block_Config, 1: array} The attributes with the post type that applies
	 *                                          (an inheriting block takes the archive's), and the args.
	 */
	public function base(): array {
		$attributes = Block_Config::normalize( $this->config->attributes() );

		$block_per_page = $attributes['perPage'] ?? get_option( 'posts_per_page', 10 );
		$args           = array(
			'post_type'      => $attributes['postType'],
			'posts_per_page' => $block_per_page,
			'post_status'    => 'publish',
		);

		if ( $this->page->is_singular() ) {
			$args['post__not_in'] = array( $this->page->post_id() );
		}

		if ( ! empty( $attributes['inherit'] ) ) {
			[ $attributes, $args ] = Inherited_Query::merge_into_archive( $attributes, $args, $this->page->inherited_query_args() );
		}

		$selected_post_type = get_post_type_object( $attributes['postType'] );
		if ( ! $selected_post_type ) {
			$selected_post_type = get_post_type_object( 'post' );
		}

		if ( $selected_post_type->hierarchical && ( $attributes['hideChildren'] ?? false ) === true ) {
			$args['post_parent'] = 0;
		}

		if ( isset( $attributes['sticky'] ) || ( ! empty( $attributes['inherit'] ) && apply_filters( 'jcore_dynamic_archive_inherit_sticky', false ) ) ) {
			$args = array_merge( $args, Sticky::args( $attributes['sticky'] ?? 'include' ) );
		}

		return array( Block_Config::wrap( $attributes ), $args );
	}

	/**
	 * Applies the visitor's request: page, sort, language, search and filters.
	 *
	 * @param array        $args          The base args.
	 * @param Block_Config $config        The attributes after base().
	 * @param string|null  $skip_taxonomy A taxonomy whose filter is left out (to find its facets).
	 *
	 * @return array
	 */
	public function apply_request( array $args, Block_Config $config, ?string $skip_taxonomy = null ): array {
		$attributes = $config->attributes();
		$request    = $this->request( $config );

		if ( ( $attributes['showPagination'] ?? false ) && ! ( $attributes['infiniteScroll'] ?? false ) ) {
			$args['paged'] = $this->current_page( $config );
		} elseif ( ( $attributes['showPagination'] ?? false ) && ( $attributes['infiniteScroll'] ?? false ) ) {
			// "Load more" queries every page up to the current one.
			$args['posts_per_page'] *= $this->current_page( $config );
		}

		$args = Sorting::apply( $args, $attributes, $request );

		// Load all posts regardless of language.
		if ( $attributes['showAllLanguages'] ) {
			$args['lang'] = '';
		}

		if ( $attributes['search'] ) {
			$search = $request->search();
			if ( $search ) {
				$args['s']          = $search;
				$args['relevanssi'] = true;
			}
		}

		$args = $this->apply_taxonomy_filters( $args, $config, $skip_taxonomy );

		return self::apply_taxonomy_sorting( $args, $attributes );
	}

	/**
	 * Adds a tax_query for every active taxonomy filter, or for the forced terms when no filter
	 * is active.
	 *
	 * @param array        $args          The query args.
	 * @param Block_Config $config        The attributes after base().
	 * @param string|null  $skip_taxonomy A taxonomy whose filter is left out (to find its facets).
	 *
	 * @return array
	 */
	public function apply_taxonomy_filters( array $args, Block_Config $config, ?string $skip_taxonomy = null ): array {
		$attributes  = $config->attributes();
		$all_filters = $this->request( $config )->taxonomy_values();

		foreach ( $config->filters() as $filter ) {
			$taxonomy = $filter->key;
			if ( $taxonomy === $skip_taxonomy ) {
				continue;
			}
			$active_filters = Arrays::get( $all_filters, array( $taxonomy ), array() );
			if ( empty( $active_filters ) ) {
				continue;
			}
			if ( ! is_array( $active_filters ) ) {
				$active_filters = array( $active_filters );
			}
			if ( $config->taxonomy_field_type() === 'slug' ) {
				foreach ( $active_filters as $key => $slug ) {
					$term = get_term_by( 'slug', $slug, $taxonomy );
					if ( $term ) {
						$active_filters[ $key ] = $term->term_id;
					}
				}
			}
			$active_filters   = array_map( 'absint', $active_filters );
			$has_active_child = array_filter(
				$active_filters,
				static function ( $term_id ) use ( $taxonomy ) {
					$term = get_term( $term_id, $taxonomy );
					// A value that names no term of this taxonomy gives null or a WP_Error, not a child.
					return $term instanceof \WP_Term && $term->parent > 0;
				}
			);

			if ( $attributes['showAllLanguages'] && function_exists( 'pll_get_term_translations' ) ) {
				$new_filters = array();
				foreach ( $active_filters as $term_id ) {
					$translations = pll_get_term_translations( $term_id );
					if ( is_array( $translations ) ) {
						foreach ( $translations as $translation ) {
							$new_filters[] = $translation;
						}
					}
				}
				$active_filters = array_unique( array_merge( $active_filters, $new_filters ) );
			}

			$tax_query = array(
				'taxonomy'         => $taxonomy,
				'field'            => 'id',
				'terms'            => $active_filters,
				// A selected child narrows to that child; a selected parent includes its children.
				'include_children' => count( $has_active_child ) === 0,
			);

			if ( count( $active_filters ) > 1 ) {
				$tax_query['operator'] = 'IN';
			}

			$args['tax_query'][] = $tax_query;
		}

		// Forced terms only apply while no filter is active.
		if ( empty( $args['tax_query'] ) ) {
			$forced_terms = Arrays::get( $attributes, array( 'forcedCategories' ), array() );
			if ( ! is_array( $forced_terms ) || $attributes['inherit'] ) {
				$forced_terms = array();
			}
			if ( ! empty( $forced_terms ) ) {
				foreach ( $forced_terms as $taxonomy => $term ) {
					$term = array_map( 'absint', $term );
					if ( empty( $term ) ) {
						continue;
					}
					$args['tax_query'][] = array(
						'taxonomy'         => $taxonomy,
						'field'            => 'id',
						'terms'            => $term,
						'operator'         => 'IN',
						'include_children' => true,
					);
				}
				$args['tax_query']['relation'] = apply_filters( 'jcore_dynamic_archive_tax_query_relation', 'OR', $args, $attributes, $all_filters );
			}
		}

		/**
		 * Filters the tax query for the dynamic archive block. (Includes the active filters)
		 *
		 * @param array $args        The tax query args.
		 * @param array $attributes  The attributes of the dynamic archive block.
		 * @param array $all_filters All currently active filters (Ids).
		 */
		return apply_filters( 'jcore_dynamic_archive_tax_query', $args, $attributes, $all_filters );
	}

	/**
	 * Runs the taxonomy sorting filter when the args sort by taxonomy (see Taxonomy_Order).
	 *
	 * @param array $args       The query args.
	 * @param array $attributes The block attributes.
	 *
	 * @return array
	 */
	public static function apply_taxonomy_sorting( array $args, array $attributes ): array {
		if ( ! isset( $args['jcore_dynamic_archive_sort_taxonomy'] ) ) {
			return $args;
		}

		/**
		 * Filters the arguments for taxonomy sorting.
		 *
		 * @param array $args       The arguments to handle.
		 * @param array $attributes The attributes of the dynamic archive block.
		 */
		return apply_filters( 'jcore_dynamic_archive_handle_taxonomy_sorting', $args, $attributes );
	}

	/**
	 * Builds the full args: base(), apply_request() and the `jcore_dynamic_archive_args` filter.
	 *
	 * @param string|null $skip_taxonomy A taxonomy whose filter is left out (to find its facets).
	 *
	 * @return array{0: Block_Config, 1: array} The attributes after base(), and the args.
	 */
	public function build( ?string $skip_taxonomy = null ): array {
		[ $config, $base_args ] = $this->base();
		$args                   = $this->apply_request( $base_args, $config, $skip_taxonomy );

		/**
		 * Filters the dynamic archive args for the dynamic archive block.
		 *
		 * @param array $args       The dynamic archive args.
		 * @param array $attributes The attributes of the dynamic archive block.
		 */
		$args = apply_filters( 'jcore_dynamic_archive_args', $args, $config->attributes() );

		return array( $config, $args );
	}

	/**
	 * The full args, see build().
	 *
	 * @param string|null $skip_taxonomy A taxonomy whose filter is left out (to find its facets).
	 *
	 * @return array
	 */
	public function args( ?string $skip_taxonomy = null ): array {
		return $this->build( $skip_taxonomy )[1];
	}

	/**
	 * The current page, at least 1, and with "load more" at most the
	 * `jcore_dynamic_archive_infinite_scroll_max_pages` limit (each page there multiplies the
	 * number of posts loaded).
	 *
	 * @param Block_Config $config The attributes after base().
	 *
	 * @return int
	 */
	public function current_page( Block_Config $config ): int {
		$attributes = $config->attributes();
		$page       = $this->request( $config )->page();

		if ( $attributes['infiniteScroll'] ?? false ) {
			/**
			 * Filters the maximum page number reachable with infinite scroll ("load more").
			 *
			 * @param int   $max_pages  The maximum page number.
			 * @param array $attributes The block attributes.
			 */
			$max_pages = max( 1, (int) apply_filters( 'jcore_dynamic_archive_infinite_scroll_max_pages', 50, $attributes ) );
			$page      = min( $page, $max_pages );
		}

		return $page;
	}
}
