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
	const suites=Object.keys(valueParents),name=s=>"native-values-"+s+"-"+workshopPackageProduct;
	assert.equal(run.run_attempt,1);assert.equal(page.total_count,page.artifacts.length);
	const names=page.artifacts.map(a=>a.name).sort(),expected=suites.map(name).sort();
	assert.equal(new Set(names).size,names.length);assert.ok(names.every(n=>expected.includes(n)));
	if(selected!==null)
	{assert.ok(suites.includes(selected));assert.ok(names.includes(name(selected)));}
	if(selected!==null&&run.status==="in_progress")assert.equal(run.conclusion,null);
	else
	{
		assert.deepEqual([run.status,run.conclusion],["completed","success"]);assert.deepEqual(names,expected);
	}
}
