/**
 * Hooks
 */
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { __, sprintf } from '@wordpress/i18n';
import usePostTypes from '@/shared/usePostTypes';
import { applyFilters } from '@wordpress/hooks';
import { useEffect, useMemo } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import getQueryContextFromTemplate from '@/shared/useQueryContextFromTemplate';
import usePreviewContext from '@/shared/usePreviewContext';
import BlockPreview from '@/shared/components/BlockPreview';

/**
 * Components
 */
import {
	PanelBody,
	Spinner,
	CheckboxControl,
	ToggleControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- Text has no stable replacement in WordPress 7.0 to 7.2; it gives notices the component typography.
	__experimentalText as Text,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- VStack and HStack are the layout stacks core's own block settings use; there is no stable replacement in WordPress 7.0 to 7.2.
	__experimentalVStack as VStack,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- VStack and HStack are the layout stacks core's own block settings use; there is no stable replacement in WordPress 7.0 to 7.2.
	__experimentalHStack as HStack,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- Spacer has no stable replacement in WordPress 7.0 to 7.2; it spaces the settings groups.
	__experimentalSpacer as Spacer,
	RangeControl,
	QueryControls,
	SelectControl,
	Disabled,
} from '@wordpress/components';
import { settings, layout, funnel } from '@wordpress/icons';

/**
 * Styles
 */
import './editor.scss';
import TaxonomyPicker from '@/shared/components/TaxonomyPicker';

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
 *
 * @return {Element} Element to render.
 */
