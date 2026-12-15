/** @file Count concrete signatures only after authenticating both compiler passes and all stock installation results. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {specializationSelection,specializedApplications,specializationShapes} from "./candidate-specialization.mjs";
import {managedSignatureTargets} from "./candidate-managed-specialization-replay.mjs";
import {nativeSpecializationTargets} from "../../tests/helpers/native-specialization-install.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkSpecializationBuilds,repairedSpecializationVerifier} from "./repaired-specialization-builds.mjs";
import {checkPortableSpecializationInstalls,portableSpecializationParent} from "./repaired-portable-specialization-installs.mjs";
import {checkManagedSpecializationInstalls,managedSpecializationParent} from "./repaired-managed-specialization-installs.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";

const portable=["python","ruby","rust"],managed=["java","kotlin","dotnet"],routes=["ordinary-source","reviewed-ir"];
const hash=v=>sha256(canonicalJson(v));
export const specializationInstallPins={
	managed: {repaired: "245909cc419b70c122c0e25069c0c239b065af46b42feb4f15a9d289cf0e7071",run: 49044579584,job: 150858754178,log: "b0684eb45cb5b16354e6df30af93be402899a58fb74010eaa61d82ac7cedfa26",controls: ["8e11eb51c2f8b1ff8f46181f7a4f686aa28c8ef94fe260e98dfdd2b5789075e7","1782ea8e3d93fec9098ce4d235f80febe3cf8ca9655055d8f4aff43e742dc58f"]}
	, portable: {repaired: "dfd4245967008a396bd2e05567759b3bee1ab8762abbd52e27fa10ce7e381c92",run: 49044226171,job: 150857582056,log: "8dba4df7d2395ba44af10d0ba8c41ce73bb1b7ce0a68fee2b6726b131c42ba8b",controls: ["5462bd3d1fc19ea1458b176af2c939486aa9b5a60323172945630adbc305b089","5c7fb87d7530e091978fd4def0564d945469824f762f0ed037dc94dc3e0ebce9"]}
};
/**
 * Load the specialization cohort and both original route controls.
 *
 * @param cohort - Group of concrete specializations under review.
 * @param read - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedSpecializationCases(cohort,read,existing)
{
	assert.ok(Object.hasOwn(specializationInstallPins,cohort));const stem=cohort+"-specializations";
	return specializationInstallPositions(cohort,await read(stem+".json"),await read("../candidate-226b7fe8/"+stem+".json"),await Promise.all(routes.map(p=>read(stem+"-"+p+"-control.json"))),specializationInstallPins[cohort],existing);
}
/**
 * Authenticate the selected concrete signatures and their installed applications.
 *
 * @param cohort - Group of concrete specializations under review.
 * @param raw - Unparsed bytes of the retained receipt.
 * @param previous - Evidence for the original specialized packages.
 * @param controls - Original downstream installation results.
 * @param pin - Expected identity of the retained evidence.
 * @param existing - Positions already credited by other release receipts.
 */
export function specializationInstallPositions(cohort,raw,previous,controls,pin,existing)
{
	assert.ok(["managed","portable"].includes(cohort));const isPortable=cohort==="portable",profiles=isPortable?portable:managed;
	const parent=isPortable?portableSpecializationParent:managedSpecializationParent;assert.equal(sha256(previous),parent);
	assert.equal(sha256(raw),pin.repaired);const r=JSON.parse(raw),old=JSON.parse(previous);
	assert.deepEqual([r.scope,r.schemaVersion,r.candidate,r.verifier,r.hosted.attempt,r.hosted.conclusion,r.hosted.run,r.hosted.job,r.log],
		["repaired-"+cohort+"-specializations",1,workshopPackageProduct,repairedSpecializationVerifier,1,"success",pin.run,pin.job,pin.log]);
	assert.deepEqual(r.routes.map(v=>v.route),routes);assert.deepEqual(old.routes.map(v=>v.route),routes);
	assert.deepEqual(Object.keys(r.hosted.uploads).sort(),routes);assert.equal(controls.length,2);assert.equal(pin.controls.length,2);
	const ids=[],roots=[];const targets=isPortable?Object.fromEntries(profiles.map(p=>nativeSpecializationTargets[p])):managedSignatureTargets;
	for(const [i,row] of r.routes.entries())
	{
		const {route,receipt,sourceTree,binding,model,archives}=row,earlier=old.routes[i],control=JSON.parse(controls[i]);
		assert.equal(sha256(controls[i]),pin.controls[i]);assert.deepEqual([control.scope,control.route,control.parent,control.candidate,control.upload],
			["historical-stock-"+cohort+"-specializations",route,parent,corpusCandidate,old.hosted.uploads[route].id]);
		assert.notEqual(row.comparison,earlier.comparison);assert.notEqual(r.hosted.uploads[route].id,control.upload);
		for(const k of ["sourceTree","binding","contract","sources","model","archives","receipt"])assert.deepEqual(row[k],earlier[k],k);
		assert.deepEqual(row.unavailable,[]);assert.deepEqual(Object.keys(row.rows).sort(),[...profiles].sort());
		const spec=specializationSelection(route),config=hash({...spec.configuration,targets});
		assert.deepEqual(row.contract,specializedApplications(spec.expected));
		const runtime=isPortable?row.rows.python.runtime:row.packages.maven.runtime;
		roots.push(...checkSpecializationBuilds(cohort,route,row.captures,{receipt,sourceTree,binding,model,archives},{config,configuration: config,runtime,review: spec.reviewed?hash(spec.expected):null}));
		const check=isPortable?checkPortableSpecializationInstalls:checkManagedSpecializationInstalls;
		check(earlier,control.installed);check(row,row.installed);
		for(const h of profiles)
		{
			if(isPortable)for(const [n,v] of row.installed.runs[h].entries())
				comparePortableInstalls(h,control.installed.runs[h][n],v);
			else for(const [n,v] of row.installed[h].entries())
			{
				const before=control.installed[h][n];
				if(h!=="dotnet")assert.deepEqual(v,before);
				else
				{
					// Restore/build paths can affect the generated application DLL. Both deployments were independently hashed.
					const {deployed: a,...one}=before,{deployed: b,...two}=v;
					for(const d of [a,b])assert.match(d,/^[0-9a-f]{64}$/u);assert.deepEqual(one,two);
				}
			}
			for(const shape of specializationShapes)ids.push([h,shape,route,"signature"].join("/"));
		}
	}
	assert.equal(new Set(roots).size,8);assert.equal(new Set(ids).size,18);for(const id of ids)assert.ok(!existing.has(id),id);return ids.sort();
}
