import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire( import.meta.url );
const { preset, ...wordpressConfig } = require(
	'@wordpress/scripts/config/jest-unit.config.js'
);
const presetConfig = require(
	require.resolve( `${ preset }/jest-preset.js`, {
		paths: [ require.resolve( '@wordpress/scripts/package.json' ) ],
	} )
);

/**
 * Unit tests for the front-end modules (`pnpm test:unit`), on the Jest setup
 * of @wordpress/scripts.
 *
 * - The preset is read from @wordpress/scripts' own dependencies, because pnpm
 *   does not hoist it to the root node_modules where Jest would look for it.
 * - Only src/ is searched, and only for *.test.* files: tests/ holds the
 *   Playwright suite and the fixture theme's vendor directory, and test/
 *   directories hold shared helpers.
 * - `prettierPath: null` lets Jest 29 write inline snapshots without
 *   Prettier; it supports Prettier 2 only, and the toolchain ships 3.
 */
export default {
	...presetConfig,
	...wordpressConfig,
	rootDir: dirname( fileURLToPath( import.meta.url ) ),
	roots: [ '<rootDir>/src' ],
	testMatch: [ '**/?(*.)test.[jt]s?(x)' ],
	prettierPath: null,
};
