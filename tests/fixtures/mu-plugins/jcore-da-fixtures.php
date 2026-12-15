<?php
/**
 * Plugin Name: JCORE Dynamic Archive test fixtures
 * Description: Test-only must-use plugin for the Playground fixture site. Never shipped with the plugin.
 *
 * What it does:
 * - registers the fixture content model (post types `project`, `event` and the non-public
 *   `fixture_note`, taxonomies `topic` and `material`);
 * - switches slug mode, faceted mode and post type term usage per fixture page (page meta, see
 *   below), and faceted mode per block (the `is-fixture-faceted` class);
 * - serves pages whose path starts with /override- with the pagination-override child theme;
 * - feeds the inherit-mode taxonomy filters on archive pages;
 * - loads the fixture theme's custom control store on the /extensions/ page, and registers the
 *   "pills" filter control and the "fixture_rating-DESC" sort option on jcore_dynamic_archive_register;
 * - when a request carries the `X-Jcore-Da-Expect: 1` header, wraps each jcore/* block in marker
 *   comments and prints the WP_Query args every block used as JSON in the footer, for the expect tests;
 * - shows a page in another language when its URL has `jcore-da-locale` (Finnish or Swedish);
 * - blocks outgoing HTTP so the site never depends on the network.
 *
 * @package Jcore\DynamicArchive\Tests
 */

namespace Jcore\DynamicArchive\Tests\Fixtures;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const SLUG_MODE_META     = '_jcore_da_fixture_slug_mode';
const FACETED_MODE_META  = '_jcore_da_fixture_faceted';
const TERM_USAGE_META    = '_jcore_da_fixture_term_usage';
const FACETED_BLOCK_CLASS = 'is-fixture-faceted';
const INTERNAL_BLOCK_CLASS = 'is-fixture-internal-allowed';
const INTERNAL_REFUSED_CLASS = 'is-fixture-internal-refused';
const OVERRIDE_PREFIX    = '/override-';
const OVERRIDE_THEME     = 'jcore-da-fixture-override';
const EXPECT_HEADER      = 'HTTP_X_JCORE_DA_EXPECT';
const RECORDED_HOOKS     = array( 'jcore_dynamic_archive_args', 'jcore_latest_posts_args', 'jcore_post_picker_args' );
const MARKER_BLOCK_NAMES = array( 'jcore/dynamic-archive', 'jcore/latest-posts', 'jcore/post-picker' );
const LOCALE_PARAM       = 'jcore-da-locale';
const LOCALES            = array(
	'fi' => 'fi',
	'sv' => 'sv_SE',
);

/*
 * A page in another language: /load-more/?jcore-da-locale=fi. The site itself stays English,
 * so the translations come from the plugin's own languages/ folder and from nowhere else.
 */
add_filter(
	'locale',
	static function ( $locale ) {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- A read-only test switch.
		$wanted = isset( $_GET[ LOCALE_PARAM ] ) && is_string( $_GET[ LOCALE_PARAM ] ) ? sanitize_key( wp_unslash( $_GET[ LOCALE_PARAM ] ) ) : '';
		return LOCALES[ $wanted ] ?? $locale;
	}
);

/*
 * Content model.
 */
