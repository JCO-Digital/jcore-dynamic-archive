<?php
/**
 * The editor preview route.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Rest;

use Jcore\DynamicArchive\Config\Block_Config;
use Jcore\DynamicArchive\Render\Archive_View;
use Jcore\DynamicArchive\Render\Engine;
use Jcore\DynamicArchive\Render\Latest_Posts_View;
use Jcore\DynamicArchive\Render\Post_Picker_View;
use Jcore\DynamicArchive\Render\Rendering_Engine;
use Jcore\DynamicArchive\Request\Page_Context;
use Jcore\DynamicArchive\Request\Request_State;
use WP_Block;
use WP_Block_Type;
use WP_Block_Type_Registry;
use WP_Error;
use WP_Query;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * `POST jcore-dynamic-archive/v1/preview`: renders one of the plugin's blocks for the editor, with
 * a filter state and a page the request names instead of the query string and the main query.
 *
 * The block renders through render_block(), the same path as on the front end (block supports,
 * the `render_block` filters, the Interactivity API), and the block's view class runs with
 * Request_State::from_array() and Page_Context::from_array(). Every hook the front end runs,
 * runs here too, with the same arguments.
 *
 * The preview shows what a visitor who is not logged in would see on the front end: queries
 * that do not ask for a post status get published posts only (WP_Query would add the private
 * posts the user can read), and password protected posts render as protected. The inputs are
 * checked so that they cannot widen the query: block attributes against the block's attribute
 * schema, post types against the public ones, and the inherited query args against a fixed
 * allow-list.
 */
final class Preview_Controller extends Controller {

	/**
	 * The route.
	 */
	public const ROUTE = '/preview';

	/**
	 * The blocks the route renders, with the view class of each.
	 */
	public const BLOCKS = array(
		Archive_View::BLOCK_NAME      => Archive_View::class,
		Latest_Posts_View::BLOCK_NAME => Latest_Posts_View::class,
		Post_Picker_View::BLOCK_NAME  => Post_Picker_View::class,
	);

	/**
	 * Whether a preview is rendering right now.
	 *
	 * @var bool
	 */
	private static bool $rendering = false;

	/**
	 * Whether a preview is rendering right now, for code that needs to tell the editor preview
	 * from a front-end render (both run the same hooks).
	 *
	 * @return bool
	 */
	public static function is_rendering(): bool {
		return self::$rendering;
	}

	/**
	 * Registers the route.
	 *
	 * @return void
	 */
	public function register_routes(): void {
		register_rest_route(
			$this->namespace,
			self::ROUTE,
			array(
				$this->route( WP_REST_Server::CREATABLE, 'preview', 'can_preview', $this->args() ),
			)
		);
	}

	/**
	 * The argument schema. Every argument has its own validation and sanitization; nothing the
	 * schema does not name is accepted.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private function args(): array {
		return array(
			'block'      => array(
				'description'       => __( 'The block to render.', 'jcore-dynamic-archive' ),
				'type'              => 'string',
				'enum'              => array_keys( self::BLOCKS ),
				'required'          => true,
				'validate_callback' => 'rest_validate_request_arg',
				'sanitize_callback' => 'rest_sanitize_request_arg',
			),
			'attributes' => array(
				'description'       => __( 'The block attributes, as the block type registers them.', 'jcore-dynamic-archive' ),
				'type'              => 'object',
				'default'           => array(),
				'validate_callback' => array( $this, 'validate_attributes' ),
				'sanitize_callback' => array( $this, 'sanitize_attributes' ),
			),
			'state'      => array(
				'description'       => __( 'The filter state: what a visitor chose in the block.', 'jcore-dynamic-archive' ),
				'type'              => 'object',
				'default'           => array(),
				'validate_callback' => array( $this, 'validate_state' ),
				'sanitize_callback' => array( $this, 'sanitize_state' ),
			),
			'context'    => array(
				'description'       => __( 'The page the block is shown on.', 'jcore-dynamic-archive' ),
				'type'              => 'object',
				'default'           => array(),
				'validate_callback' => array( $this, 'validate_context' ),
				'sanitize_callback' => array( $this, 'sanitize_context' ),
			),
		);
	}

	/**
	 * Who may preview: users who can edit posts, and, when a post is named, edit that post.
	 *
	 * @param WP_REST_Request $request The request.
	 *
	 * @return true|WP_Error
	 */
	public function can_preview( WP_REST_Request $request ): bool|WP_Error {
		$denied = new WP_Error(
			'rest_forbidden',
			__( 'Sorry, you are not allowed to preview this block.', 'jcore-dynamic-archive' ),
			array( 'status' => rest_authorization_required_code() )
		);

		if ( ! current_user_can( 'edit_posts' ) ) {
			return $denied;
		}

		$context = $request->get_param( 'context' );
		$post_id = is_array( $context ) ? absint( $context['post_id'] ?? 0 ) : 0;
		if ( $post_id > 0 && ! current_user_can( 'edit_post', $post_id ) ) {
			return $denied;
		}

		return true;
	}