export default function Edit( { attributes, setAttributes, context } ) {
	const {
		postTypes,
		related,
		backfill,
		heading,
		columns,
		postsPerPage,
		order,
		orderBy,
		selectedTaxonomies,
		sticky,
		expanded,
		inherit,
	} = attributes;

	const { isSingular } = getQueryContextFromTemplate( context?.templateSlug );

	useEffect( () => {
		if ( isSingular === true && inherit ) {
			setAttributes( { inherit: false } );
		}
	}, [ isSingular, inherit, setAttributes ] );

	const previewContext = usePreviewContext( context?.templateSlug );

	const { postTypes: _postTypes, loading: postTypeLoading } = usePostTypes();

	const postTypesToShow = applyFilters(
		'jcore.latestPosts.showPostTypes',
		_postTypes
	);

	// All taxonomies in one request; the ones of each selected post type are
	// picked from it, in the post types' order, as the per-type requests gave
	// them before.
	const { allTaxonomies, taxonomiesLoading } = useSelect( ( select ) => {
		const query = { per_page: -1 };
		const { getTaxonomies, hasFinishedResolution } =
			select( coreDataStore );
		return {
			allTaxonomies: getTaxonomies( query ),
			taxonomiesLoading: ! hasFinishedResolution( 'getTaxonomies', [
				query,
			] ),
		};
	}, [] );

	const taxonomies = useMemo( () => {
		if ( ! postTypes || postTypes.length === 0 ) {
			return [];
		}
		const forPostTypes = postTypes.flatMap( ( postType ) =>
			( allTaxonomies ?? [] ).filter( ( taxonomy ) =>
				taxonomy.types?.includes( postType )
			)
		);
		return applyFilters(
			'jcore.latestPosts.taxonomies',
			forPostTypes,
			postTypes
		);
	}, [ allTaxonomies, postTypes ] );

	const maxSelected = applyFilters( 'jcore.latestPosts.maxSelected', -1 );

	const handlePostTypesChange = ( postType ) => {
		const postTypeIndex = postTypes.indexOf( postType );
		if ( postTypeIndex === -1 ) {
			setAttributes( { postTypes: [ ...postTypes, postType ] } );
		} else {
			setAttributes( {
				postTypes: postTypes.toSpliced( postTypeIndex, 1 ),
			} );
		}
	};

	useEffect( () => {
		if ( ! related && backfill ) {
			setAttributes( { backfill: false } );
		}
	}, [ related, backfill, setAttributes ] );

	return (
		<>
			<InspectorControls>
				<PanelBody
					title={ __( 'Settings', 'jcore-dynamic-archive' ) }
					icon={ postTypeLoading ? <Spinner size={ 5 } /> : settings }
					initialOpen={ expanded }
				>
					{ ! isSingular && ! related && (
						<ToggleControl
							label={ __(
								'Inherit query from template',
								'jcore-dynamic-archive'
							) }
							checked={ inherit }
							onChange={ ( checked ) =>
								setAttributes( { inherit: checked } )
							}
						/>
					) }
					{ ! inherit && ! related && (
						<Spacer marginBottom={ 6 }>
							<VStack>
								{ postTypesToShow.map( ( postType ) => (
									<CheckboxControl
										disabled={
											! postTypes.includes(
												postType.slug
											) &&
											maxSelected > 0 &&
											postTypes.length >= maxSelected
										}
										key={ postType.slug }
										label={ postType.name }
										checked={ postTypes.includes(
											postType.slug
										) }
										onChange={ () =>
											handlePostTypesChange(
												postType.slug
											)
										}
									/>
								) ) }
								{ maxSelected > 0 &&
									postTypes.length >= maxSelected && (
										<Text>
											{ sprintf(
												/* translators: %s: the maximum number of post types. */
												__(
													'You have selected the maximum amount of post types. (%s)',
													'jcore-dynamic-archive'
												),
												maxSelected
											) }
										</Text>
									) }
							</VStack>
						</Spacer>
					) }
					{ ! inherit && (
						<Spacer marginBottom={ 6 }>
							<VStack>
								{ related && (
									<ToggleControl
										label={ __(
											'Backfill with other posts from the same post type',
											'jcore-dynamic-archive'
										) }
										checked={ backfill }
										onChange={ ( checked ) =>
											setAttributes( {
												backfill: checked,
											} )
										}
										help={ __(
											'If there are not enough related posts, fill the remaining slots with other posts from the same post type.',
											'jcore-dynamic-archive'
										) }
									/>
								) }
								{ taxonomiesLoading && (
									<HStack alignment={ 'left' }>
										<Spinner />
										<Text>
											{ __(
												'Loading taxonomies…',
												'jcore-dynamic-archive'
											) }
										</Text>
									</HStack>
								) }
								{ ! taxonomiesLoading && (
									<QueryControls
										numberOfItems={ postsPerPage }
										onNumberOfItemsChange={ ( value ) =>
											setAttributes( {
												postsPerPage: value,
											} )
										}
										maxItems={ applyFilters(
											'jcore.latestPosts.maxItems',
											25
										) }
										minItems={ 1 }
										order={ order }
										orderBy={ orderBy }
										onOrderChange={ ( value ) =>
											setAttributes( { order: value } )
										}
										onOrderByChange={ ( value ) =>
											setAttributes( { orderBy: value } )
										}
										onCategoryChange={ ( value ) =>
											setAttributes( {
												category: value.id,
											} )
										}
									/>
								) }
								{ postTypes && postTypes.includes( 'post' ) && (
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
							</VStack>
						</Spacer>
					) }
				</PanelBody>
				<PanelBody
					title={ __( 'Layout', 'jcore-dynamic-archive' ) }
					icon={ layout }
					initialOpen={ expanded }
				>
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
						max={ 5 }
						__next40pxDefaultSize
					/>
				</PanelBody>
				{ ! related && ! inherit && (
					<PanelBody
						title={ __( 'Filters', 'jcore-dynamic-archive' ) }
						icon={ funnel }
						initialOpen={ expanded }
					>
						<Spacer marginBottom={ 6 }>
							<VStack>
								{ ! taxonomiesLoading &&
									taxonomies.map( ( taxonomy ) => (
										<TaxonomyPicker
											key={ taxonomy.slug }
											taxonomySlug={ taxonomy.slug }
											onChange={ ( value ) =>
												setAttributes( {
													selectedTaxonomies: {
														...selectedTaxonomies,
														[ taxonomy.slug ]:
															value,
													},
												} )
											}
											value={
												selectedTaxonomies[
													taxonomy.slug
												] ?? []
											}
										/>
									) ) }
							</VStack>
						</Spacer>
					</PanelBody>
				) }
			</InspectorControls>
			<div { ...useBlockProps() }>
				<RichText
					tagName="h2"
					className="wp-block-jcore-latest-posts__heading"
					value={ heading ?? '' }
					allowedFormats={ [ 'core/bold', 'core/italic' ] }
					placeholder={ __(
						'Latest posts',
						'jcore-dynamic-archive'
					) }
					onChange={ ( value ) =>
						setAttributes( { heading: value } )
					}
				/>
				<div className="jcore-latest-posts__preview">
					<Disabled isDisabled={ true }>
						<BlockPreview
							block="jcore/latest-posts"
							attributes={ attributes }
							context={ previewContext }
						/>
					</Disabled>
				</div>
			</div>
		</>
	);
}
