/**
 * Query string parsing and writing, as `qs` 6.13 does it with the options the
 * archive uses, without its dependencies (about 45 KB of the view module).
 *
 * - `parse( str, arrayLimit )` is `qs.parse( str, { arrayLimit } )` with every
 *   other option at its default: `&` separates parameters (at most 1000), `+`
 *   is a space, keys nest up to five brackets deep (the rest stays one key),
 *   an index above `arrayLimit` makes an object instead of an array, repeated
 *   keys collect their values in an array, keys that would shadow an
 *   `Object.prototype` property are dropped, and arrays are compacted.
 * - `stringify( object )` is `qs.stringify( object, { encode: false } )`:
 *   indexed brackets for arrays and objects alike, nothing encoded, `null` as
 *   an empty value, `undefined` and empty arrays and objects left out.
 *
 * Both follow qs's algorithms step by step, so the URLs stay byte-identical;
 * view/test/query-string.test.ts compares them with qs itself.
 */

type Value = unknown;
type Container = Record< string, Value > | Value[];

const isArray = Array.isArray;

const has = ( object: object, key: PropertyKey ): boolean =>
	Object.prototype.hasOwnProperty.call( object, key );

const isObject = ( value: Value ): value is Container =>
	!! value && typeof value === 'object';

/** Most parameters read from one query string, as qs's `parameterLimit`. */
const PARAMETER_LIMIT = 1000;

/** How many brackets deep keys nest, as qs's `depth`. */
const DEPTH = 5;

/**
 * Decodes a key or value: `+` is a space, and a malformed escape leaves the
 * text as it is.
 *
 * @param text The encoded text.
 * @return The decoded text.
 */
const decode = ( text: string ): string => {
	const withSpaces = text.replace( /\+/g, ' ' );
	try {
		return decodeURIComponent( withSpaces );
	} catch {
		return withSpaces;
	}
};

/**
 * Splits a query string into decoded keys and values. A repeated key collects
 * its values in an array.
 *
 * @param str The query string, without `?`.
 * @return Keys (still with their brackets) to values.
 */
const parseValues = ( str: string ): Record< string, Value > => {
	const values: Record< string, Value > = Object.create( null );
	const parts = str
		.replace( /%5B/gi, '[' )
		.replace( /%5D/gi, ']' )
		.split( '&', PARAMETER_LIMIT );
	parts.forEach( ( part ) => {
		const bracketEqualsPos = part.indexOf( ']=' );
		const pos =
			bracketEqualsPos === -1
				? part.indexOf( '=' )
				: bracketEqualsPos + 1;
		const key = decode( pos === -1 ? part : part.slice( 0, pos ) );
		const value = pos === -1 ? '' : decode( part.slice( pos + 1 ) );
		values[ key ] = has( values, key )
			? ( [] as Value[] ).concat( values[ key ], value )
			: value;
	} );
	return values;
};

/**
 * Builds the nested value of one key from its bracket chain, innermost first.
 *
 * @param chain      The parent and its bracket segments.
 * @param value      The value.
 * @param arrayLimit The largest index read as an array index.
 * @return The nested value.
 */
const parseObject = (
	chain: string[],
	value: Value,
	arrayLimit: number
): Value => {
	let leaf = value;
	for ( let i = chain.length - 1; i >= 0; --i ) {
		const root = chain[ i ];
		let object: Container;
		if ( root === '[]' ) {
			object = ( [] as Value[] ).concat( leaf );
		} else {
			object = {};
			const cleanRoot =
				root.charAt( 0 ) === '[' &&
				root.charAt( root.length - 1 ) === ']'
					? root.slice( 1, -1 )
					: root;
			const index = parseInt( cleanRoot, 10 );
			if (
				! isNaN( index ) &&
				root !== cleanRoot &&
				String( index ) === cleanRoot &&
				index >= 0 &&
				index <= arrayLimit
			) {
				object = [];
				object[ index ] = leaf;
			} else if ( cleanRoot !== '__proto__' ) {
				object[ cleanRoot ] = leaf;
			}
		}
		leaf = object;
	}
	return leaf;
};

/**
 * Turns one key with brackets and its value into a nested value. A key, or a
 * segment, that names an `Object.prototype` property drops the parameter.
 *
 * @param key        The key, e.g. `a[b][0]`.
 * @param value      The value.
 * @param arrayLimit The largest index read as an array index.
 * @return The nested value, or undefined for a dropped parameter.
 */
const parseKey = (
	key: string,
	value: Value,
	arrayLimit: number
): Value | undefined => {
	if ( ! key ) {
		return undefined;
	}
	const child = /(\[[^[\]]*])/g;
	let segment = /(\[[^[\]]*])/.exec( key );
	const parent = segment ? key.slice( 0, segment.index ) : key;
	const chain: string[] = [];
	if ( parent ) {
		if ( has( Object.prototype, parent ) ) {
			return undefined;
		}
		chain.push( parent );
	}
	let depth = 0;
	// The order matters: past the limit, `segment` holds the first segment
	// left over, which then stays one key with the rest.
	while ( ( segment = child.exec( key ) ) !== null && depth < DEPTH ) {
		depth += 1;
		if ( has( Object.prototype, segment[ 1 ].slice( 1, -1 ) ) ) {
			return undefined;
		}
		chain.push( segment[ 1 ] );
	}
	if ( segment ) {
		chain.push( '[' + key.slice( segment.index ) + ']' );
	}
	return parseObject( chain, value, arrayLimit );
};