add_action(
	'init',
	static function () {
		register_post_type(
			'project',
			array(
				'label'        => 'Projects',
				'labels'       => array(
					'name'          => 'Projects',
					'singular_name' => 'Project',
				),
				'public'       => true,
				'has_archive'  => true,
				'hierarchical' => true,
				'show_in_rest' => true,
				'rewrite'      => array( 'slug' => 'projects' ),
				'supports'     => array( 'title', 'editor', 'author', 'page-attributes', 'custom-fields' ),
			)
		);
		register_post_type(
			'event',
			array(
				'label'        => 'Events',
				'labels'       => array(
					'name'          => 'Events',
					'singular_name' => 'Event',
				),
				'public'             => true,
				// Not viewable, so the post picker (which searches every viewable post type)
				// and its snapshots do not see the events.
				'publicly_queryable' => false,
				'has_archive'        => false,
				'show_in_rest'       => true,
				'supports'           => array( 'title', 'editor', 'author', 'custom-fields' ),
			)
		);
		// Posts that all share one publish time, for the order of "load more" pages. Not viewable,
		// like the events.
		register_post_type(
			'tie',
			array(
				'label'              => 'Ties',
				'labels'             => array(
					'name'          => 'Ties',
					'singular_name' => 'Tie',
				),
				'public'             => true,
				'publicly_queryable' => false,
				'has_archive'        => false,
				'show_in_rest'       => true,
				'supports'           => array( 'title', 'editor' ),
			)
		);
		// Not public: the preview route must refuse to list it.
		register_post_type(
			'fixture_note',
			array(
				'label'    => 'Notes',
				'public'   => false,
				'supports' => array( 'title', 'editor' ),
			)
		);
		register_taxonomy(
			'topic',
			array( 'post', 'project' ),
			array(
				'label'        => 'Topics',
				'labels'       => array(
					'name'          => 'Topics',
					'singular_name' => 'Topic',
				),
				'public'       => true,
				'hierarchical' => true,
				'show_in_rest' => true,
			)
		);
		// Not public: a block may use it where it is set up with it, or where a theme allows it
		// (INTERNAL_BLOCK_CLASS), and never where a theme refuses it (INTERNAL_REFUSED_CLASS).
		register_taxonomy(
			'fixture_internal',
			array( 'post' ),
			array(
				'label'        => 'Internal labels',
				'public'       => false,
				'show_ui'      => true,
				'show_in_rest' => false,
			)
		);
		register_taxonomy(
			'material',
			array( 'post', 'project' ),
			array(
				'label'        => 'Materials',
				'labels'       => array(
					'name'          => 'Materials',
					'singular_name' => 'Material',
				),
				'public'       => true,
				'hierarchical' => false,
				'show_in_rest' => true,
			)
		);
		foreach ( array( 'post', 'project' ) as $post_type ) {
			register_post_meta(
				$post_type,
				'fixture_rating',
				array(
					'type'         => 'integer',
					'single'       => true,
					'show_in_rest' => true,
				)
			);
			register_post_meta(
				$post_type,
				'fixture_city',
				array(
					'type'         => 'string',
					'single'       => true,
					'show_in_rest' => true,
				)
			);
		}
	},
	0
);

/*
 * Never talk to the network: the fixture site must behave the same offline.
 */
add_filter(
	'pre_http_request',
	static function ( $pre, $args, $url ) {
		return new \WP_Error( 'jcore_da_fixture_offline', 'Outgoing HTTP is disabled on the fixture site: ' . $url );
	},
	10,
	3
);

/*
 * Pagination-override variant: any path that starts with /override- is rendered with the
 * child theme that carries dynamic-archive/partials/pagination.twig. Decided from the request
 * path because the theme is chosen before the main query runs.
 */
function is_override_request(): bool {
	$uri  = isset( $_SERVER['REQUEST_URI'] ) ? (string) $_SERVER['REQUEST_URI'] : '';
	$path = (string) wp_parse_url( $uri, PHP_URL_PATH );
	return str_starts_with( $path, OVERRIDE_PREFIX );
}

if ( is_override_request() ) {
	add_filter(
		'stylesheet',
		static function () {
			return OVERRIDE_THEME;
		}
	);
}

/*
 * Slug mode and faceted mode are switched per fixture page with page meta, so the URL the
 * plugin sees is exactly what a visitor would have.
 */
function page_flag( string $meta_key ): bool {
	$queried = get_queried_object();
	return $queried instanceof \WP_Post && '1' === get_post_meta( $queried->ID, $meta_key, true );
}

add_filter(
	'jcore_dynamic_archive_taxonomy_field_type',
	static function ( $type ) {
		return page_flag( SLUG_MODE_META ) ? 'slug' : $type;
	}
);

add_filter(
	'jcore_dynamic_archive_taxonomies_filter_query_aware',
	static function ( $aware ) {
		return page_flag( FACETED_MODE_META ) ? true : $aware;
	}
);

/*
 * Faceted mode for one block: the pages of the author, date and meta filters hold a faceted
 * archive next to a plain one.
 */
add_filter(
	'jcore_dynamic_archive_taxonomies_filter_query_aware',
	static function ( $aware, $attributes ) {
		$class_name = is_array( $attributes ) && is_string( $attributes['className'] ?? null ) ? $attributes['className'] : '';
		return in_array( FACETED_BLOCK_CLASS, explode( ' ', $class_name ), true ) ? true : $aware;
	},
	10,
	2
);

