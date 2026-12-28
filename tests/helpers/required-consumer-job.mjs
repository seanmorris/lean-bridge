/** @file Historical jobs were unconditional. A selector may only restrict diagnostics. */
import assert from "node:assert/strict";
import { lanes } from "../../scripts/ci-selection.mjs";

/**
 * Reject conditions that could bypass a required job on a full run.
 *
 * @param job - The job's workflow text.
 * @param id - Job identifier.
 */
export function assertRequiredConsumerJob(job, id)
{
	const extra = (lanes[id] ?? []).map(lane => " || inputs.lane == '" + lane + "'").join("");
	const guard = "    if: github.event_name != 'workflow_dispatch' || inputs.lane == 'full' || !inputs.lane" + extra;
	const conditions = job.split("\n").filter(line => /^ {4}(?:if|continue-on-error):/u.test(line));
	if(conditions.length) assert.deepEqual(conditions, [guard], id);
}

/**
 * Finalizers always observe failed dependencies except in a manual diagnostic.
 *
 * @param job - The finalizer's workflow text, including historical layouts.
 */
export function assertRequiredConsumerSummary(job)
{
	const conditions = job.split("\n").filter(line => /^ {4}(?:if|continue-on-error):/u.test(line));
	const guard = "    if: always()";
	assert.equal(conditions.length, 1);
	if(conditions[0] !== guard)
		assert.equal(conditions[0], guard + " && (github.event_name != 'workflow_dispatch' || inputs.lane == 'full' || !inputs.lane)");
}
