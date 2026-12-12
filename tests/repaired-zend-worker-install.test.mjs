import test from "node:test";
import assert from "node:assert/strict";
import {checkZendWorkerInstalls,zendWorkerInstallerControl} from "../scripts/lib/repaired-zend-worker-installs.mjs";
test("stock npm installs the application's host and resolves just one Lean runtime; both moved Zend clients agree",async()=>{
	const {old,installed,ids}=await zendWorkerInstallerControl();assert.equal(new Set(ids).size,20);
	for(const change of [v=>{delete v.reviewed;},v=>{v.reviewed=v.ordinary;},v=>{delete v.ordinary.runs.relocated.trap;},
		v=>{delete v.reviewed.installed.npm.packages["php-wasm"];},v=>{v.ordinary.installed.npm.direct["@lean-bridge/runtime"]="1.0.0";},
		v=>{v.ordinary.installed.npm.packages["php-wasm"].files=old.comparison;},v=>{delete v.reviewed.installed.composer.packages["example/php-sidekick"];}]){
		const v=structuredClone(installed);change(v);assert.throws(()=>checkZendWorkerInstalls(v,old.applications,old.engine));
	}
});