/*
 * The taxonomy that is not public: allowed for a block with the class INTERNAL_BLOCK_CLASS, also
 * where the block is not set up with it, and refused for one with INTERNAL_REFUSED_CLASS.
 */
add_filter(
	'jcore_dynamic_archive_filterable_taxonomy',
	static function ( $allowed, $taxonomy, $attributes ) {
		if ( 'fixture_internal' !== $taxonomy ) {
			return $allowed;
		}
		$class_name = is_array( $attributes ) && is_string( $attributes['className'] ?? null ) ? $attributes['className'] : '';
		$classes    = explode( ' ', $class_name );
		if ( in_array( INTERNAL_REFUSED_CLASS, $classes, true ) ) {
			return false;
		}

		return in_array( INTERNAL_BLOCK_CLASS, $classes, true ) ? true : $allowed;
	},
	10,
	3
);

/*
 * Meta filters: the keys a theme allows, per post type. _event_code is protected (leading
 * underscore) and allowed by name; _event_secret and event_notes are not allowed, and neither is
 * event_city for posts.
 */
add_filter(
	'jcore_dynamic_archive_filterable_meta_keys',
	static function ( $keys, $post_type ) {
		$allowed = array(
			'event'   => array( 'event_city', '_event_code' ),
			'post'    => array( 'fixture_city' ),
			'project' => array( 'fixture_city' ),
		);
		return array_merge( (array) $keys, $allowed[ $post_type ] ?? array() );
	},
	10,
	2
);

/*
 * Labels of stored meta values, as a field plugin with choice labels would give them. The angle
 * brackets prove the label is escaped where it is printed.
 */
add_filter(
	'jcore_dynamic_archive_meta_value_label',
	static function ( $label, $value, $meta_key ) {
		if ( 'event_city' !== $meta_key ) {
			return $label;
		}
		$labels = array(
			'Northport'  => 'North Port',
			'Port & Bay' => 'Port & Bay <Harbour>',
		);
		return $labels[ $value ] ?? $label;
	},
	10,
	3
);

add_filter(
	'jcore_dynamic_archive_use_post_type_term_usage',
	static function ( $use ) {
		return page_flag( TERM_USAGE_META ) ? true : $use;
	}
);

/*
 * Inherit mode takes its filters from this hook, not from block attributes.
 */
add_filter(
	'jcore_dynamic_archive_taxonomies_inherit',
	static function () {
		return array(
			'taxonomies'  => array( 'post_tag', 'material' ),
			'filterTypes' => array(
				'post_tag' => 'checkbox',
				'material' => 'dropdown',
			),
		);
	}
);

/*
 * Extension points, on the /extensions/ fixture page: the store of the fixture theme's custom
 * "chips" control, which calls the archive's applyFilter and navigateWith actions.
 */
add_action(
	'wp_enqueue_scripts',
	static function () {
		if ( ! is_page( 'extensions' ) ) {
			return;
		}
		wp_enqueue_script_module(
			'jcore-da-fixture-extensions',
			get_template_directory_uri() . '/js/extensions.js',
			array( '@wordpress/interactivity' ),
			'1.0.0'
		);
	}
);

/*
 * Registered on jcore_dynamic_archive_register and used on /extensions/: a filter control in
 * toggle mode with a template outside the filter-{type}.twig convention, and a sort option by
 * the fixture_rating meta value (highest first, then by id).
 */
add_action(
	'jcore_dynamic_archive_register',
	static function ( \Jcore\DynamicArchive\Registry $registry ) {
		$registry->controls()->register(
			new \Jcore\DynamicArchive\Filters\Filter_Control(
				id: 'pills',
				label: 'Pills',
				mode: 'toggle',
				template: 'fixture/control-pills.twig'
			)
		);
		$registry->sort()->register(
			new \Jcore\DynamicArchive\Sort\Sort_Option(
				id: 'fixture_rating-DESC',
				label: 'Rating ↓',
				apply: static function ( array $args ): array {
					$args['meta_key'] = 'fixture_rating';
					$args['orderby']  = array(
						'meta_value_num' => 'DESC',
						'ID'             => 'ASC',
					);
					$args['order']    = 'DESC';
					return $args;
				}
			)
		);
	}
);

