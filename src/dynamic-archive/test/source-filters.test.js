/**
 * The rules of the block's `filters` attribute in the editor: ids are made
 * once, are unique within the block, and no edit changes them.
 */
import {
	addFilter,
	createFilterId,
	moveFilter,
	removeFilter,
	updateFilter,
} from '../source-filters';

describe( 'createFilterId', () => {
	it( 'uses the source id, then numbers it', () => {
		expect( createFilterId( 'author', [] ) ).toBe( 'author' );
		expect( createFilterId( 'author', [ 'author' ] ) ).toBe( 'author-2' );
		expect( createFilterId( 'author', [ 'author', 'author-2' ] ) ).toBe(
			'author-3'
		);
	} );

	it( 'counts taxonomy filters as used and keeps the id URL-safe', () => {
		expect( createFilterId( 'date', [ 'date' ] ) ).toBe( 'date-2' );
		expect( createFilterId( 'Event Ort!', [] ) ).toBe( 'event-ort' );
		expect( createFilterId( '***', [] ) ).toBe( 'filter' );
	} );
} );

describe( 'the filters attribute', () => {
	const start = addFilter(
		addFilter( [], 'author', { control: 'checkbox' }, [ 'category' ] ),
		'author',
		{ control: 'dropdown' },
		[ 'category' ]
	);

	it( 'adds entries with unique ids', () => {
		expect( start ).toEqual( [
			{ id: 'author', source: 'author', control: 'checkbox' },
			{ id: 'author-2', source: 'author', control: 'dropdown' },
		] );
	} );

	it( 'never changes an id or a source, and drops undefined settings', () => {
		expect(
			updateFilter( start, 1, {
				id: 'other',
				source: 'meta',
				label: 'Writer',
				control: undefined,
			} )[ 1 ]
		).toEqual( { id: 'author-2', source: 'author', label: 'Writer' } );
	} );

	it( 'moves and removes entries, and keeps the ids', () => {
		const moved = moveFilter( start, 1, -1 );
		expect( moved.map( ( filter ) => filter.id ) ).toEqual( [
			'author-2',
			'author',
		] );
		expect( moveFilter( start, 0, -1 ) ).toBe( start );
		expect( moveFilter( start, 1, 1 ) ).toBe( start );
		const removed = removeFilter( moved, 1 );
		expect( removed ).toEqual( [
			{ id: 'author-2', source: 'author', control: 'dropdown' },
		] );
		// A new entry does not reuse an id that is still there.
		expect( addFilter( removed, 'author' )[ 1 ].id ).toBe( 'author' );
	} );
} );
