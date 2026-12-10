/**
 * Hooks
 */
import { __ } from '@wordpress/i18n';
import { useEffect, useMemo } from '@wordpress/element';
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
} from '@wordpress/components';
import useQueryContextFromTemplate from '@/shared/useQueryContextFromTemplate';
import usePreviewContext from '@/shared/usePreviewContext';
/**
 * Styles
 */
import './editor.scss';
import './style.scss';
import ToggleWrapper from '@/shared/components/ToggleWrapper';
import usePostTypes from '@/shared/usePostTypes';
import useSiteSetting from '@/shared/useSiteSetting';
import useTaxonomies from '@/shared/useTaxonomies';
import { filterControlOptions, registeredSortOptions } from './registry';
import TaxonomyPicker from '@/shared/components/TaxonomyPicker';
import SourceFilters from './SourceFilters';
import ArchivePreview from './ArchivePreview';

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
		filters,
	} = attributes;
	const { isSingular } = useQueryContextFromTemplate( context.templateSlug );
	const previewContext = usePreviewContext( context.templateSlug );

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
	// A block without its own number shows the site's reading setting, and
	// the front end uses it too; it is not written into the block, so opening
	// a post does not change it.
	const _sitePerPage = useSiteSetting( 'posts_per_page', 5 );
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
	const { taxonomies: _taxonomies, loading: taxonomiesLoading } =
		useTaxonomies( postType );

	const taxonomyOptions = useMemo(
		() =>
			( _taxonomies ?? [] ).map( ( taxonomy ) => ( {
				label: taxonomy.name,
				value: taxonomy.slug,
				id: taxonomy.slug,
				hierarchical: taxonomy.hierarchical,
			} ) ),
		[ _taxonomies ]
	);

	// Drop stored taxonomies the post type no longer has. Only write when one
	// is gone, so opening a post does not mark it as changed.
	useEffect( () => {
		if ( ! _taxonomies ) {
			return;
		}
		const available = _taxonomies.map( ( taxonomy ) => taxonomy.slug );
		const kept = taxonomies.filter( ( taxonomy ) =>
			available.includes( taxonomy )
		);
		if ( kept.length !== taxonomies.length ) {
			setAttributes( { taxonomies: kept } );
		}
	}, [ _taxonomies, taxonomies, setAttributes ] );

	const availableSortOptions = [
		...registeredSortOptions(),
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

	const filterTypesOptions = filterControlOptions( 'taxonomy' );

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
									<p>
										{ __(
											'Filters to show',
											'jcore-dynamic-archive'
										) }
									</p>
								) }
								{ taxonomyOptions.length === 0 && (
									<p>
										{ __(
											'No filters available for selected post type',
											'jcore-dynamic-archive'
										) }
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
						<SourceFilters
							filters={ filters }
							taxonomies={ taxonomies }
							setAttributes={ setAttributes }
						/>
					</PanelBody>
				) }
			</InspectorControls>
			<div { ...useBlockProps() }>
				<ArchivePreview
					attributes={ attributes }
					pageContext={ previewContext }
				/>
			</div>
		</>
	);
}
