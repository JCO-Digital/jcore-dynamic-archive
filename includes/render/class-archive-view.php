<?php
/**
 * The Dynamic Archive block view.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

use Jcore\DynamicArchive\Arrays;
use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Filters\Facets;
use Jcore\DynamicArchive\Query\Archive_Query;
use Jcore\DynamicArchive\Query\Sorting;
use Jcore\DynamicArchive\Query\Stable_Order;
use Jcore\DynamicArchive\Registry;
use Jcore\DynamicArchive\Request\Page_Context;
use Jcore\DynamicArchive\Request\Param_Names;
use Jcore\DynamicArchive\Request\Request_State;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Renders the Dynamic Archive block: runs its query, builds the template context and the
 * Interactivity API context, and renders `dynamic-archive/archive.twig`.
 */
final class Archive_View {

	/**
	 * The block name.
	 */
	public const BLOCK_NAME = 'jcore/dynamic-archive';

	/**
	 * The template.
	 */
	public const TEMPLATE = 'dynamic-archive/archive.twig';

	/**
	 * The Interactivity API store namespace.
	 */
	public const STORE = 'jcore/dynamic-archive';

	/**
	 * Creates the view of one block.
	 *
	 * @param Rendering_Engine   $engine  The engine that fetches posts and renders templates.
	 * @param Block_Config       $config  The block attributes.
	 * @param Page_Context       $page    The page the block renders on.
	 * @param Request_State|null $request The visitor's request, or null to read the query string.
	 * @param mixed              $block   The WP_Block being rendered (the template's `block`).
	 */
	public function __construct(
		private readonly Rendering_Engine $engine,
		private readonly Block_Config $config,
		private readonly Page_Context $page,
		private readonly ?Request_State $request = null,
		private readonly mixed $block = null,
	) {
	}

	/**
	 * Renders the block on the front end, from its render.php.
	 *
	 * @param array $attributes The block attributes.
	 * @param mixed $block      The WP_Block being rendered.
	 *
	 * @return string
	 */
	public static function render_block( array $attributes, mixed $block ): string {
		return ( new self(
			Engine::for_block( self::BLOCK_NAME ),
			Block_Config::from_attributes( $attributes ),
			Page_Context::from_main_query(),
			null,
			$block
		) )->render();
	}

	/**
	 * Renders the block.
	 *
	 * @return string The HTML, with Interactivity API directives processed.
	 */
	public function render(): string {
		// Without its engine (Timber, by default) the block cannot render: show nothing rather
		// than fail the page. The editor preview says why.
		if ( ! $this->engine->available() ) {
			return '';
		}

		// First, before any query: the engine's context may set up the global post.
		$context          = $this->engine->context();
		$context['block'] = $this->block;

		$current_url = $this->page->current_url();
		$parsed_url  = wp_parse_url( $current_url, PHP_URL_PATH );
		if ( false === $parsed_url ) {
			$parsed_url = $current_url;
		}
		$context['current_path'] = $parsed_url;

		$context['block_wrapper_attributes'] = $this->engine->block_wrapper_attributes();

		$query                  = new Archive_Query( $this->config, $this->page, $this->request );
		[ $config, $base_args ] = $query->base();
		$attributes             = $config->attributes();

		$block_per_page = $attributes['perPage'] ?? get_option( 'posts_per_page', 10 );

		$current_page = $query->current_page( $config );
		$only_page    = $query->only_page( $config );

		$page_only = $only_page ? new Only_Page( $this->engine, $current_page ) : null;
		$result    = $page_only?->posts( self::args( $query, $base_args, $config, true ) );
		// The number of posts before the first one rendered, so `nr` continues the full list.
		$context['posts_offset'] = null === $result ? 0 : $page_only->offset();
		if ( null === $result ) {
			// Every page up to the current one, also when the client asked for the current page
			// alone and it cannot be appended: the response then carries no only-page marker.
			$only_page = false;
			$result    = $this->engine->posts( self::args( $query, $base_args, $config, false ) );
		}

		$names      = new Param_Names( $attributes );
		$request    = $query->request( $config );
		$pagination = new Pagination( $this->page, $names );

		$context['current_page'] = $current_page;

		$total_pages = absint( ceil( $result->found / $block_per_page ) );
		if ( ( $attributes['showPagination'] ?? false ) && ! ( $attributes['infiniteScroll'] ?? false ) ) {
			foreach ( $pagination->numbered( $current_page, $total_pages ) as $key => $value ) {
				$context[ $key ] = $value;
			}
		}
		if ( ( $attributes['showPagination'] ?? false ) && ( $attributes['infiniteScroll'] ?? false ) ) {
			foreach ( $pagination->load_more( $current_page, $total_pages ) as $key => $value ) {
				$context[ $key ] = $value;
			}
		}

		$context['posts'] = $result->items;

		$context['taxonomies_filter'] = ( new Facets( $query ) )->options( $config );
		$context['sort_options']      = Sorting::options( $attributes, $request );

		// The partial of each registered filter control, for filter-content.twig.
		$context['filter_control_templates'] = Registry::instance()->controls()->templates();

		$taxonomy_key = $names->name( 'taxonomy' );
		$sort_key     = $names->name( 'sort' );

		$context['sort_param_name'] = $sort_key;

		$interactivity_context = array(
			'currentPage'      => $current_page,
			'isInfiniteScroll' => $attributes['infiniteScroll'] ?? false,
			'showAllLanguages' => $attributes['showAllLanguages'] ?? false,
			'filters'          => array(
				$taxonomy_key => $request->taxonomy_values( $taxonomy_key ),
				$sort_key     => $request->sort( $sort_key ),
			) + self::other_filter_values( $config, $context['taxonomies_filter'], $names, $request ),
			'currentSort'      => $request->sort( $sort_key ),
			'terms'            => self::client_terms( $context['taxonomies_filter'], $attributes ),
			'blockId'          => $attributes['instanceId'],
			'searchTerm'       => $request->search(),
			// This block's own URL parameter prefix. state.prefix below is shared by every block on the page.
			'paramPrefix'      => $names->name( '' ),
		);
		/**
		 * Filters the interactivity context for the dynamic archive block.
		 *
		 * @param array $interactivity_context The interactivity context.
		 * @param array $attributes            The attributes of the dynamic archive block.
		 */
		$interactivity_context = apply_filters( 'jcore_dynamic_archive_interactivity_context', $interactivity_context, $attributes );

		// Possibly set the Global state.
		wp_interactivity_state(
			self::STORE,
			apply_filters(
				'jcore_dynamic_archive_interactivity_state',
				array(
					'prefix' => $names->name( '' ),
				)
			)
		);

		// The modes of registered controls the front end does not know by itself.
		$control_modes = Registry::instance()->controls()->custom_modes( self::used_controls( $context['taxonomies_filter'] ) );
		if ( ! empty( $control_modes ) ) {
			wp_interactivity_state( self::STORE, array( 'controlModes' => $control_modes ) );
		}

		$context['interactivity_context_attribute'] = wp_interactivity_data_wp_context( $interactivity_context, self::STORE );

		$context['attributes']          = $attributes;
		$context['taxonomy_field_type'] = $config->taxonomy_field_type();

		// The rendered template may come from the object cache (see Output_Cache). A render
		// of one "load more" page alone has its own entry: its posts and posts_offset differ.
		$html = wp_interactivity_process_directives(
			Output_Cache::remember(
				self::TEMPLATE,
				$context,
				$attributes,
				fn() => $this->engine->render( self::TEMPLATE, $context )
			)
		);
		if ( $only_page ) {
			$html .= self::only_page_marker( (string) $attributes['instanceId'], $current_page );
		}

		return $html;
	}