/*
 * The full filter options in the Interactivity context (jcore_dynamic_archive_full_terms_context),
 * for requests carrying "X-Jcore-Da-Full-Terms: 1".
 */
add_filter(
	'jcore_dynamic_archive_full_terms_context',
	static function ( $full ) {
		return isset( $_SERVER['HTTP_X_JCORE_DA_FULL_TERMS'] ) && '1' === $_SERVER['HTTP_X_JCORE_DA_FULL_TERMS'] ? true : $full;
	}
);

/*
 * Expect-test recording.
 */
function recording(): bool {
	return isset( $_SERVER[ EXPECT_HEADER ] ) && '1' === $_SERVER[ EXPECT_HEADER ];
}

/**
 * Recorded query args, in the order the filters ran.
 *
 * @var array<int, array<string, mixed>>
 */
$GLOBALS['jcore_da_fixture_records'] = array();

foreach ( RECORDED_HOOKS as $recorded_hook ) {
	add_filter(
		$recorded_hook,
		static function ( $args, $attributes = array() ) use ( $recorded_hook ) {
			if ( recording() ) {
				$GLOBALS['jcore_da_fixture_records'][] = array(
					'hook'       => $recorded_hook,
					'instanceId' => is_array( $attributes ) ? ( $attributes['instanceId'] ?? null ) : null,
					'args'       => $args,
				);
			}
			return $args;
		},
		PHP_INT_MAX,
		2
	);
}

/*
 * PHP notices, warnings and deprecations raised from the plugin's own files during a recorded
 * request. Errors from core, Timber or the fixtures are left to the normal handler.
 */
$GLOBALS['jcore_da_fixture_php_errors'] = array();
$jcore_da_previous_handler              = set_error_handler( // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_set_error_handler
	static function ( $errno, $errstr, $errfile = '', $errline = 0 ) use ( &$jcore_da_previous_handler ) {
		$plugin_dir = WP_CONTENT_DIR . '/plugins/jcore-dynamic-archive/';
		if ( recording() && str_starts_with( (string) $errfile, $plugin_dir ) && ! str_starts_with( (string) $errfile, $plugin_dir . 'tests/' ) ) {
			$GLOBALS['jcore_da_fixture_php_errors'][] = array(
				'type'    => $errno,
				'message' => $errstr,
				'file'    => substr( (string) $errfile, strlen( $plugin_dir ) ),
				'line'    => $errline,
			);
		}
		if ( $jcore_da_previous_handler ) {
			return (bool) call_user_func( $jcore_da_previous_handler, $errno, $errstr, $errfile, $errline );
		}
		return false;
	}
);

$GLOBALS['jcore_da_fixture_block_index'] = 0;

add_filter(
	'render_block',
	static function ( $content, $block ) {
		if ( ! recording() || ! in_array( $block['blockName'] ?? '', MARKER_BLOCK_NAMES, true ) ) {
			return $content;
		}
		$index = ++$GLOBALS['jcore_da_fixture_block_index'];
		return sprintf(
			"<!-- jcore-da-block:start %d %s -->%s<!-- jcore-da-block:end %d -->",
			$index,
			$block['blockName'],
			$content,
			$index
		);
	},
	PHP_INT_MAX,
	2
);

add_action(
	'wp_footer',
	static function () {
		if ( ! recording() ) {
			return;
		}
		printf(
			'<script type="application/json" id="jcore-da-fixture-records">%s</script>',
			wp_json_encode(
				array(
					'queries'   => $GLOBALS['jcore_da_fixture_records'],
					'phpErrors' => $GLOBALS['jcore_da_fixture_php_errors'],
				),
				JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP
			)
		);
	},
	PHP_INT_MAX
);

/*
 * Read-only diagnostics for the suite.
 */
