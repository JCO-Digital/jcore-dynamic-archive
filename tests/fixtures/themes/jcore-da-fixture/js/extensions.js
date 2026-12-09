/**
 * Fixture store for the custom "chips" control on /extensions/: what a theme's own control
 * does with the archive's low-level actions.
 */
import { getElement, store } from '@wordpress/interactivity';

const archive = store( 'jcore/dynamic-archive' );

store( 'jcore-da-fixture', {
	actions: {
		// One chip at a time: the "single" mode, as a radio button.
		*choose() {
			const { ref } = getElement();
			yield archive.actions.applyFilter( {
				name: ref.dataset.taxonomy,
				value: ref.dataset.term,
				mode: 'single',
			} );
		},
		// Only this term, oldest first: sets two parameters at once.
		*only() {
			const { ref } = getElement();
			yield archive.actions.navigateWith( {
				taxonomy: { [ ref.dataset.taxonomy ]: [ ref.dataset.term ] },
				sort: 'date-ASC',
			} );
		},
	},
} );
