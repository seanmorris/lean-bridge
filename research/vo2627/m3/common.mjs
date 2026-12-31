/**
 * Shared encodings for the closed copy experiment.
 *
 * @file
 */
import { canonical, digest } from "../m2/diagnose.mjs";
export { canonical, digest };

/**
 * Report a failure with a stable location.
 *
 * @param code - Diagnostic category.
 * @param path - First site.
 * @param detail - Reason.
 * @param otherPath - Conflicting site, if present.
 */
export function fail(code, path, detail, otherPath)
{
	throw Object.assign(new Error([path, detail, otherPath].filter(Boolean).join(" · ")), { code, path, otherPath });
}

/**
 * Construct a reference to a full application tuple.
 *
 * @param id - M2 key digest.
 */
export const ref = id => ({ kind: "application", id });

/**
 * Use code unit order even on hosts with different locale settings.
 *
 * @param key - Name of a string-valued property.
 */
export const by = key => (a, b) => a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0;

/**
 * Order unordered tables. Parameter, edge, argument and constructor order is meaningful.
 *
 * @param model - Either independent input.
 */
export function orderModel(model)
{
	return {
		definitions: model.definitions.toSorted(by("id"))
		, declarations: model.declarations.toSorted(by("id"))
		, parents: model.parents.toSorted(by("site"))
	};
}
