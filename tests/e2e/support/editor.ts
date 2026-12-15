import { expect, type Page } from '@playwright/test';

/**
 * Logs in as the fixture site's administrator, or as another fixture user.
 */
export async function logIn( page: Page, user = 'admin', password = 'password' ): Promise< void > {
	await page.goto( '/wp-login.php' );
	// wp-login.php focuses and selects the user field 200 ms after it renders. A fill that starts
	// just before that types into the wrong field, so fill until both fields hold their values.
	await expect( async () => {
		await page.locator( '#user_login' ).fill( user );
		await page.locator( '#user_pass' ).fill( password );
		await expect( page.locator( '#user_login' ) ).toHaveValue( user, { timeout: 250 } );
		await expect( page.locator( '#user_pass' ) ).toHaveValue( password, { timeout: 250 } );
	} ).toPass( { timeout: 15_000 } );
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

/**
 * Closes the editor's welcome guide, a modal that hides the rest of the editor from clicks, and
 * keeps it closed. A user without stored preferences gets them from a request, and its answer
 * replaces every preference, so one that arrives after the guide was closed opens it again.
 */
export async function closeWelcomeGuide( page: Page ): Promise< void > {
	await page.evaluate( () => {
		const { select, dispatch, subscribe } = ( window as unknown as { wp: any } ).wp.data;
		const close = () => {
			if ( select( 'core/preferences' ).get( 'core/edit-post', 'welcomeGuide' ) ) {
				dispatch( 'core/preferences' ).set( 'core/edit-post', 'welcomeGuide', false );
			}
		};
		close();
		subscribe( close );
	} );
	await expect( page.locator( '.edit-post-welcome-guide' ) ).toHaveCount( 0 );
}
