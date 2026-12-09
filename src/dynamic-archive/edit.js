/**
 * Hooks
 */
import { __ } from '@wordpress/i18n';
import { useEffect, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import {
	InspectorControls,
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import { settings, layout, funnel } from '@wordpress/icons';

/**
 * Components
 */
import { ServerSideRender } from '@wordpress/server-side-render';
import {
	PanelBody,
	ToggleControl,
	SelectControl,
	TextControl,
	RangeControl,
	CheckboxControl,
	FlexItem,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- VStack and HStack are the layout stacks core's own block settings use; there is no stable replacement in WordPress 7.0 to 7.2.
	__experimentalVStack as VStack,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- VStack and HStack are the layout stacks core's own block settings use; there is no stable replacement in WordPress 7.0 to 7.2.
	__experimentalHStack as HStack,
	Spinner,
	Disabled,
} from '@wordpress/components';
import useQueryContextFromTemplate from '@/shared/useQueryContextFromTemplate';
/**
 * Styles
 */
import './editor.scss';
import './style.scss';
import ToggleWrapper from '@/shared/components/ToggleWrapper';
import usePostTypes from '@/shared/usePostTypes';
import useSiteSetting from '@/shared/useSiteSetting';
import useTaxonomies from '@/shared/useTaxonomies';
import TaxonomyPicker from '@/shared/components/TaxonomyPicker';

/**
 * Makes a new instance id. The id ends up in the archive's URL parameters
 * (dynamic-archive-{id}-taxonomy and so on), so it is short and URL-safe.
 *
 * @return {string} Eight random characters from a-z and 0-9.
 */
const createInstanceId = () =>
	Math.random().toString( 36 ).slice( 2, 10 ).padEnd( 8, '0' );

/**
 * The edit function describes the structure of your block in the context of the
 * editor. This represents what the editor will render when the block is used.
 *
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-edit-save/#edit
 *
 * @param {Object}   props               Block edit props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Updates block attributes.
 * @param {Object}   props.context       Block context from the parent query.
 * @param {string}   props.clientId      The block's client id in the editor.
 *
 * @return {Element} Element to render.
 */
export default function Edit( {
	attributes,
	setAttributes,
	context,
	clientId,
} ) {
	const {
		hideChildren,
		postType,
		perPage,
		columns,
		masonryGrid,
		showPagination,
		showAllLanguages,
		infiniteScroll,
		sticky,
		filterTypes,
		filterTypesChild,
		forcedCategories,
		taxonomies,
		hierarchicalFilter,
		inherit,
		showSort,
		sortOptions,
		search,
		instanceId,
	} = attributes;
	const { isSingular } = useQueryContextFromTemplate( context.templateSlug );

	useEffect( () => {
		if ( isSingular === true && inherit ) {
			setAttributes( { inherit: false } );
		}
	}, [ isSingular, inherit, setAttributes ] );

	// The instance id names the archive's URL parameters, so shared and
	// bookmarked filter links depend on it: an id that is set is kept. Only a
	// block without an id, or a later copy of a block whose id another Dynamic
	// Archive block earlier in the editor already uses, gets a new one.
	const isDuplicateId = useSelect(
		( select ) => {
			if ( ! instanceId ) {
				return false;
			}
			const {
				getBlockAttributes,
				getBlockName,
				getClientIdsWithDescendants,
			} = select( blockEditorStore );
			const firstWithId = getClientIdsWithDescendants().find(
				( id ) =>
					getBlockName( id ) === 'jcore/dynamic-archive' &&
					getBlockAttributes( id )?.instanceId === instanceId
			);
			return firstWithId !== undefined && firstWithId !== clientId;
		},
		[ instanceId, clientId ]
	);

	useEffect( () => {
		if ( ! instanceId || isDuplicateId ) {
			setAttributes( { instanceId: createInstanceId() } );
		}
	}, [ instanceId, isDuplicateId, setAttributes ] );

	// BEGIN: Post Types
	const { postTypes, loading: postTypeLoading } = usePostTypes();

	const isPostTypeHierarchical = postTypes
		.filter( ( p ) => p.slug === postType )
		.some( ( p ) => {
			return p.hierarchical;
		} );

	const handlePostTypeChange = ( value ) => {
		setAttributes( {
			postType: value,
			taxonomies: [],
			filterTypes: {},
			filterTypesChild: {},
			hierarchicalFilter: {},
			forcedCategories: {},
		} );
	};
	// END: Post Types

	// BEGIN: Per Page
	const _sitePerPage = useSiteSetting( 'posts_per_page', 5 );
	useEffect( () => {
		if ( attributes.perPage ) {
			return;
		}
		setAttributes( { perPage: _sitePerPage } );
	}, [ _sitePerPage ] );
	// END: Per Page

	// BEGIN: Order
	const { order, orderBy } = attributes;
	const orderOptions = [
		{ label: __( 'Ascending', 'jcore-dynamic-archive' ), value: 'ASC' },
		{ label: __( 'Descending', 'jcore-dynamic-archive' ), value: 'DESC' },
	];
	const orderByOptions = [
		{ label: __( 'Date', 'jcore-dynamic-archive' ), value: 'date' },
		{ label: __( 'Title', 'jcore-dynamic-archive' ), value: 'post_title' },
		{ label: __( 'Modified', 'jcore-dynamic-archive' ), value: 'modified' },
		{ label: __( 'Author', 'jcore-dynamic-archive' ), value: 'author' },
		{ label: __( 'ID', 'jcore-dynamic-archive' ), value: 'ID' },
		{
			label: __( 'Menu order', 'jcore-dynamic-archive' ),
			value: 'menu_order',
		},
	];
	// END: Order

	// BEGIN: Taxonomies
	const [ taxonomyOptions, setTaxonomyOptions ] = useState( [] );

	const { taxonomies: _taxonomies, loading: taxonomiesLoading } =
		useTaxonomies( postType );

	useEffect( () => {
		if ( _taxonomies ) {
			const filteredTaxonomies = _taxonomies.map( ( taxonomy ) => ( {
				label: taxonomy.name,
				value: taxonomy.slug,
				id: taxonomy.slug,
				hierarchical: taxonomy.hierarchical,
			} ) );
			setTaxonomyOptions( filteredTaxonomies ?? [] );
			const newStoredTaxonomies = taxonomies.filter( ( taxonomy ) =>
				filteredTaxonomies.map( ( t ) => t.value ).includes( taxonomy )
			);
			// Only write when a stored taxonomy is gone, so opening a post
			// does not mark it as changed.
			if ( newStoredTaxonomies.length !== taxonomies.length ) {
				setAttributes( { taxonomies: newStoredTaxonomies } );
			}
		} else {
			setTaxonomyOptions( [] );
		}
	}, [ _taxonomies ] );

	const availableSortOptions = [
		{
			label: __( 'Date ↓', 'jcore-dynamic-archive' ),
			value: 'date-DESC',
		},
		{
			label: __( 'Date ↑', 'jcore-dynamic-archive' ),
			value: 'date-ASC',
		},
		{
			label: __( 'Title ↑', 'jcore-dynamic-archive' ),
			value: 'title-ASC',
		},
		{
			label: __( 'Title ↓', 'jcore-dynamic-archive' ),
			value: 'title-DESC',
		},
		...taxonomyOptions.flatMap( ( t ) => [
			{
				label: `${ t.label } ↑`,
				value: `tax:${ t.value }-ASC`,
			},
			{
				label: `${ t.label } ↓`,
				value: `tax:${ t.value }-DESC`,
			},
		] ),
	];

	const filterTypesOptions = [
		{ label: __( 'Checkbox', 'jcore-dynamic-archive' ), value: 'checkbox' },
		{ label: __( 'Radio', 'jcore-dynamic-archive' ), value: 'radio' },
		{ label: __( 'Dropdown', 'jcore-dynamic-archive' ), value: 'dropdown' },
		{
			label: __( 'Multiselect', 'jcore-dynamic-archive' ),
			value: 'multiselect',
		},
	];

	return (
		<>
			<InspectorControls>
				<PanelBody
					title={ __( 'Settings', 'jcore-dynamic-archive' ) }
					icon={ postTypeLoading ? <Spinner size={ 5 } /> : settings }
				>
					{ ! isSingular && (
						<ToggleControl
							label={ __(
								'Inherit settings from query',
								'jcore-dynamic-archive'
							) }
							checked={ inherit }
							onChange={ ( checked ) =>
								setAttributes( { inherit: checked } )
							}
						/>
					) }
					<VStack
						spacing={ 4 }
						className={ 'jcore__dynamic-archive-post-type' }
					>
						<HStack
							spacing={ 2 }
							className="jcore__dynamic-archive-post-type__row"
						>
							{ ! inherit && (
								<SelectControl
									label={ __(
										'Post Type',
										'jcore-dynamic-archive'
									) }
									value={ postType }
									options={ postTypes.map( ( type ) => ( {
										label: type.name,
										value: type.slug,
									} ) ) }
									onChange={ handlePostTypeChange }
									__next40pxDefaultSize
								/>
							) }
							{ postTypeLoading && <Spinner /> }
						</HStack>
						{ ! inherit && isPostTypeHierarchical && (
							<ToggleControl
								label={ __(
									'Hide children',
									'jcore-dynamic-archive'
								) }
								checked={ hideChildren }
								onChange={ ( checked ) =>
									setAttributes( { hideChildren: checked } )
								}
							/>
						) }
						<ToggleControl
							label={ __(
								'Show all languages',
								'jcore-dynamic-archive'
							) }
							checked={ showAllLanguages }
							onChange={ ( checked ) =>
								setAttributes( { showAllLanguages: checked } )
							}
						/>
					</VStack>
					<ToggleWrapper
						label={ __(
							'Show pagination',
							'jcore-dynamic-archive'
						) }
						checked={ showPagination }
						setAttributes={ setAttributes }
						attributeName="showPagination"
					>
						<ToggleControl
							label={ __(
								'Infinite scroll',
								'jcore-dynamic-archive'
							) }
							checked={ infiniteScroll }
							onChange={ ( checked ) =>
								setAttributes( { infiniteScroll: checked } )
							}
						/>
					</ToggleWrapper>
					{ ! inherit && (
						<>
							<SelectControl
								label={ __( 'Order', 'jcore-dynamic-archive' ) }
								value={ order }
								options={ orderOptions }
								onChange={ ( value ) =>
									setAttributes( { order: value } )
								}
								__next40pxDefaultSize
							/>
							<SelectControl
								label={ __(
									'Order by',
									'jcore-dynamic-archive'
								) }
								value={ orderBy }
								options={ orderByOptions }
								onChange={ ( value ) =>
									setAttributes( { orderBy: value } )
								}
								__next40pxDefaultSize
							/>
							{ postType === 'post' && (
								<SelectControl
									label={ __(
										'Sticky post behavior',
										'jcore-dynamic-archive'
									) }
									options={ [
										{
											label: __(
												'Include',
												'jcore-dynamic-archive'
											),
											value: 'include',
										},
										{
											label: __(
												'Exclude',
												'jcore-dynamic-archive'
											),
											value: 'exclude',
										},
										{
											label: __(
												'Only',
												'jcore-dynamic-archive'
											),
											value: 'only',
										},
									] }
									onChange={ ( value ) =>
										setAttributes( { sticky: value } )
									}
									value={ sticky }
									__next40pxDefaultSize
								/>
							) }
						</>
					) }
				</PanelBody>
				<PanelBody
					title={ __( 'Layout', 'jcore-dynamic-archive' ) }
					icon={ layout }
				>
					<ToggleControl
						label={ __( 'Masonry Grid', 'jcore-dynamic-archive' ) }
						checked={ masonryGrid }
						onChange={ ( checked ) =>
							setAttributes( { masonryGrid: checked } )
						}
					/>
					<RangeControl
						label={ __( 'Columns', 'jcore-dynamic-archive' ) }
						value={ columns || 3 }
						onChange={ ( value ) => {
							if ( isNaN( parseInt( value ) ) ) {
								return;
							}
							setAttributes( { columns: parseInt( value ) } );
						} }
						min={ 1 }
						max={ 4 }
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __(
							'Posts per Page',
							'jcore-dynamic-archive'
						) }
						value={ perPage || _sitePerPage }
						onChange={ ( value ) => {
							if ( isNaN( parseInt( value ) ) ) {
								return;
							}
							setAttributes( { perPage: parseInt( value ) } );
						} }
						type="number"
						min={ 1 }
						max={ 100 }
						__next40pxDefaultSize
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Sorting', 'jcore-dynamic-archive' ) }
					icon="sort"
				>
					<ToggleControl
						label={ __( 'Show sorting', 'jcore-dynamic-archive' ) }
						checked={ showSort }
						onChange={ ( checked ) =>
							setAttributes( { showSort: checked } )
						}
					/>
					{ showSort && (
						<VStack>
							<p>
								{ __(
									'Options to show in dropdown',
									'jcore-dynamic-archive'
								) }
							</p>
							{ availableSortOptions.map( ( option ) => (
								<CheckboxControl
									key={ option.value }
									label={ option.label }
									checked={ sortOptions.includes(
										option.value
									) }
									onChange={ ( checked ) => {
										const newOptions = checked
											? [ ...sortOptions, option.value ]
											: sortOptions.filter(
													( v ) => v !== option.value
											  );
										setAttributes( {
											sortOptions: newOptions,
										} );
									} }
								/>
							) ) }
						</VStack>
					) }
				</PanelBody>
				{ ! inherit && (
					<PanelBody
						title={ __( 'Filters', 'jcore-dynamic-archive' ) }
						icon={
							taxonomiesLoading ? <Spinner size={ 5 } /> : funnel
						}
					>
						<ToggleWrapper
							label={ __(
								'Text search',
								'jcore-dynamic-archive'
							) }
							checked={ search }
							setAttributes={ setAttributes }
							attributeName="search"
						>
							<TextControl
								label={ __(
									'Text search label',
									'jcore-dynamic-archive'
								) }
								value={ attributes.searchLabel }
								onChange={ ( value ) =>
									setAttributes( { searchLabel: value } )
								}
								__next40pxDefaultSize
							/>
						</ToggleWrapper>
						{ ! taxonomiesLoading && (
							<>
								{ taxonomyOptions.length > 0 && (
									<p>Filters to show</p>
								) }
								{ taxonomyOptions.length === 0 && (
									<p>
										No filters available for selected post
										type
									</p>
								) }
								<VStack>
									{ taxonomyOptions.map( ( taxonomy ) => (
										<FlexItem
											key={ taxonomy.id }
											className={ 'jcore-taxonomy-item' }
										>
											<CheckboxControl
												label={ taxonomy.label }
												checked={ taxonomies.includes(
													taxonomy.value
												) }
												onChange={ () =>
													setAttributes( {
														taxonomies:
															taxonomies.includes(
																taxonomy.value
															)
																? taxonomies.filter(
																		( t ) =>
																			t !==
																			taxonomy.value
																  )
																: [
																		...taxonomies,
																		taxonomy.value,
																  ],
													} )
												}
											/>
											{ taxonomies.includes(
												taxonomy.value
											) && (
												<>
													{ taxonomy.hierarchical && (
														<ToggleControl
															label={ __(
																'Hierarchical filter',
																'jcore-dynamic-archive'
															) }
															help={ __(
																'If enabled, child categories will be hidden until parent category is selected',
																'jcore-dynamic-archive'
															) }
															checked={
																hierarchicalFilter[
																	taxonomy
																		.value
																] ?? false
															}
															onChange={ (
																value
															) =>
																setAttributes( {
																	hierarchicalFilter:
																		{
																			...hierarchicalFilter,
																			[ taxonomy.value ]:
																				value,
																		},
																} )
															}
														/>
													) }
													<SelectControl
														label={
															hierarchicalFilter[
																taxonomy.value
															]
																? __(
																		'Filter type (Parent categories)',
																		'jcore-dynamic-archive'
																  )
																: __(
																		'Filter type',
																		'jcore-dynamic-archive'
																  )
														}
														value={
															filterTypes[
																taxonomy.value
															]
														}
														options={
															filterTypesOptions
														}
														onChange={ (
															value
														) => {
															setAttributes( {
																filterTypes: {
																	...filterTypes,
																	[ taxonomy.value ]:
																		value,
																},
															} );
														} }
														__next40pxDefaultSize
													/>
													{ hierarchicalFilter[
														taxonomy.value
													] && (
														<SelectControl
															label={ __(
																'Filter type (Child categories)',
																'jcore-dynamic-archive'
															) }
															value={
																filterTypesChild[
																	taxonomy
																		.value
																]
															}
															options={
																filterTypesOptions
															}
															onChange={ (
																value
															) => {
																setAttributes( {
																	filterTypesChild:
																		{
																			...filterTypesChild,
																			[ taxonomy.value ]:
																				value,
																		},
																} );
															} }
															__next40pxDefaultSize
														/>
													) }
													<TaxonomyPicker
														taxonomySlug={
															taxonomy.value
														}
														onChange={ ( value ) =>
															setAttributes( {
																forcedCategories:
																	{
																		...forcedCategories,
																		[ taxonomy.value ]:
																			value,
																	},
															} )
														}
														value={
															forcedCategories[
																taxonomy.value
															]
														}
													></TaxonomyPicker>
												</>
											) }
										</FlexItem>
									) ) }
								</VStack>
							</>
						) }
					</PanelBody>
				) }
			</InspectorControls>
			<div { ...useBlockProps() }>
				<Disabled isDisabled={ true }>
					<ServerSideRender
						block="jcore/dynamic-archive"
						attributes={ attributes }
						httpMethod={ 'POST' }
					/>
				</Disabled>
			</div>
		</>
	);
}
