/**
 * Types of the Dynamic Archive front end: the block's Interactivity API
 * context and state, and the filter state that becomes the URL.
 */

/**
 * How a filter control changes its values.
 *
 * - `toggle`: each value is switched on and off (checkbox, multiselect pill).
 * - `single`: one value replaces the others, with the parent/child rule for
 *   hierarchical taxonomies (radio, dropdown).
 * - `set`: the control gives the whole selection (native multiple select).
 * - `range`: the control gives `{ from, to }`.
 */
export type FilterMode = 'toggle' | 'single' | 'set' | 'range';

/** A value a control gives: a term id or slug, a list of them, or a range. */
export type FilterValue = unknown;

/**
 * The values of one URL parameter group, keyed by filter (taxonomy) name:
 * `{ category: [ '10', '11' ] }`. The server prints an empty group as `[]`,
 * so a group can be an array that carries named keys.
 */
export type FilterGroup = Record< string, FilterValue >;

/**
 * `context.filters`: full parameter name to its value. The taxonomy group,
 * the sort string, and the search text once the visitor has searched.
 */
export type FilterState = Record< string, unknown >;

/** One term as the server describes it in `context.terms`. */
export interface TermData {
	id: number;
	slug: string;
	name?: string;
	isChild: boolean;
	parent?: number;
	parentActive?: boolean;
	filterType?: string;
	active?: boolean;
	disabled?: boolean;
	type?: string;
}

/** One taxonomy filter as the server describes it in `context.terms`. */
export interface TaxonomyData {
	name?: string;
	/** The URL parameter of a filter source other than `taxonomy`, by short name. */
	param?: string;
	label?: string;
	filterType?: string;
	filterTypeChild?: string;
	hierarchical?: boolean;
	forcedTerms?: number[];
	terms?: TermData[];
}

/** `context.terms`: taxonomy name to its filter. */
export type TermsContext = Record< string, TaxonomyData >;

/** The Interactivity API context of one archive block. */
export interface ArchiveContext {
	currentPage: number | string;
	isInfiniteScroll: boolean;
	showAllLanguages?: boolean;
	filters: FilterState;
	currentSort: string;
	terms?: TermsContext;
	blockId?: string;
	searchTerm?: string;
	/** The block's own URL parameter prefix, e.g. `dynamic-archive-abc123`. */
	paramPrefix?: string;
	/** Set by the actions while a navigation they started runs. */
	isLoading?: boolean;
	/** Set by the actions while a prefetch they started runs. */
	isPrefetching?: boolean;
}

/** The context of a multiselect control. */
export interface MultiselectContext {
	isOpen: boolean;
}

/** What one filter control says about itself in its data attributes. */
export interface ControlInput {
	/** `data-filter-type`. */
	type: string | undefined;
	/** `data-taxonomy`. */
	name: string | undefined;
	/** The value: `data-term`, or the value of a select. */
	value: FilterValue;
	/** `data-is-child`. */
	isChild: unknown;
}

/**
 * What `actions.applyFilter` takes: one value for one filter, as a custom
 * control's own store passes it.
 */
export interface ApplyFilterArgs {
	/** The filter in the group: the taxonomy name. */
	name: string;
	/** The value: a term id or slug, a list of them (`set`), or `{ from, to }`. */
	value: FilterValue;
	/** How the value changes the filter. Defaults to the mode of `type`. */
	mode?: FilterMode;
	/** A control type (`data-filter-type`) whose mode applies. */
	type?: string;
	/** The URL parameter group, `taxonomy` by default. */
	param?: string;
}
