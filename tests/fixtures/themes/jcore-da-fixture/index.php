<?php
/**
 * The only template of the fixture theme.
 *
 * Singular content goes through the_content() like on a classic theme. Archives render the block
 * markup in block-templates/archive.html, which holds an inheriting Dynamic Archive block.
 *
 * @package Jcore\DynamicArchive\Tests
 */

?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="fixture-header">
	<p class="fixture-nav"><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Fixtures</a></p>
</header>
<main id="fixture-main">
<?php if ( is_archive() || is_home() ) : ?>
	<h1 class="fixture-archive-title"><?php echo esc_html( wp_strip_all_tags( get_the_archive_title() ) ); ?></h1>
	<?php
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped, WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
	echo do_blocks( (string) file_get_contents( get_template_directory() . '/block-templates/archive.html' ) );
	?>
<?php else : ?>
	<?php while ( have_posts() ) : ?>
		<?php the_post(); ?>
		<article id="post-<?php the_ID(); ?>" class="fixture-entry">
			<h1 class="fixture-entry__title"><?php the_title(); ?></h1>
			<div class="fixture-entry__content">
				<?php the_content(); ?>
			</div>
		</article>
	<?php endwhile; ?>
<?php endif; ?>
</main>
<?php wp_footer(); ?>
</body>
</html>