	/**
	 * The query args of the block, through the `jcore_dynamic_archive_args` filter.
	 *
	 * A "load more" block shows the result of several queries as one list, so its queries end
	 * their order with the post id (see Stable_Order). The mark is set after the filter: the
	 * args a theme sees there are the same as before.
	 *
	 * @param Archive_Query $query     The block's query.
	 * @param array         $base_args The args from Archive_Query::base().
	 * @param Block_Config  $config    The attributes after base().
	 * @param bool          $only_page With "load more": the current page alone, or every page up
	 *                                 to it.
	 *
	 * @return array
	 */
	private static function args( Archive_Query $query, array $base_args, Block_Config $config, bool $only_page ): array {
		/**
		 * Filters the dynamic archive args for the dynamic archive block.
		 *
		 * @param array $args       The dynamic archive args.
		 * @param array $attributes The attributes of the dynamic archive block.
		 */
		$args       = apply_filters( 'jcore_dynamic_archive_args', $query->apply_request( $base_args, $config, null, $only_page ), $config->attributes() );
		$attributes = $config->attributes();
		if ( is_array( $args ) && ( $attributes['showPagination'] ?? false ) && ( $attributes['infiniteScroll'] ?? false ) ) {
			$args[ Stable_Order::QUERY_VAR ] = true;
		}

		return $args;
	}

	/**
	 * Tells the front end that this response holds the posts of one "load more" page only, to be
	 * appended to the pages it shows (`-archive-only-page=1`). Printed after the block, outside
	 * every template, so an overridden `archive.twig` cannot leave it out; the front end removes
	 * it before the router sees the page. Without it, the response is the full list.
	 *
	 * @param string $instance_id The block's instance id.
	 * @param int    $page        The page whose posts the response holds.
	 *
	 * @return string
	 */
	private static function only_page_marker( string $instance_id, int $page ): string {
		return sprintf(
			'<template data-jcore-dynamic-archive-only-page="%s" data-page="%d"></template>',
			esc_attr( $instance_id ),
			$page
		);
	}