add_action(
	'rest_api_init',
	static function () {
		/*
		 * The notice an administrator of a non-production site sees when the blocks could not
		 * be registered, printed in Finnish from the plugin's own translations.
		 */
		register_rest_route(
			'jcore-da-fixture/v1',
			'/registration-notice',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					$force_fi = static function () {
						return 'fi';
					};
					add_filter( 'determine_locale', $force_fi );
					unload_textdomain( 'jcore-dynamic-archive', true );
					load_plugin_textdomain( 'jcore-dynamic-archive', false, 'jcore-dynamic-archive/languages' );
					ob_start();
					\Jcore\DynamicArchive\Blocks::registration_failed_notice();
					$html = (string) ob_get_clean();
					remove_filter( 'determine_locale', $force_fi );
					unload_textdomain( 'jcore-dynamic-archive', true );
					load_plugin_textdomain( 'jcore-dynamic-archive', false, 'jcore-dynamic-archive/languages' );
					return array( 'html' => $html );
				},
			)
		);

		register_rest_route(
			'jcore-da-fixture/v1',
			'/block-scripts',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					$registry = \WP_Block_Type_Registry::get_instance();
					$scripts  = wp_scripts();
					$result   = array();
					foreach ( MARKER_BLOCK_NAMES as $name ) {
						$type = $registry->get_registered( $name );
						if ( ! $type ) {
							$result[ $name ] = null;
							continue;
						}
						foreach ( (array) $type->editor_script_handles as $handle ) {
							$registered = $scripts->registered[ $handle ] ?? null;
							// What WordPress would print for a Finnish editor: the plugin bundles fi JSON files.
							$force_fi = static function () {
								return 'fi';
							};
							$fi_files = array();
							$record   = static function ( $file ) use ( &$fi_files ) {
								if ( is_string( $file ) && is_readable( $file ) ) {
									$fi_files[] = str_replace( WP_CONTENT_DIR, 'wp-content', $file );
								}
								return $file;
							};
							add_filter( 'determine_locale', $force_fi );
							add_filter( 'load_script_translation_file', $record );
							$fi_translations = $scripts->print_translations( $handle, false );
							remove_filter( 'load_script_translation_file', $record );
							remove_filter( 'determine_locale', $force_fi );
							$result[ $name ][ $handle ] = array(
								'src'               => $registered ? wp_make_link_relative( (string) $registered->src ) : null,
								'textdomain'        => $registered->textdomain ?? null,
								'translations_path' => $registered->translations_path ?? null,
								'fi_translations'   => is_string( $fi_translations ) && '' !== $fi_translations,
								'fi_files'          => $fi_files,
							);
						}
					}
					return $result;
				},
			)
		);
		register_rest_route(
			'jcore-da-fixture/v1',
			'/environment',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					// Readiness check for the suite: not ready until the blueprint's seed has finished.
					if ( '1' !== get_option( 'jcore_da_fixture_seeded' ) ) {
						return new \WP_Error( 'jcore_da_fixture_not_seeded', 'The fixture seed has not finished.', array( 'status' => 503 ) );
					}
					return array(
						'wordpress' => get_bloginfo( 'version' ),
						'php'       => PHP_VERSION,
						'timber'    => class_exists( '\Timber\Timber' ) ? \Timber\Timber::$version : null,
						'theme'     => get_stylesheet(),
					);
				},
			)
		);
		register_rest_route(
			'jcore-da-fixture/v1',
			'/debug-log',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					$file = WP_CONTENT_DIR . '/debug.log';
					return array(
						'log' => is_readable( $file ) ? (string) file_get_contents( $file ) : '', // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
					);
				},
			)
		);
	}
);

/*
 * For the meta filter cache test (/meta-cache/, projects): changes a project's fixture_city, an
 * allowed key, or fixture_note, a key no filter may use, and reports the filter option cache
 * version. Writing needs a user who can edit posts.
 */
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'jcore-da-fixture/v1',
			'/project-meta',
			array(
				'methods'             => 'POST',
				'permission_callback' => static fn() => current_user_can( 'edit_posts' ),
				'args'                => array(
					'post'  => array(
						'type'     => 'integer',
						'required' => true,
						'minimum'  => 201,
						'maximum'  => 214,
					),
					'key'   => array(
						'type'     => 'string',
						'required' => true,
						'enum'     => array( 'fixture_city', 'fixture_note' ),
					),
					'value' => array(
						'type'     => 'string',
						'required' => true,
					),
				),
				'callback'            => static function ( \WP_REST_Request $request ) {
					$post  = (int) $request['post'];
					$key   = (string) $request['key'];
					$value = sanitize_text_field( (string) $request['value'] );
					if ( '' === $value ) {
						delete_post_meta( $post, $key );
					} else {
						update_post_meta( $post, $key, $value );
					}
					return array( 'version' => \Jcore\DynamicArchive\Filters\Option_Cache::version() );
				},
			)
		);
		register_rest_route(
			'jcore-da-fixture/v1',
			'/filter-cache-version',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static fn() => array( 'version' => \Jcore\DynamicArchive\Filters\Option_Cache::version() ),
			)
		);
	}
);

