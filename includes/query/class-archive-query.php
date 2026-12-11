<?php
/**
 * The WP_Query args of a Dynamic Archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Query;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Filters\Taxonomy_Source;
use Jcore\DynamicArchive\Registry;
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
	 * @param Block_Config       $config   The block attributes.
	 * @param Page_Context       $page     The page the block renders on.
	 * @param Request_State|null $request  The visitor's request, or null to read it from the query
	 *                                     string with the block's own parameter names.
	 * @param Registry|null      $registry The filter sources, or null for the plugin's registry.
	 */
	public function __construct(
		private readonly Block_Config $config,
		private readonly Page_Context $page,
		private readonly ?Request_State $request = null,
		private readonly ?Registry $registry = null,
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
			$args['post__not_in'] = array( $this->page->post_id() ); // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- One id, the post the block is on; leaving it out after the query would break the paging.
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
	 * @param bool|null    $only_page     With "load more": query the current page alone (true) or
	 *                                    every page up to it (false). Null asks only_page().
	 *
	 * @return array
	 */
	public function apply_request( array $args, Block_Config $config, ?string $skip_taxonomy = null, ?bool $only_page = null ): array {
		$attributes = $config->attributes();
		$request    = $this->request( $config );

		if ( ( $attributes['showPagination'] ?? false ) && ! ( $attributes['infiniteScroll'] ?? false ) ) {
			$args['paged'] = $this->current_page( $config );
		} elseif ( ( $attributes['showPagination'] ?? false ) && ( $attributes['infiniteScroll'] ?? false ) ) {
			if ( $only_page ?? $this->only_page( $config ) ) {
				// The client appends this page to the ones it shows.
				$args['paged'] = $this->current_page( $config );
			} else {
				// "Load more" queries every page up to the current one.
				$args['posts_per_page'] *= $this->current_page( $config );
			}
		}

		$args = Sorting::apply( $args, $attributes, $request, $this->registry?->sort() );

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
	 * Lets the source of every active filter narrow the args (a tax_query for a taxonomy filter),
	 * or adds a tax_query for the forced terms when no filter is active.
	 *
	 * @param array        $args          The query args.
	 * @param Block_Config $config        The attributes after base().
	 * @param string|null  $skip_taxonomy A filter id (a taxonomy) whose filter is left out (to find its facets).
	 *
	 * @return array
	 */
	public function apply_taxonomy_filters( array $args, Block_Config $config, ?string $skip_taxonomy = null ): array {
		$attributes  = $config->attributes();
		$request     = $this->request( $config );
		$all_filters = $request->taxonomy_values();
		$values      = array( 'taxonomy' => $all_filters );
		$sources     = ( $this->registry ?? Registry::instance() )->filter_sources();

		foreach ( $config->filters() as $filter ) {
			if ( $filter->id() === $skip_taxonomy ) {
				continue;
			}
			$source = $sources->get( $filter->source );
			if ( null === $source ) {
				continue;
			}
			if ( ! array_key_exists( $filter->param, $values ) ) {
				$values[ $filter->param ] = $request->values( $filter->param );
			}
			$active = $source->sanitize( Arrays::get( $values[ $filter->param ], array( $filter->id() ), array() ), $filter );
			if ( empty( $active ) ) {
				continue;
			}
			$args = $source->apply( $args, $active, $filter, $config );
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
					if ( empty( $term ) || ! Taxonomy_Source::is_allowed( $taxonomy, $attributes, true ) ) {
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
	 * Whether this render is of the current page's posts only, for the client to append to the
	 * pages it already shows: the request asks for it (`-archive-only-page=1`), the block uses
	 * "load more", and the page is past the first and not capped (a capped page is not the page
	 * the client asked for). Everything else in the block renders as for the full page.
	 *
	 * @param Block_Config $config The attributes after base().
	 *
	 * @return bool
	 */
	public function only_page( Block_Config $config ): bool {
		$attributes = $config->attributes();
		if ( ! ( $attributes['showPagination'] ?? false ) || ! ( $attributes['infiniteScroll'] ?? false ) ) {
			return false;
		}
		$request = $this->request( $config );
		if ( ! $request->only_page() ) {
			return false;
		}
		$page = $this->current_page( $config );

		return $page > 1 && $page === $request->page();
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
