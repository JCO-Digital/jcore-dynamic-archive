import { expect, type Page } from '@playwright/test';

/**
 * Logs in as the fixture site's administrator, or as another fixture user.
 */
export async function logIn( page: Page, user = 'admin', password = 'password' ): Promise< void > {
	await page.goto( '/wp-login.php' );
	await page.locator( '#user_login' ).fill( user );
	await page.locator( '#user_pass' ).fill( password );
	await page.locator( '#wp-submit' ).click();
	await page.waitForURL( /\/wp-admin\/?/ );
}

/**
 * Opens a post in the block editor and waits until the given number of blocks of one type are
 * rendered in the canvas, so their edit() has run. (wp-admin never reaches network idle: the
 * heartbeat keeps polling admin-ajax.php.)
 */
export async function openEditor( page: Page, postId: number, blockName: string, count: number ): Promise< void > {
	await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
	await page.waitForFunction( () => !! ( window as unknown as { wp?: any } ).wp?.data?.select( 'core/block-editor' )?.getBlocks()?.length );
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	await expect( canvas.locator( `[data-type="${ blockName }"]` ) ).toHaveCount( count, { timeout: 30_000 } );
	await page.waitForTimeout( 500 );
}