/*
 * Output cache probe (jcore_dynamic_archive_output_cache). Renders an archive of a post type of
 * its own several times in one request, changing between renders what the fixture teaser shows,
 * and reports whether each render ran the template (a cache miss) and a hash of its HTML.
 * Everything it creates is deleted before it answers.
 */
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'jcore-da-fixture/v1',
			'/output-cache-probe',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					require_once ABSPATH . 'wp-admin/includes/user.php';

					$type     = 'jcore_da_oc';
					$taxonomy = 'jcore_da_oc_tag';
					register_post_type(
						$type,
						array(
							'public' => true,
							'label'  => 'Output cache probe',
						)
					);
					register_taxonomy( $taxonomy, $type, array( 'public' => true ) );

					$compiles = 0;
					$count    = static function ( $output ) use ( &$compiles ) {
						++$compiles;
						return $output;
					};
					add_filter( 'timber/output', $count );

					$author = wp_insert_user(
						array(
							'user_login'   => 'jcore_da_oc_author',
							'user_pass'    => wp_generate_password(),
							'display_name' => 'Probe Author',
							'role'         => 'author',
						)
					);
					$posts  = array();
					foreach ( array( 'Probe one', 'Probe two' ) as $i => $title ) {
						$posts[] = wp_insert_post(
							array(
								'post_type'   => $type,
								'post_status' => 'publish',
								'post_title'  => $title,
								'post_author' => $author,
								'post_date'   => gmdate( 'Y-m-d H:i:s', 1700000000 + $i * 3600 ),
							)
						);
					}
					$term  = wp_insert_term( 'probe-term', $taxonomy );
					$block = '<!-- wp:jcore/dynamic-archive {"instanceId":"oc","postType":"' . $type . '","showPagination":false} /-->';

					$steps  = array();
					$render = static function ( string $step ) use ( &$steps, &$compiles, $block ) {
						$before  = $compiles;
						$html    = do_blocks( $block );
						$steps[] = array(
							'step'     => $step,
							'compiled' => $compiles > $before,
							'hash'     => md5( $html ),
							'probe'    => str_contains( $html, 'Probe one' ),
						);
					};

					try {
						$render( 'first' );
						$render( 'again' );
						wp_set_object_terms( $posts[0], array( $term['term_id'] ), $taxonomy );
						$render( 'term added' );
						$render( 'term added, again' );
						update_post_meta( $posts[0], 'fixture_rating', '5' );
						$render( 'meta changed' );
						wp_update_user(
							array(
								'ID'           => $author,
								'display_name' => 'Probe Author Renamed',
							)
						);
						$render( 'author renamed' );
						stick_post( $posts[0] );
						$render( 'made sticky' );
						unstick_post( $posts[0] );
						$render( 'unstuck' );
						$render( 'unstuck, again' );
						wp_set_current_user( $author );
						$render( 'logged in' );
						$render( 'logged in, again' );
						wp_set_current_user( 0 );
						wp_update_post(
							array(
								'ID'            => $posts[1],
								'post_password' => 'secret',
							)
						);
						$render( 'password' );
						$render( 'password, again' );
						wp_update_post(
							array(
								'ID'            => $posts[1],
								'post_password' => '',
							)
						);
						// The plugin's default (on) until here; the filter turns it off.
						add_filter( 'jcore_dynamic_archive_output_cache', '__return_false' );
						$render( 'off' );
						$render( 'off, again' );
					} finally {
						wp_set_current_user( 0 );
						remove_filter( 'timber/output', $count );
						remove_filter( 'jcore_dynamic_archive_output_cache', '__return_false' );
						unstick_post( $posts[0] );
						foreach ( $posts as $post ) {
							wp_delete_post( $post, true );
						}
						if ( is_array( $term ) ) {
							wp_delete_term( $term['term_id'], $taxonomy );
						}
						wp_delete_user( $author );
					}

					return $steps;
				},
			)
		);
	}
);
