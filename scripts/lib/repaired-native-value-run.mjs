/** @file Permit early replay of a finished native job without weakening the final two-job release gate. */
import assert from "node:assert/strict";
import {valueParents} from "./repaired-native-value-deliveries.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
/**
 * Reject extra, duplicate or paginated uploads. A partial list is valid only for staging a finished job during its first attempt.
 *
 * @param run - Fresh Actions workflow state.
 * @param page - Original artifacts list.
 * @param selected - Suite to stage, or null when accepting the full workflow.
 */
export function checkNativeValueRun(run,page,selected)
{
	const name=s=>"native-values-"+s+"-"+workshopPackageProduct;
	checkStagedUploadSet(run,page,Object.keys(valueParents).map(name),selected===null?null:name(selected));
}
/**
 * Authenticate the closed set at completion; allow a named original to be staged while siblings run.
 *
 * @param run - Authoritative workflow state.
 * @param page - Complete upload page.
 * @param expectedNames - All permitted release artifact names.
 * @param selected - Specific original upload, or null when closing the cohort.
 */
export function checkStagedUploadSet(run,page,expectedNames,selected)
{
	assert.equal(run.run_attempt,1);assert.equal(page.total_count,page.artifacts.length);
	const names=page.artifacts.map(a=>a.name).sort(),expected=expectedNames.toSorted();
	assert.equal(new Set(names).size,names.length);assert.ok(names.every(n=>expected.includes(n)));
	if(selected!==null)
	{assert.ok(expected.includes(selected));assert.ok(names.includes(selected));}
	if(selected!==null&&["in_progress","queued"].includes(run.status))assert.equal(run.conclusion,null);
	else
	{
		assert.deepEqual([run.status,run.conclusion],["completed","success"]);assert.deepEqual(names,expected);
	}
}
