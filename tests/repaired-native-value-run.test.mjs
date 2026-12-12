/** @file A successful first shard can be replayed immediately but cannot stand in for the final workflow. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkNativeValueRun} from "../scripts/lib/repaired-native-value-run.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
test("staging one original native suite does not qualify the combined release",()=>{
	const live={run_attempt: 1,status: "in_progress",conclusion: null},green={...live,status: "completed",conclusion: "success"};
	const page=(...suites)=>({total_count: suites.length,artifacts: suites.map(s=>({name: "native-values-"+s+"-"+workshopPackageProduct}))});
	const first=page("collections"),both=page("compounds","collections");
	checkNativeValueRun(live,first,"collections");checkNativeValueRun(green,both,null);
	for(const args of [[live,first,null],[live,both,null],[green,first,null],[live,first,"compounds"],[live,page("collections","other"),"collections"],[live,page("collections","collections"),"collections"],[{...green,conclusion: "failure"},both,null],[{...green,run_attempt: 2},both,null],[green,{...both,total_count: 3},null]])assert.throws(()=>checkNativeValueRun(...args));
});
