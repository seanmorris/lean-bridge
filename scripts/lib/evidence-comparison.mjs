/** @file Select fields for comparisons between independent JSON evidence records. */
import assert from "node:assert/strict";

/**
 * Omit only the named top-level fields, keeping unexpected properties visible
 * to deep equality checks. Never change the original record or its digest.
 *
 * @param record - Original evidence object.
 * @param fields - Fields checked separately or specific to one installation.
 */
export function withoutEvidenceFields(record,...fields)
{
	assert.ok(record !== null && typeof record === "object" && !Array.isArray(record));
	const result = {...record};
	for(const field of fields) delete result[field];
	return result;
}
