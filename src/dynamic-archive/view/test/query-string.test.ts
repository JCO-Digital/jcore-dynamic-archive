/**
 * view/query-string.ts replaces qs in the view module. qs stays a development
 * dependency only so these tests can compare the two: every case must give
 * the same result as qs 6.13 with the options url-state.ts used
 * (`qs.parse( str )`, `qs.parse( str, { arrayLimit: 1000 } )` and
 * `qs.stringify( object, { encode: false } )`). The URL expectations in the
 * other tests cover the archive's own parameters; these cover what else a
 * query string can hold, since the archive writes every parameter of the page
 * back.
 */
import qs from 'qs';
import { parse, stringify } from '../query-string';

/**
 * A value's shape with the details toEqual would not tell apart: arrays from
 * objects with index keys, key order, holes and the value types.
 *
 * @param value A value.
 * @return Its canonical form.
 */
const shape = ( value: unknown ): unknown => {
	if ( value && typeof value === 'object' ) {
		return {
			kind: Array.isArray( value ) ? 'array' : 'object',
			length: Array.isArray( value ) ? value.length : undefined,
			proto: [ Object.prototype, Array.prototype, null ].indexOf(
				Object.getPrototypeOf( value )
			),
			entries: Object.keys( value ).map( ( key ) => [
				key,
				shape( ( value as Record< string, unknown > )[ key ] ),
			] ),
		};
	}
	return [ typeof value, String( value ) ];
};

const expectSameParse = ( str: string ) => {
	expect( shape( parse( str ) ) ).toEqual( shape( qs.parse( str ) ) );
	expect( shape( parse( str, 1000 ) ) ).toEqual(
		shape( qs.parse( str, { arrayLimit: 1000 } ) )
	);
};

const expectSameStringify = ( object: unknown ) => {
	expect( stringify( object ) ).toBe(
		qs.stringify( object, { encode: false } )
	);
};

/** Query strings that exercise one rule of qs.parse each. */
const queryStrings = [
	'',
	'a',
	'a=',
	'=b',
	'=',
	'&',
	'&&a=1&&',
	'a=1&b=2',
	'a=1&a=2&a=3',
	'a[]=1&a[]=2',
	'a[0]=1&a[1]=2',
	'a[1]=b&a[0]=a',
	'a[0]=1&a=2',
	'a=2&a[0]=1',
	'a[b]=1&a=2',
	'a=2&a[b]=1',
	'a[]=1&a[b]=2',
	'a[b]=2&a[]=1',
	'a[0][b]=1&a[0][c]=2',
	'a[0][b]=1&a[1][b]=2&a[0][c]=3',
	'a[0]=x&a[0]=y',
	'a[0][b]=1&a[0]=2',
	'a[20]=x',
	'a[21]=x',
	'a[5]=x&a[1]=y',
	'a[999]=x&a[1000]=y&a[1001]=z',
	'a[-1]=x',
	'a[01]=x',
	'a[1.5]=x',
	'a[ 1]=x',
	'a[]',
	'a[]=',
	'[]=x',
	'[a]=x',
	'[0]=x',
	']=x',
	'a]=x',
	'a[=x',
	'a[b=x',
	'a[b]c=x',
	'a[b]c[d]=x',
	'a[b][c][d][e][f]=x',
	'a[b][c][d][e][f][g]=x',
	'a[b][c][d][e][f][g][h]=x',
	'a[[b]]=x',
	'a[b]]=x',
	'a[]b]=x',
	'a=b=c',
	'a[b]=c=d',
	'a[b]=c]=d',
	'a]=b]=c',
	'a%5Bb%5D=c',
	'a%5bb%5d=c',
	'a%5B%5D=1&a%5B%5D=2',
	'a%20b=c%20d',
	'a+b=c+d',
	'a%2Bb=c%2Bd',
	'a=%',
	'a=%2',
	'a=%E0%A4%A',
	'%=a',
	'a=%C3%A4&%C3%A4=b',
	'a=ä&ä[ö]=b',
	'a=%26&b=%3D&c=%23',
	'a.b=c',
	'a[b.c]=d',
	'__proto__=x',
	'__proto__[a]=x',
	'a[__proto__]=x',
	'a[__proto__][b]=x',
	'toString=x',
	'hasOwnProperty=x',
	'constructor[prototype][x]=1',
	'a[toString]=x',
	'a[b][hasOwnProperty]=x',
	'a[]=toString',
	'a[0]=1&a=toString',
	'a[b]=1&a=c',
	'a[b]=1&a=toString',
	'a=1&a[b]=c&a=2',
	'a[0]=&a[1]=',
	'a[1]=x',
	'a[2]=x&a[0]=y',
	'0=a&1=b',
	'1=b&0=a&b=c&10=d',
	'a[1][b]=x&a[0][b]=y',
	'a[b][]=1&a[b][]=2&a[c]=3',
	'dynamic-archive-all-taxonomy[category][0]=10&dynamic-archive-all-sort=',
	'dynamic-archive-all-taxonomy[category][]=10&dynamic-archive-all-taxonomy[category][]=11',
	'dynamic-archive-1-filter[city][0]=New%20York%20%26%20Co&dynamic-archive-1-filter[date][from]=2026-01-01',
	'utm_source=news&utm_medium=email&fbclid=abc&dynamic-archive-all-search=a+b',
];

