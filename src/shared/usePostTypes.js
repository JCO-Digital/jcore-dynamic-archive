import { applyFilters } from '@wordpress/hooks';
import { useMemo } from '@wordpress/element';
import { useEntityRecords } from '@wordpress/core-data';

/**
 * Returns a list of post-types that are viewable and not in the forbidden list.
 *
 * Filter: `dynamicArchive.forbiddenPostTypes` (the post types to leave out).
 *
 * @param {Object} queryArgs Query arguments for the post type records.
 * @return {{postTypes: Object[], loading: boolean}} The post types and whether they are loading.
 */
export default function usePostTypes(
	queryArgs = {
		per_page: 100,
	}
) {
	const { isResolving, records } = useEntityRecords(
		'root',
		'postType',
		queryArgs
	);
	// The filter is read when the records arrive, as before.
	const postTypes = useMemo( () => {
		if ( ! records ) {
			return [];
		}
		const forbiddenPostTypes = applyFilters(
			'dynamicArchive.forbiddenPostTypes',
			[ 'attachment' ]
		);
		return records.filter(
			( postType ) =>
				postType.viewable &&
				! forbiddenPostTypes.includes( postType.slug )
		);
	}, [ records ] );

	return {
		postTypes,
		loading: isResolving,
	};
}