	/**
	 * Renders the block.
	 *
	 * @param WP_REST_Request $request The request.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public function preview( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$name = (string) $request->get_param( 'block' );
		$type = WP_Block_Type_Registry::get_instance()->get_registered( $name );
		if ( ! $type instanceof WP_Block_Type || ! isset( self::BLOCKS[ $name ] ) ) {
			return new WP_Error( 'jcore_dynamic_archive_unknown_block', __( 'This block is not registered.', 'jcore-dynamic-archive' ), array( 'status' => 404 ) );
		}

		$engine = Engine::for_block( $name );
		if ( ! $engine->available() ) {
			return new WP_Error(
				'jcore_dynamic_archive_engine_unavailable',
				__( 'This block needs the Timber library, which is not active on this site. The block shows nothing to visitors until Timber is active again.', 'jcore-dynamic-archive' ),
				array( 'status' => 503 )
			);
		}

		$context = (array) $request->get_param( 'context' );
		$page    = Page_Context::from_array( $context );
		$state   = Request_State::from_array( (array) $request->get_param( 'state' ) );
		$post_id = absint( $context['post_id'] ?? 0 );

		$html = $this->render( $type, $engine, (array) $request->get_param( 'attributes' ), $page, $state, $post_id );

		$response = new WP_REST_Response(
			array(
				'html'  => $html,
				// The store state the block set while rendering, e.g. the modes of registered controls.
				'state' => wp_interactivity_state( Archive_View::STORE ),
			)
		);
		// The markup depends on the user and on unsaved settings: never store it in a shared cache.
		$response->header( 'Cache-Control', 'no-store, private, max-age=0' );

		return $response;
	}

	/**
	 * Renders the block through render_block(), with its render callback swapped for one that
	 * gives its view class the preview's state and page. The registered block type is put back
	 * afterwards, as are the global post and every filter added here.
	 *
	 * @param WP_Block_Type    $type       The registered block type.
	 * @param Rendering_Engine $engine     The engine of the block.
	 * @param array            $attributes The block attributes.
	 * @param Page_Context     $page       The page.
	 * @param Request_State    $state      The filter state.
	 * @param int              $post_id    The post being edited, or 0.
	 *
	 * @return string
	 */
	private function render( WP_Block_Type $type, Rendering_Engine $engine, array $attributes, Page_Context $page, Request_State $state, int $post_id ): string {
		global $post;

		$view_class = self::BLOCKS[ $type->name ];
		$callback   = $type->render_callback;
		$saved_post = $post;

		$type->render_callback = static function ( array $block_attributes, string $content, WP_Block $block ) use ( $view_class, $engine, $page, $state ): string {
			$view = Archive_View::class === $view_class
				? new Archive_View( $engine, Block_Config::from_attributes( $block_attributes ), $page, $state, $block )
				: new $view_class( $engine, $block_attributes, $page, $block );

			return $view->render();
		};

		add_action( 'pre_get_posts', array( self::class, 'published_only' ), PHP_INT_MAX );
		add_filter( 'post_password_required', array( self::class, 'password_required' ), PHP_INT_MAX, 2 );
		self::$rendering = true;

		try {
			if ( $post_id > 0 ) {
				// As core's block renderer does: the block sees the edited post as the global post.
				$post = get_post( $post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Restored below.
				setup_postdata( $post );
			}

			return render_block(
				array(
					'blockName'    => $type->name,
					'attrs'        => $attributes,
					'innerBlocks'  => array(),
					'innerHTML'    => '',
					'innerContent' => array(),
				)
			);
		} finally {
			self::$rendering       = false;
			$type->render_callback = $callback;
			remove_action( 'pre_get_posts', array( self::class, 'published_only' ), PHP_INT_MAX );
			remove_filter( 'post_password_required', array( self::class, 'password_required' ), PHP_INT_MAX );
			$post = $saved_post; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Puts the global post back.
			if ( $post instanceof \WP_Post ) {
				setup_postdata( $post );
			}
		}
	}

	/**
	 * Gives a query that names no post status published posts only, as for a visitor who is not
	 * logged in. A logged-in user would otherwise also get the private posts they can read.
	 *
	 * @param WP_Query $query A query run while the preview renders.
	 *
	 * @return void
	 */
	public static function published_only( WP_Query $query ): void {
		$status = $query->get( 'post_status' );
		if ( '' === $status || array() === $status || null === $status ) {
			$query->set( 'post_status', 'publish' );
		}
	}

	/**
	 * Treats every password protected post as locked, as for a visitor who has not entered the
	 * password.
	 *
	 * @param bool          $required Whether the password is required.
	 * @param \WP_Post|null $post     The post.
	 *
	 * @return bool
	 */
	public static function password_required( $required, $post ): bool {
		return (bool) $required || ( $post instanceof \WP_Post && '' !== $post->post_password );
	}

	/**
	 * The attribute schema of a block: the attributes its block type registers, nothing else.
	 *
	 * @param string $name The block name.
	 *
	 * @return array|null Null for a block the route does not render.
	 */
	private static function attribute_schema( string $name ): ?array {
		$type = WP_Block_Type_Registry::get_instance()->get_registered( $name );
		if ( ! $type instanceof WP_Block_Type || ! isset( self::BLOCKS[ $name ] ) ) {
			return null;
		}

		return array(
			'type'                 => 'object',
			'properties'           => $type->get_attributes(),
			'additionalProperties' => false,
		);
	}

	/**
	 * Validates the attributes against the block type's attribute schema, and the post types
	 * they name against the public post types.
	 *
	 * @param mixed           $value   The attributes.
	 * @param WP_REST_Request $request The request.
	 * @param string          $param   The parameter name.
	 *
	 * @return true|WP_Error
	 */
	public function validate_attributes( mixed $value, WP_REST_Request $request, string $param ): bool|WP_Error {
		$schema = self::attribute_schema( (string) $request->get_param( 'block' ) );
		if ( null === $schema ) {
			// The block parameter fails its own validation.
			return true;
		}
		$valid = rest_validate_value_from_schema( $value, $schema, $param );
		if ( is_wp_error( $valid ) || ! self::may_check_site_data() ) {
			return $valid;
		}

		$post_types = array();
		if ( isset( $value['postType'] ) ) {
			$post_types[] = $value['postType'];
		}
		if ( isset( $value['postTypes'] ) && is_array( $value['postTypes'] ) ) {
			$post_types = array_merge( $post_types, $value['postTypes'] );
		}
		foreach ( $post_types as $post_type ) {
			$object = is_string( $post_type ) ? get_post_type_object( $post_type ) : null;
			// An unknown post type is fine: the block falls back to posts, or finds nothing.
			if ( null !== $object && ! $object->public ) {
				return self::invalid( $param, __( 'The preview can only list public post types.', 'jcore-dynamic-archive' ) );
			}
		}

		return true;
	}

	/**
	 * Sanitizes the attributes by the block type's attribute schema.
	 *
	 * @param mixed           $value   The attributes.
	 * @param WP_REST_Request $request The request.
	 * @param string          $param   The parameter name.
	 *
	 * @return mixed
	 */
	public function sanitize_attributes( mixed $value, WP_REST_Request $request, string $param ): mixed {
		$schema = self::attribute_schema( (string) $request->get_param( 'block' ) );

		return null === $schema ? array() : rest_sanitize_value_from_schema( $value, $schema, $param );
	}

	/**
	 * The schema of the filter state, the array Request_State::from_array() takes.
	 *
	 * @return array
	 */
	private static function state_schema(): array {
		$scalar = array( 'type' => array( 'string', 'integer' ) );

		return array(
			'type'                 => 'object',
			'additionalProperties' => false,
			'properties'           => array(
				// Values per taxonomy: term ids, or slugs in slug mode.
				'taxonomy' => array(
					'type'                 => 'object',
					'additionalProperties' => array(
						'type'  => 'array',
						'items' => $scalar,
					),
				),
				// Values per filter of the `filters` attribute: a list, or a `{ from, to }` range.
				'filter'   => array(
					'type'                 => 'object',
					'additionalProperties' => array(
						'type'                 => array( 'array', 'object' ),
						'items'                => $scalar,
						'properties'           => array(
							'from' => $scalar,
							'to'   => $scalar,
						),
						'additionalProperties' => false,
					),
				),
				'sort'     => array( 'type' => 'string' ),
				'search'   => array( 'type' => 'string' ),
				'order'    => array( 'type' => 'string' ),
				'orderby'  => array( 'type' => 'string' ),
				'page'     => array(
					'type'    => 'integer',
					'minimum' => 1,
				),
			),
		);
	}

	/**
	 * Validates the filter state.
	 *
	 * @param mixed           $value   The state.
	 * @param WP_REST_Request $request The request.
	 * @param string          $param   The parameter name.
	 *
	 * @return true|WP_Error
	 */
	public function validate_state( mixed $value, WP_REST_Request $request, string $param ): bool|WP_Error {
		return rest_validate_value_from_schema( $value, self::state_schema(), $param );
	}

	/**
	 * Sanitizes the filter state. Filter values become strings, as they are in a query string,
	 * so the block sees the same values as on the front end.
	 *
	 * @param mixed           $value   The state.
	 * @param WP_REST_Request $request The request.
	 * @param string          $param   The parameter name.
	 *
	 * @return array
	 */
	public function sanitize_state( mixed $value, WP_REST_Request $request, string $param ): array {
		$state = rest_sanitize_value_from_schema( $value, self::state_schema(), $param );
		if ( ! is_array( $state ) ) {
			return array();
		}
		foreach ( array( 'taxonomy', 'filter' ) as $key ) {
			if ( isset( $state[ $key ] ) ) {
				$state[ $key ] = self::strings( $state[ $key ] );
			}
		}

		return $state;
	}

	/**
	 * The schema of the page context, the array Page_Context::from_array() takes.
	 *
	 * The inherited query args are a fixed allow-list with typed values: what the front end
	 * takes from a term, author, post type, date or search archive. Nothing that changes which
	 * posts may be listed (post status, ids, meta, fields, filters) is accepted.
	 *
	 * @return array
	 */
	private static function context_schema(): array {
		return array(
			'type'                 => 'object',
			'additionalProperties' => false,
			'properties'           => array(
				'post_id'   => array(
					'type'    => 'integer',
					'minimum' => 0,
				),
				'singular'  => array( 'type' => 'boolean' ),
				'url'       => array(
					'type'      => 'string',
					'format'    => 'uri',
					'maxLength' => 2048,
				),
				'inherited' => array(
					'type'                 => 'object',
					'additionalProperties' => false,
					'properties'           => array(
						'post_type' => array(
							'type'  => array( 'string', 'array' ),
							'items' => array( 'type' => 'string' ),
						),
						'tax_query' => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- A property of the REST schema, not a query.
							'type'     => 'array',
							'maxItems' => 10,
							'items'    => array(
								'type'                 => 'object',
								'additionalProperties' => false,
								'required'             => array( 'taxonomy', 'terms' ),
								'properties'           => array(
									'taxonomy' => array( 'type' => 'string' ),
									'field'    => array(
										'type' => 'string',
										'enum' => array( 'id', 'term_id', 'slug' ),
									),
									'terms'    => array(
										'type'  => array( 'integer', 'string', 'array' ),
										'items' => array( 'type' => array( 'integer', 'string' ) ),
									),
								),
							),
						),
						'author'    => array(
							'type'    => 'integer',
							'minimum' => 1,
						),
						's'         => array( 'type' => 'string' ),
						'year'      => array(
							'type'    => 'integer',
							'minimum' => 1,
							'maximum' => 9999,
						),
						'monthnum'  => array(
							'type'    => 'integer',
							'minimum' => 1,
							'maximum' => 12,
						),
						'day'       => array(
							'type'    => 'integer',
							'minimum' => 1,
							'maximum' => 31,
						),
					),
				),
			),
		);
	}

