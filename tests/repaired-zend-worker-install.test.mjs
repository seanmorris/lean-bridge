/** @file Check worker behavior through the installed Zend extension. */
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkZendWorkerInstalls,installedZendWorkerInventory,repairedZendWorkerPositions,zendWorkerInstallerControl} from "../scripts/lib/repaired-zend-worker-installs.mjs";
test("stock npm installs the application's host and resolves just one Lean runtime; both moved Zend clients agree",async()=>{
	const {old,installed,ids}=await zendWorkerInstallerControl();assert.equal(new Set(ids).size,20);
	for(const change of [
		v=>{delete v.reviewed;}
		, v=>{v.reviewed=v.ordinary;}
		, v=>{delete v.ordinary.runs.relocated.trap;}

		, v=>{delete v.reviewed.installed.npm.packages["php-wasm"];}
		, v=>{v.ordinary.installed.npm.direct["@lean-bridge/runtime"]="1.0.0";}
		, v=>{v.ordinary.installed.npm.packages["php-wasm"].files=old.comparison;}
		, v=>{delete v.reviewed.installed.composer.packages["example/php-sidekick"];}]){
		const v=structuredClone(installed);change(v);assert.throws(()=>checkZendWorkerInstalls(v,old.applications,old.engine));
		}
});
test("the repaired Zend receipts tie both independent installations to their own clean builds and original callers",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-workers.json",import.meta.url));
	const ids=await installedZendWorkerInventory(raw,new Set());assert.equal(new Set(ids).size,20);
	await assert.rejects(installedZendWorkerInventory(raw,new Set([ids[0]])));
	for(const change of [r=>{r.captures[1].builds[0].runtime=r.archives.peer.binding;}
		, r=>{r.rows.ordinary.original.packages[0]=r.rows.ordinary.original.packages[1];}
		, r=>{r.rows.reviewed.consumer=r.rows.ordinary.consumer;}
		, r=>{delete r.installed.reviewed.runs.relocated.chromium;}
		, r=>{r.hosted.uploads.first=r.hosted.uploads.second;}
		, r=>{r.candidate=r.verifier;}]){
		const r=JSON.parse(raw);change(r);const {candidate,verifier,sources,engine,captures}=r;
		r.comparison=sha256(canonicalJson({candidate,verifier,sources,engine,captures,evidence: sha256(canonicalJson(r.rows))}));
		await assert.rejects(repairedZendWorkerPositions(r));
		}
});
