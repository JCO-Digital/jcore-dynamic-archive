<?php
/**
 * Pagination of an archive block.
 *
 * @package Jcore\DynamicArchive
 */

namespace Jcore\DynamicArchive\Render;

use Jcore\DynamicArchive\Request\Page_Context;
use Jcore\DynamicArchive\Request\Param_Names;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds the pagination template data and the page links of one block.
 */
final class Pagination {

	/**
	 * More numbered pages than this are shortened with dots.
	 */
	private const MAX_FULL = 6;

	/**
	 * Creates the pagination of one block.
	 *
	 * @param Page_Context $page  The page (its URL is the base of every link).
	 * @param Param_Names  $names The block's parameter names.
	 */
	public function __construct(
		private readonly Page_Context $page,
		private readonly Param_Names $names,
	) {
	}

	/**
	 * The current URL with the block's page parameter set to the given page.
	 *
	 * @param int $page The page number.
	 *
	 * @return string Escaped for an HTML attribute.
	 */
	public function url( int $page ): string {
		$url        = $this->page->current_url();
		$param_name = rawurlencode( $this->names->name( 'archive-paged' ) );
		$url        = remove_query_arg( $param_name, $url );

		return esc_attr( rawurldecode( add_query_arg( $param_name, absint( $page ), $url ) ) );
	}

	/**
	 * Template data of numbered pagination: the first page, the current one with two on each
	 * side, and the last, with dots in the gaps.
	 *
	 * @param int $current_page The current page.
	 * @param int $total_pages  The number of pages.
	 *
	 * @return array `pagination`, `first_page_link`, `last_page_link`, `previous_page_link`,
	 *               `next_page_link` and `total_pages`.
	 */
	public function numbered( int $current_page, int $total_pages ): array {
		$pagination = array();
		for ( $i = 1; $i <= $total_pages; $i++ ) {
			$pagination[] = array(
				'number'  => $i,
				'title'   => $i,
				'current' => $i === $current_page,
				'href'    => $this->url( $i ),
			);
		}
		$dots = array(
			'title' => '...',
			'type'  => 'dots',
		);
		if ( count( $pagination ) > self::MAX_FULL ) {
			// We cut so we get the first page, the current +- 2 and the last.
			$old_pagination = $pagination;
			if ( $current_page > 3 ) {
				// We are now in the middle/end of the pagination.
				// First we add the first page.
				$pagination = array( ...array_slice( $old_pagination, 0, 1 ) );
				if ( $current_page < $total_pages - 2 ) {
					// We are not at the end of the pagination.
					// We add the previously added first page, the current pages (+/- 2) and the last page.
					$pagination = array(
						...$pagination,
						$dots,
						...array_slice( $old_pagination, $current_page - 2, 3 ),
						$dots,
						...array_slice( $old_pagination, -1, 1 ),
					);
				} else {
					// We are at the end of the pagination.
					$pagination = array(
						...$pagination,
						$dots,
						...array_slice( $old_pagination, $total_pages - ( $current_page === ( $total_pages - 2 ) ? 4 : 3 ), 4 ),
					);
				}
			} else {
				$pagination = array(
					...array_slice( $old_pagination, 0, $current_page > 2 ? 4 : 3 ),
					$dots,
					...array_slice( $old_pagination, -1, 1 ),
				);
			}
		}

		return array(
			'pagination'         => $pagination,
			'first_page_link'    => $this->url( 1 ),
			'last_page_link'     => $this->url( $total_pages ),
			'previous_page_link' => $this->url( ( $current_page > 1 ) ? $current_page - 1 : 1 ),
			'next_page_link'     => $this->url( ( $current_page < $total_pages ) ? $current_page + 1 : $total_pages ),
			'total_pages'        => $total_pages,
		);
	}

	/**
	 * Template data of "load more".
	 *
	 * @param int $current_page The current page.
	 * @param int $total_pages  The number of pages.
	 *
	 * @return array `has_more` and `next_page_link`.
	 */
	public function load_more( int $current_page, int $total_pages ): array {
		return array(
			'has_more'       => $current_page < $total_pages,
			'next_page_link' => $this->url( ( $current_page < $total_pages ) ? $current_page + 1 : $total_pages ),
		);
	}
}