	/**
	 * Validates the page context: its schema, an http(s) URL, and inherited post types and
	 * taxonomies the front end could inherit (public post types, publicly queryable taxonomies).
	 *
	 * @param mixed           $value   The context.
	 * @param WP_REST_Request $request The request.
	 * @param string          $param   The parameter name.
	 *
	 * @return true|WP_Error
	 */
	public function validate_context( mixed $value, WP_REST_Request $request, string $param ): bool|WP_Error {
		$valid = rest_validate_value_from_schema( $value, self::context_schema(), $param );
		if ( is_wp_error( $valid ) ) {
			return $valid;
		}

		if ( isset( $value['url'] ) && ! in_array( wp_parse_url( (string) $value['url'], PHP_URL_SCHEME ), array( 'http', 'https' ), true ) ) {
			return self::invalid( $param . '[url]', __( 'The page URL must be an http or https URL.', 'jcore-dynamic-archive' ) );
		}

		if ( ! self::may_check_site_data() ) {
			return true;
		}

		$inherited = is_array( $value['inherited'] ?? null ) ? $value['inherited'] : array();
		foreach ( (array) ( $inherited['post_type'] ?? array() ) as $post_type ) {
			$object = get_post_type_object( (string) $post_type );
			if ( null === $object || ! $object->public ) {
				return self::invalid( $param . '[inherited][post_type]', __( 'The preview can only list public post types.', 'jcore-dynamic-archive' ) );
			}
		}
		foreach ( (array) ( $inherited['tax_query'] ?? array() ) as $clause ) {
			$taxonomy = get_taxonomy( (string) ( $clause['taxonomy'] ?? '' ) );
			if ( ! $taxonomy || ! $taxonomy->publicly_queryable ) {
				return self::invalid( $param . '[inherited][tax_query]', __( 'The preview can only inherit public taxonomies.', 'jcore-dynamic-archive' ) );
			}
		}

		return true;
	}