describe( 'parse', () => {
	it.each( queryStrings )( 'reads %p as qs does', ( str ) => {
		expectSameParse( str );
	} );

	it( 'keeps at most 1000 parameters, as qs does', () => {
		const str = Array.from(
			{ length: 1005 },
			( _, i ) => `p${ i }=${ i }`
		).join( '&' );
		expectSameParse( str );
		expect( Object.keys( parse( str ) ) ).toHaveLength( 1000 );
	} );

	it( 'reads a list of more than 20 values as an object, and as a list with a larger limit', () => {
		const str = Array.from(
			{ length: 25 },
			( _, i ) => `a[${ i }]=${ i }`
		).join( '&' );
		expectSameParse( str );
		expect( Array.isArray( parse( str ).a ) ).toBe( false );
		expect( Array.isArray( parse( str, 1000 ).a ) ).toBe( true );
	} );
} );

/** Values that exercise one rule of qs.stringify each. */
const objects: unknown[] = [
	undefined,
	null,
	'a=b',
	42,
	{},
	{ a: 'b' },
	{ a: '' },
	{ a: null },
	{ a: undefined },
	{ a: 0, b: false, c: true, d: 1.5, e: -1 },
	{ a: BigInt( 10 ) },
	{ a: [] },
	{ a: {} },
	{ a: [ '1', '2' ] },
	{ a: [ [ '1' ], [ '2', '3' ] ] },
	{ a: { b: { c: { d: { e: { f: { g: 'deep' } } } } } } },
	{ a: [ 'x', undefined, null, '' ] },
	// eslint-disable-next-line no-sparse-arrays
	{ a: [ 'x', , 'z' ] },
	{ a: Object.assign( [ 'x' ], { named: 'y' } ) },
	{ a: { 0: 'x', 1: 'y' } },
	{ a: { 1: 'y', 0: 'x', b: 'z' } },
	{ 1: 'b', 0: 'a', b: 'c' },
	{ a: new Date( Date.UTC( 2026, 0, 2, 3, 4, 5 ) ) },
	{ a: [ new Date( 0 ) ] },
	{ a: () => 'x' },
	{ 'a b': 'c d', 'ä[ö]': 'ü&=#' },
	{ a: { 'b]': { '[c': 'd' } } },
	{
		'dynamic-archive-all-taxonomy': { category: [ '10', '11' ] },
		'dynamic-archive-all-sort': '',
		'dynamic-archive-all-search': undefined,
	},
];

describe( 'stringify', () => {
	it.each( objects.map( ( object ) => [ object ] ) )(
		'writes %p as qs does',
		( object ) => {
			expectSameStringify( object );
		}
	);

	it( 'writes an object it meets twice, but refuses a cycle, as qs does', () => {
		const shared = { b: 'c' };
		expectSameStringify( { a: shared, d: [ shared, shared ] } );
		const cyclic: Record< string, unknown > = { a: 'b' };
		cyclic.self = { back: cyclic };
		expect( () => stringify( cyclic ) ).toThrow( 'Cyclic object value' );
		expect( () => qs.stringify( cyclic, { encode: false } ) ).toThrow(
			'Cyclic object value'
		);
	} );

	it.each( queryStrings )(
		'writes back what it read from %p as qs does',
		( str ) => {
			expect( stringify( parse( str ) ) ).toBe(
				qs.stringify( qs.parse( str ), { encode: false } )
			);
		}
	);
} );

describe( 'random query strings', () => {
	/**
	 * A small seeded generator, so a failure can be replayed.
	 *
	 * @param seed The seed.
	 * @return The next number in [0, 1) on each call.
	 */
	const random = ( seed: number ) => () => {
		seed = ( seed * 1103515245 + 12345 ) % 2147483648;
		return seed / 2147483648;
	};
	const pieces = [
		'a',
		'b',
		'c',
		'0',
		'1',
		'21',
		'[',
		']',
		'[]',
		'[0]',
		'[1]',
		'[2]',
		'[20]',
		'[21]',
		'[a]',
		'[b]',
		'[a][b]',
		'=',
		'&',
		'%5B',
		'%5D',
		'%',
		'%2',
		'%41',
		'%C3%A4',
		'+',
		'.',
		'ä',
		'__proto__',
		'toString',
		'[constructor]',
	];

	it( 'reads and writes 3000 random query strings as qs does', () => {
		const next = random( 2026 );
		for ( let i = 0; i < 3000; i++ ) {
			const length = 1 + Math.floor( next() * 12 );
			let str = '';
			for ( let j = 0; j < length; j++ ) {
				str += pieces[ Math.floor( next() * pieces.length ) ];
			}
			expectSameParse( str );
			expect( stringify( parse( str ) ) ).toBe(
				qs.stringify( qs.parse( str ), { encode: false } )
			);
		}
	} );
} );
