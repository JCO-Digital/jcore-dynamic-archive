/**
 * The editor settings of the block's `filters` attribute: the author, date
 * and meta filters shown after the taxonomy filters.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import {
	Button,
	SelectControl,
	TextControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- VStack and HStack are the layout stacks core's own block settings use; there is no stable replacement in WordPress 7.0 to 7.2.
	__experimentalVStack as VStack,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- VStack and HStack are the layout stacks core's own block settings use; there is no stable replacement in WordPress 7.0 to 7.2.
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { chevronDown, chevronUp, trash } from '@wordpress/icons';
import {
	controlMode,
	filterControlOptions,
	filterSourceOptions,
} from './registry';
import {
	addFilter,
	dateControls,
	dateShows,
	moveFilter,
	showDate,
	removeFilter,
	updateFilter,
} from './source-filters';

/**
 * One `filters` entry.
 *
 * @param {Object}   props          Component props.
 * @param {Object}   props.filter   The entry.
 * @param {number}   props.index    Its position.
 * @param {number}   props.count    The number of entries.
 * @param {string}   props.label    The source's label.
 * @param {Function} props.onChange Changes the entry's settings.
 * @param {Function} props.onMove   Moves the entry by -1 or 1.
 * @param {Function} props.onRemove Removes the entry.
 * @return {Element} The settings.
 */
const SourceFilter = ( {
	filter,
	index,
	count,
	label,
	onChange,
	onMove,
	onRemove,
} ) => {
	const sourceControls = filterControlOptions( filter.source );
	const shows =
		filter.source === 'date' ? dateShows( filter, controlMode ) : null;
	const controls = shows
		? dateControls( sourceControls, shows, controlMode )
		: sourceControls;
	return (
		<VStack
			className="jcore-source-filter"
			data-filter-id={ filter.id }
			spacing={ 2 }
		>
			<HStack>
				<strong className="jcore-source-filter__title">
					{ sprintf(
						/* translators: 1: filter source label, 2: filter id. */
						__( '%1$s (%2$s)', 'jcore-dynamic-archive' ),
						label,
						filter.id
					) }
				</strong>
				<HStack expanded={ false } spacing={ 0 }>
					<Button
						icon={ chevronUp }
						label={ __( 'Move up', 'jcore-dynamic-archive' ) }
						size="small"
						disabled={ index === 0 }
						accessibleWhenDisabled
						onClick={ () => onMove( -1 ) }
					/>
					<Button
						icon={ chevronDown }
						label={ __( 'Move down', 'jcore-dynamic-archive' ) }
						size="small"
						disabled={ index === count - 1 }
						accessibleWhenDisabled
						onClick={ () => onMove( 1 ) }
					/>
					<Button
						icon={ trash }
						label={ __( 'Remove filter', 'jcore-dynamic-archive' ) }
						size="small"
						isDestructive
						onClick={ onRemove }
					/>
				</HStack>
			</HStack>
			<TextControl
				label={ __( 'Label', 'jcore-dynamic-archive' ) }
				value={ filter.label ?? '' }
				onChange={ ( value ) =>
					onChange( { label: value === '' ? undefined : value } )
				}
				__next40pxDefaultSize
			/>
			{ filter.source === 'meta' && (
				<TextControl
					label={ __( 'Meta key', 'jcore-dynamic-archive' ) }
					help={ __(
						'The custom field to filter by. It works only when the theme allows it with the jcore_dynamic_archive_filterable_meta_keys filter.',
						'jcore-dynamic-archive'
					) }
					value={ filter.key ?? '' }
					onChange={ ( value ) =>
						onChange( { key: value === '' ? undefined : value } )
					}
					__next40pxDefaultSize
				/>
			) }
			{ shows && (
				<SelectControl
					label={ __( 'Show', 'jcore-dynamic-archive' ) }
					value={ shows }
					options={ [
						{
							label: __( 'Years', 'jcore-dynamic-archive' ),
							value: 'year',
						},
						{
							label: __( 'Months', 'jcore-dynamic-archive' ),
							value: 'month',
						},
						{
							label: __( 'Date range', 'jcore-dynamic-archive' ),
							value: 'range',
						},
					] }
					onChange={ ( value ) =>
						onChange(
							showDate(
								filter,
								value,
								sourceControls,
								controlMode
							)
						)
					}
					__next40pxDefaultSize
				/>
			) }
			<SelectControl
				label={ __( 'Filter type', 'jcore-dynamic-archive' ) }
				value={ filter.control ?? controls[ 0 ]?.value }
				options={ controls }
				onChange={ ( value ) => onChange( { control: value } ) }
				__next40pxDefaultSize
			/>
		</VStack>
	);
};

/**
 * The list of `filters` entries and the form that adds one.
 *
 * @param {Object}   props               Component props.
 * @param {Array}    props.filters       The `filters` attribute.
 * @param {string[]} props.taxonomies    The `taxonomies` attribute.
 * @param {Function} props.setAttributes Updates block attributes.
 * @return {Element} The settings.
 */
export default function SourceFilters( {
	filters,
	taxonomies,
	setAttributes,
} ) {
	const sources = filterSourceOptions();
	const [ source, setSource ] = useState( sources[ 0 ]?.value ?? '' );
	if ( sources.length === 0 ) {
		return null;
	}
	const entries = Array.isArray( filters ) ? filters : [];
	const save = ( next ) => setAttributes( { filters: next } );
	const labelOf = ( id ) =>
		sources.find( ( option ) => option.value === id )?.label ?? id;

	return (
		<VStack className="jcore-source-filters" spacing={ 4 }>
			<p>{ __( 'More filters', 'jcore-dynamic-archive' ) }</p>
			{ entries.map( ( filter, index ) => (
				<SourceFilter
					key={ filter.id ?? index }
					filter={ filter }
					index={ index }
					count={ entries.length }
					label={ labelOf( filter.source ) }
					onChange={ ( changes ) =>
						save( updateFilter( entries, index, changes ) )
					}
					onMove={ ( offset ) =>
						save( moveFilter( entries, index, offset ) )
					}
					onRemove={ () => save( removeFilter( entries, index ) ) }
				/>
			) ) }
			<HStack alignment="bottom">
				<SelectControl
					label={ __( 'Filter source', 'jcore-dynamic-archive' ) }
					value={ source }
					options={ sources }
					onChange={ setSource }
					__next40pxDefaultSize
				/>
				<Button
					variant="secondary"
					__next40pxDefaultSize
					onClick={ () =>
						save(
							addFilter(
								entries,
								source,
								{
									control:
										filterControlOptions( source )[ 0 ]
											?.value,
								},
								taxonomies
							)
						)
					}
				>
					{ __( 'Add filter', 'jcore-dynamic-archive' ) }
				</Button>
			</HStack>
		</VStack>
	);
}
