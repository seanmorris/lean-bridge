/** @file Reconcile the distinct Fin input and result checks against real builds and named installations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {directPortable,portableFinTrees,portableFinBoundCallers,repairedPortableFinSources} from "./candidate-direct-fin-portable.mjs";
import {portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";
import {repairedPortableDirectVerifier} from "./candidate-portable-direct-fin-replay.mjs";
import {checkDirectFinInstalls,directFinParent} from "./repaired-portable-direct-fin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
const uploads={
	"ordinary-source": {id: 16630793746,bytes: 306952306,zip: "sha256:b3162ee663be79ceb4fa535002e03b4974d1a704e1a09329dc529389ef277232"}
	, "reviewed-ir": {id: 16631521091,bytes: 307014082,zip: "sha256:6ab1f2e4bea563098ffea9f8fbdcbe65ecf3cf7d631ec252473eadba2ebb8ed6"}
};
/**
 * Use the separately approved controls to compare public results, not to supply a missing install.
 *
 * @param previous - Original authenticated portable Fin archive replay.
 * @param controls - Independent historical named installations of those same archives.
 * @param r - Repaired hosted replay and independent local consumers (whole receipt pinned by the ledger).
 * @param existing - Cases already present in the repaired ledger.
 */
export function repairedPortableFinPositions(previous,controls,r,existing)
{
	assert.equal(sha256(previous),directFinParent);assert.equal(sha256(controls),"3a3ebe840626b78a08e7af4f0c028eed0471c4264e550084f26834ad5adfdca0");
	const old=JSON.parse(previous),control=JSON.parse(controls),keys=[],groups={},releases=new Set(),passes=new Set();
	assert.deepEqual([r.schemaVersion,r.scope,r.hosted,r.log],[1,"reinstalled-repaired-portable-direct-fin",{run: 49007677496,job: 150739016453,attempt: 1,uploads},"5460ef9a25b6395d7ef07d5aab01e635f8d920e40479ca189bba57946516f16a"]);
	assert.equal(control.scope,"historical-named-direct-fin-controls");assert.deepEqual(Object.keys(r.routes).sort(),directFinRoutes);
	for(const route of directFinRoutes)
	{
		const f=r.routes[route],before=old.routes[route],c=control.controls[route],{group,release,packages}=f;groups[route]=hash(group);
		assert.deepEqual([c.parent,c.scope,c.upload,c.route],[directFinParent,"historical-stock-portable-direct-fin",old.hosted.uploads[route].id,route]);
		assert.deepEqual([group.candidate,group.verifier,group.route,hash(group.sources),group.bounds],[workshopPackageProduct,repairedPortableDirectVerifier,route,repairedPortableFinSources,portableFinBoundCallers]);
		assert.deepEqual([release.sourceTree,release.binding],[portableFinTrees[route],before.release.binding]);
		assert.deepEqual(release,before.release);assert.deepEqual(packages,before.packages);
		assert.deepEqual(Object.keys(f.reinstalled).sort(),Object.keys(directPortable));assert.equal(f.originals.length,2);
		const trials=f.originals.map((trial,i)=>portableDirectFinTrial(trial,route,["first","second"][i],release,packages));
		assert.deepEqual(trials,group.trials);assert.equal(trials[0].semantic,trials[1].semantic);for(const t of trials)passes.add(t.original);
		for(const [host,{target}] of Object.entries(directPortable))
		{
			const pkg=release=>({name: "native-fin",version: "1.0.0",artifacts: [release.archives[target]]});
			checkDirectFinInstalls(host,c.runs[host],before,pkg(before.release),false);
			checkDirectFinInstalls(host,f.reinstalled[host],f,pkg(release),true);
			assert.equal(packages[host].api,before.packages[host].api);
			assert.deepEqual(f.reinstalled[host].map(t=>t.observations),c.runs[host].map(t=>t.observations));
			releases.add(packages[host].archive);
			for(const pos of ["parameter","result"])keys.push([host,"fin",route,pos].join("/"));
		}
	}
	assert.equal(hash(groups),r.comparison);assert.equal(releases.size,6);assert.equal(passes.size,4);
	assert.equal(new Set(keys).size,12);assert.ok(keys.every(k=>!existing.has(k)));return keys.sort();
}
