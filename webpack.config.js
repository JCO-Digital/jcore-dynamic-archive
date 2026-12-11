import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import wordpressConfig from '@wordpress/scripts/config/webpack.config.js';

const root = dirname( fileURLToPath( import.meta.url ) );

/**
 * Lets the block sources import the shared editor code as `@/shared/…`.
 *
 * The root package.json says `"type": "module"` for the test tooling, which
 * would make webpack require file extensions in every import under src/; the
 * extra rule keeps the usual extensionless imports working.
 *
 * @param {Object} config A webpack config from @wordpress/scripts.
 * @return {Object} The config with the alias.
 */
const withSharedAlias = ( config ) => ( {
	...config,
	module: {
		...config.module,
		rules: [
			...( config.module?.rules ?? [] ),
			{ test: /\.m?jsx?$/, resolve: { fullySpecified: false } },
		],
	},
	resolve: {
		...config.resolve,
		alias: {
			...config.resolve?.alias,
			'@/shared': resolve( root, 'src/shared' ),
		},
	},
} );

// With --experimental-modules, @wordpress/scripts returns one config for the
// classic scripts and one for the script modules (view.js).
export default Array.isArray( wordpressConfig )
	? [
			withSharedAlias( wordpressConfig[ 0 ] ),
			withSharedAlias( { ...wordpressConfig[ 1 ], target: [ 'web' ] } ),
	  ]
	: withSharedAlias( wordpressConfig );
