<?php
/**
 * Fixture theme bootstrap: loads Timber 2 from this theme's Composer vendor directory, except for
 * a request that asks for a site without it.
 *
 * Install it with `pnpm fixtures:install` (composer install in this directory). The vendor
 * directory is not committed.
 *
 * @package Jcore\DynamicArchive\Tests
 */

if ( ! is_readable( __DIR__ . '/vendor/autoload.php' ) ) {
	wp_die( 'The fixture theme needs Timber: run `pnpm fixtures:install` in the plugin repository.' );
}

/*
 * A request with the header `X-Jcore-Da-No-Timber: 1` gets a site without Timber, for the tests
 * of what the blocks do when it is missing. Nothing else in the theme needs Timber.
 */
if ( empty( $_SERVER['HTTP_X_JCORE_DA_NO_TIMBER'] ) ) {
	require_once __DIR__ . '/vendor/autoload.php';

	Timber\Timber::init();
}

add_action(
	'after_setup_theme',
	static function () {
		add_theme_support( 'title-tag' );
	}
);

add_action(
	'wp_enqueue_scripts',
	static function () {
		wp_enqueue_style( 'jcore-da-fixture', get_template_directory_uri() . '/style.css', array(), '1.0.0' );
	}
);
