<?php
/**
 * Shared base for the plugin's REST controllers.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Rest;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Holds the namespace and builds route definitions, so no route can be registered without a
 * permission check.
 */
abstract class Controller extends \WP_REST_Controller {

	/**
	 * Route namespace.
	 *
	 * @var string
	 */
	protected $namespace = 'jcore-dynamic-archive/v1';

	/**
	 * Builds a route definition.
	 *
	 * @param string               $method     One of the `WP_REST_Server` method constants.
	 * @param string               $callback   Method name on this controller.
	 * @param string               $permission Method name of the permission check on this controller.
	 * @param array<string, mixed> $args       Argument schema.
	 *
	 * @return array<string, mixed>
	 */
	protected function route( string $method, string $callback, string $permission, array $args = array() ): array {
		return array(
			'methods'             => $method,
			'callback'            => array( $this, $callback ),
			'permission_callback' => array( $this, $permission ),
			'args'                => $args,
		);
	}
}
