import type { FullConfig } from '@playwright/test';

/*
 * Playground answers HTTP while it is still installing WordPress and running the blueprint
 * (502, then a 302 to the installer), and Playwright's webServer check treats any 2xx-403 as
 * ready. This waits until the fixture environment route answers 200, which it only does once
 * tests/fixtures/seed.php has finished, and checks that each server runs the WordPress and PHP
 * versions its project claims.
 */
export default async function globalSetup( config: FullConfig ): Promise< void > {
	const active = JSON.parse( process.env.JCORE_DA_ACTIVE_PROJECTS ?? '[]' ) as string[];
	const projects = config.projects.filter( ( project ) => active.includes( project.name ) );
	await Promise.all(
		projects.map( async ( project ) => {
			const url = `${ project.use.baseURL }/wp-json/jcore-da-fixture/v1/environment`;
			const deadline = Date.now() + 10 * 60_000;
			let last = '';
			while ( Date.now() < deadline ) {
				try {
					const response = await fetch( url, { redirect: 'manual' } );
					last = `HTTP ${ response.status }`;
					if ( response.status === 200 ) {
						const environment = ( await response.json() ) as { wordpress: string; php: string };
						const { wp, php } = project.metadata as { wp: string; php: string };
						const wpMatches = wp === 'nightly' ? /-(alpha|beta|RC)/.test( environment.wordpress ) : environment.wordpress === wp || environment.wordpress.startsWith( `${ wp }.` );
						if ( ! wpMatches || ! environment.php.startsWith( `${ php }.` ) ) {
							throw new Error( `${ project.name } runs WordPress ${ environment.wordpress } / PHP ${ environment.php }, expected ${ wp } / ${ php }` );
						}
						console.log( `${ project.name }: WordPress ${ environment.wordpress }, PHP ${ environment.php }` );
						return;
					}
				} catch ( error ) {
					if ( error instanceof Error && error.message.startsWith( project.name ) ) {
						throw error;
					}
					last = String( error );
				}
				await new Promise( ( resolve ) => setTimeout( resolve, 500 ) );
			}
			throw new Error( `${ project.name }: fixture site not ready at ${ url } (${ last })` );
		} )
	);
}