	/**
	 * The values of filters kept in other URL parameters than `taxonomy`, for the context's
	 * `filters`.
	 *
	 * A configured filter (an entry of the `filters` attribute) contributes its values as its
	 * source sanitized them, and only while its options are shown, so a filter id the block does
	 * not have, or a value of the wrong shape, never reaches the context and from there the next
	 * URL. Entries that name a `param` but have no configured filter (added through the
	 * `jcore_dynamic_archive_taxonomies_filter` filter) contribute the request values as they are.
	 *
	 * @param Block_Config  $config  The attributes after Archive_Query::base().
	 * @param mixed         $filters The `taxonomies_filter` data.
	 * @param Param_Names   $names   The block's parameter names.
	 * @param Request_State $request The visitor's request.
	 *
	 * @return array Values by full parameter name.
	 */
	private static function other_filter_values( Block_Config $config, mixed $filters, Param_Names $names, Request_State $request ): array {
		$filters = is_array( $filters ) ? $filters : array();
		$sources = Registry::instance()->filter_sources();
		$values  = array();
		foreach ( $config->filters() as $filter ) {
			if ( 'taxonomy' === $filter->param || 'sort' === $filter->param ) {
				continue;
			}
			$name            = $names->name( $filter->param );
			$values[ $name ] = $values[ $name ] ?? array();
			$source          = $sources->get( $filter->source );
			if ( null === $source || ! isset( $filters[ $filter->id() ] ) ) {
				continue;
			}
			$active = $source->sanitize( Arrays::get( $request->values( $filter->param ), array( $filter->id() ), array() ), $filter );
			if ( array() !== $active ) {
				$values[ $name ][ $filter->id() ] = $active;
			}
		}

		foreach ( $filters as $filter ) {
			$param = is_array( $filter ) ? ( $filter['param'] ?? 'taxonomy' ) : 'taxonomy';
			if ( ! is_string( $param ) || 'taxonomy' === $param || 'sort' === $param ) {
				continue;
			}
			$name = $names->name( $param );
			if ( ! isset( $values[ $name ] ) ) {
				$values[ $name ] = $request->values( $param );
			}
		}

		return $values;
	}

	/**
	 * Keys of a `taxonomies_filter` entry the store reads: the URL parameter of a filter source,
	 * whether child terms follow the parent/child rule, and the controls (`state.filterTypes`).
	 */
	private const CLIENT_FILTER_KEYS = array( 'param', 'hierarchical', 'filterType', 'filterTypeChild' );

	/**
	 * Keys of a term the store reads: which value it is, and whether it is a child term.
	 */
	private const CLIENT_TERM_KEYS = array( 'id', 'slug', 'isChild' );

	/**
	 * The filter options as the Interactivity context carries them (`context.terms`).
	 *
	 * The templates receive the full `taxonomies_filter` data. The store reads only a few keys of
	 * it, so by default the context carries only those: with many filter options the full copy
	 * was most of the block's markup (58 KB of 240 KB with 309 options). A theme whose own store
	 * reads more of `context.terms` can ask for the full copy again.
	 *
	 * @param mixed $filters    The `taxonomies_filter` data.
	 * @param array $attributes The block attributes.
	 *
	 * @return mixed
	 */
	private static function client_terms( mixed $filters, array $attributes ): mixed {
		/**
		 * Filters whether the Interactivity context carries the full filter options in `terms`
		 * (every key the templates receive). By default it carries only the keys
		 * the plugin's store reads: per filter `param`, `hierarchical`, `filterType` and
		 * `filterTypeChild`, per term `id`, `slug` and `isChild`.
		 *
		 * @param bool  $full       Whether to send the full options. Default false.
		 * @param array $attributes The attributes of the dynamic archive block.
		 */
		if ( ! is_array( $filters ) || apply_filters( 'jcore_dynamic_archive_full_terms_context', false, $attributes ) ) {
			return $filters;
		}

		foreach ( $filters as $id => $filter ) {
			if ( ! is_array( $filter ) ) {
				continue;
			}
			$slim = array_intersect_key( $filter, array_flip( self::CLIENT_FILTER_KEYS ) );
			if ( isset( $filter['terms'] ) ) {
				$slim['terms'] = is_array( $filter['terms'] )
					? array_map(
						static fn( $term ) => is_array( $term ) ? array_intersect_key( $term, array_flip( self::CLIENT_TERM_KEYS ) ) : $term,
						$filter['terms']
					)
					: $filter['terms'];
			}
			$filters[ $id ] = $slim;
		}

		return $filters;
	}

	/**
	 * The control ids the block's filters use, for their own terms and for child terms.
	 *
	 * @param mixed $filters The `taxonomies_filter` data.
	 *
	 * @return string[]
	 */
	private static function used_controls( mixed $filters ): array {
		$ids = array();
		foreach ( is_array( $filters ) ? $filters : array() as $filter ) {
			if ( ! is_array( $filter ) ) {
				continue;
			}
			$types = array( $filter['filterType'] ?? null, $filter['filterTypeChild'] ?? null );
			foreach ( is_array( $filter['terms'] ?? null ) ? $filter['terms'] : array() as $term ) {
				$types[] = is_array( $term ) ? ( $term['filterType'] ?? null ) : null;
			}
			foreach ( $types as $type ) {
				if ( is_string( $type ) && '' !== $type ) {
					$ids[ $type ] = $type;
				}
			}
		}

		return array_values( $ids );
	}
}
