import { defineConfig, devices } from '@playwright/test';
// Plain ESM helper shared with `pnpm playground`.
import { assertPrerequisites, root } from './tests/playground.mjs';

/**
 * One project per WordPress version, each with its own Playground server and port.
 * wp-next (nightly) is allowed to fail: `pnpm test` runs the three stable projects and
 * `pnpm test:next` runs wp-next on its own, so CI can mark that job continue-on-error.
 */
/*
 * JCORE_DA_PORT_OFFSET moves every port by that much. A second checkout of the plugin on the same
 * machine needs it: without it the run finds the first checkout's servers on these ports and
 * tests that checkout's code.
 */
const portOffset = Number( process.env.JCORE_DA_PORT_OFFSET ) || 0;
const matrix = [
	{ name: 'wp-7.0', wp: '7.0', php: '8.2', port: 9470 + portOffset },
	{ name: 'wp-7.1', wp: '7.1', php: '8.3', port: 9471 + portOffset },
	{ name: 'wp-7.2', wp: '7.2', php: '8.4', port: 9472 + portOffset },
	{ name: 'wp-next', wp: 'nightly', php: '8.4', port: 9473 + portOffset },
];

/**
 * Playwright starts every webServer entry, whatever --project says. Only start the servers of
 * the selected projects (all of them when none is selected).
 */
function selectedProjects(): string[] {
	const names: string[] = [];
	const argv = process.argv;
	for ( let i = 0; i < argv.length; i++ ) {
		if ( argv[ i ] === '--project' && argv[ i + 1 ] ) {
			names.push( argv[ i + 1 ] );
		} else if ( argv[ i ].startsWith( '--project=' ) ) {
			names.push( argv[ i ].slice( '--project='.length ) );
		}
	}
	return names;
}

const selected = selectedProjects();
const active = matrix.filter( ( entry ) => selected.length === 0 || selected.includes( entry.name ) );
// Read by tests/e2e/support/global-setup.ts, which waits until those sites are seeded.
process.env.JCORE_DA_ACTIVE_PROJECTS = JSON.stringify( active.map( ( entry ) => entry.name ) );

if ( ! process.env.JCORE_DA_SKIP_PREREQUISITES ) {
	assertPrerequisites();
}

export default defineConfig( {
	testDir: './tests/e2e',
	globalSetup: './tests/e2e/support/global-setup.ts',
	outputDir: './tests/.results/output',
	// Snapshots are shared across WordPress versions: no project name in the path.
	snapshotPathTemplate: '{testDir}/../expect/{testFileName}/{arg}{ext}',
	fullyParallel: true,
	forbidOnly: !! process.env.CI,
	/*
	 * In CI a test that fails runs once more. Playground answers one request at a time per worker,
	 * and a heavy editor test next door can hold up a navigation past the 10 s after which
	 * WordPress's router loads the page in full. A test that passes on the second try is listed
	 * as flaky in the log and the report: read that list, a real defect can hide there.
	 */
	retries: process.env.CI ? 1 : 0,
	workers: process.env.CI ? 2 : 4,
	timeout: 60_000,
	expect: { timeout: 15_000 },
	reporter: [
		[ 'list' ],
		[ 'html', { outputFolder: './tests/.results/report', open: 'never' } ],
	],
	use: {
		...devices[ 'Desktop Chrome' ],
		browserName: 'chromium',
		trace: 'retain-on-failure',
		actionTimeout: 15_000,
	},
	projects: matrix.map( ( entry ) => ( {
		name: entry.name,
		use: {
			baseURL: `http://127.0.0.1:${ entry.port }`,
		},
		metadata: { wp: entry.wp, php: entry.php },
	} ) ),
	webServer: active.map( ( entry ) => ( {
		command: `node tests/playground.mjs --wp=${ entry.wp } --php=${ entry.php } --port=${ entry.port }`,
		cwd: root,
		url: `http://127.0.0.1:${ entry.port }/wp-json/jcore-da-fixture/v1/environment`,
		timeout: 10 * 60_000,
		reuseExistingServer: ! process.env.CI,
		stdout: 'ignore',
		stderr: 'pipe',
	} ) ),
} );