/**
 * An array as an object with its index keys, holes left out.
 *
 * @param source The array.
 * @return The object.
 */
const arrayToObject = ( source: Value[] ): Record< string, Value > => {
	const object: Record< string, Value > = {};
	for ( let i = 0; i < source.length; ++i ) {
		if ( typeof source[ i ] !== 'undefined' ) {
			object[ i ] = source[ i ];
		}
	}
	return object;
};

/**
 * Merges one parsed parameter into the values read so far.
 *
 * @param target The values so far.
 * @param source The parameter's nested value.
 * @return The merged value.
 */
const merge = ( target: Value, source: Value ): Value => {
	if ( ! source ) {
		return target;
	}
	if ( typeof source !== 'object' ) {
		if ( isArray( target ) ) {
			target.push( source );
		} else if ( isObject( target ) ) {
			if ( ! has( Object.prototype, source as PropertyKey ) ) {
				( target as Record< string, Value > )[ source as string ] =
					true;
			}
		} else {
			return [ target, source ];
		}
		return target;
	}
	if ( ! isObject( target ) ) {
		return ( [ target ] as Value[] ).concat( source );
	}
	if ( isArray( target ) && isArray( source ) ) {
		source.forEach( ( item, i ) => {
			if ( has( target, i ) ) {
				const targetItem = target[ i ];
				if ( isObject( targetItem ) && isObject( item ) ) {
					target[ i ] = merge( targetItem, item );
				} else {
					target.push( item );
				}
			} else {
				target[ i ] = item;
			}
		} );
		return target;
	}
	const mergeTarget = (
		isArray( target ) ? arrayToObject( target ) : target
	) as Record< string, Value >;
	const sourceObject = source as Record< string, Value >;
	return Object.keys( sourceObject ).reduce( ( acc, key ) => {
		acc[ key ] = has( acc, key )
			? merge( acc[ key ], sourceObject[ key ] )
			: sourceObject[ key ];
		return acc;
	}, mergeTarget );
};

/**
 * Removes the holes of every array in a parsed value, innermost first.
 *
 * @param value The parsed value.
 * @return The same value.
 */
const compact = < T >( value: T ): T => {
	const queue: { obj: Record< string, Value >; prop: string }[] = [
		{ obj: { o: value }, prop: 'o' },
	];
	const refs: Value[] = [];
	for ( let i = 0; i < queue.length; ++i ) {
		const object = queue[ i ].obj[ queue[ i ].prop ] as Record<
			string,
			Value
		>;
		Object.keys( object ).forEach( ( key ) => {
			const item = object[ key ];
			if (
				typeof item === 'object' &&
				item !== null &&
				refs.indexOf( item ) === -1
			) {
				queue.push( { obj: object, prop: key } );
				refs.push( item );
			}
		} );
	}
	while ( queue.length > 1 ) {
		const item = queue.pop()!;
		const object = item.obj[ item.prop ];
		if ( isArray( object ) ) {
			item.obj[ item.prop ] = object.filter(
				( _, j ) => typeof object[ j ] !== 'undefined'
			);
		}
	}
	return value;
};

/**
 * Parses a query string as `qs.parse( str, { arrayLimit } )` does.
 *
 * @param str        The query string, without `?`.
 * @param arrayLimit The largest index read as an array index (qs: 20).
 * @return The parameters.
 */
export const parse = (
	str: string,
	arrayLimit = 20
): Record< string, unknown > => {
	if ( ! str ) {
		return {};
	}
	const values = parseValues( str );
	let object: Value = {};
	Object.keys( values ).forEach( ( key ) => {
		object = merge( object, parseKey( key, values[ key ], arrayLimit ) );
	} );
	return compact( object ) as Record< string, unknown >;
};

/**
 * Writes one value and everything nested in it.
 *
 * @param value     The value.
 * @param prefix    Its key, brackets included.
 * @param ancestors The objects it is nested in, to refuse a cycle as qs does.
 * @return The `key=value` pairs.
 */
const stringifyValue = (
	value: Value,
	prefix: string,
	ancestors: Value[]
): string[] => {
	let item = value;
	if ( item instanceof Date ) {
		item = item.toISOString();
	}
	if ( item === null ) {
		item = '';
	}
	const type = typeof item;
	if (
		type === 'string' ||
		type === 'number' ||
		type === 'boolean' ||
		type === 'symbol' ||
		type === 'bigint'
	) {
		return [ prefix + '=' + String( item ) ];
	}
	if ( type === 'undefined' ) {
		return [];
	}
	if ( ancestors.indexOf( item ) !== -1 ) {
		throw new RangeError( 'Cyclic object value' );
	}
	const object = item as Record< string, Value >;
	const pairs: string[] = [];
	Object.keys( object ).forEach( ( key ) => {
		pairs.push(
			...stringifyValue( object[ key ], prefix + '[' + key + ']', [
				...ancestors,
				item,
			] )
		);
	} );
	return pairs;
};

/**
 * Writes a query string as `qs.stringify( object, { encode: false } )` does.
 *
 * @param object The parameters.
 * @return The query string, without `?`.
 */
export const stringify = ( object: unknown ): string => {
	if ( typeof object !== 'object' || object === null ) {
		return '';
	}
	const pairs: string[] = [];
	const params = object as Record< string, Value >;
	Object.keys( params ).forEach( ( key ) => {
		pairs.push( ...stringifyValue( params[ key ], key, [ params ] ) );
	} );
	return pairs.join( '&' );
};