	/**
	 * Sanitizes the page context.
	 *
	 * @param mixed           $value   The context.
	 * @param WP_REST_Request $request The request.
	 * @param string          $param   The parameter name.
	 *
	 * @return array
	 */
	public function sanitize_context( mixed $value, WP_REST_Request $request, string $param ): array {
		$context = rest_sanitize_value_from_schema( $value, self::context_schema(), $param );
		if ( ! is_array( $context ) ) {
			return array();
		}
		if ( isset( $context['inherited']['s'] ) ) {
			$context['inherited']['s'] = sanitize_text_field( $context['inherited']['s'] );
		}

		return $context;
	}

	/**
	 * Whether validation may check the request against the site's post types and taxonomies.
	 *
	 * The REST API validates arguments before it runs the permission callback, so a check that
	 * looks a name up would tell anyone who may not preview which names are registered. For them
	 * only the schema is checked, and the permission callback refuses the request.
	 *
	 * @return bool
	 */
	private static function may_check_site_data(): bool {
		return current_user_can( 'edit_posts' );
	}

	/**
	 * Every scalar in a value as a string, keeping the shape.
	 *
	 * @param mixed $value The value.
	 *
	 * @return mixed
	 */
	private static function strings( mixed $value ): mixed {
		if ( is_array( $value ) ) {
			return array_map( array( self::class, 'strings' ), $value );
		}

		return is_scalar( $value ) ? (string) $value : $value;
	}

	/**
	 * A validation error in the shape the REST API gives its own.
	 *
	 * @param string $param   The parameter.
	 * @param string $message What is wrong.
	 *
	 * @return WP_Error
	 */
	private static function invalid( string $param, string $message ): WP_Error {
		return new WP_Error( 'rest_invalid_param', $message, array( 'param' => $param ) );
	}
}
