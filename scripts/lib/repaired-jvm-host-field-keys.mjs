/** @file Count only host-object fields exercised by both original Workshop clients and their independent reinstalls. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {jvmHostFieldKeys} from "./candidate-jvm-host-field-cells.mjs";
import {componentPath,checkJvmFieldInstall} from "./candidate-jvm-host-field-archive.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {checkManagedHostFieldBuilds} from "./repaired-managed-host-field-build.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hash=v=>sha256(canonicalJson(v));
/**
 * Identify distinct JVM host field positions after repair.
 *
 * @param old - Original package record for the same author routes.
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function repairedJvmHostFieldKeys(old,r,occupied)
{
	const ids=jvmHostFieldKeys(old),{schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;
	assert.deepEqual([schemaVersion,candidate,verifier,r.scope],[1,workshopPackageProduct,"89fddfa036810ab184db969243daffec8068cc23",old.scope]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[49195827184,151341421791,1]);
	assert.deepEqual(Object.fromEntries(Object.entries(r.hosted.uploads).map(([k,v])=>[k,v.upload])),{
		control: 16710915521
		, "first-ordinary": 16710915528
		, "first-reviewed": 16710870683
		, "second-ordinary": 16710800986
		, "second-reviewed": 16710154288
	});
	assert.equal(r.comparison,hash({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
	assert.equal(hash({inputs,controls}),"3113916de7a7e7f42612a37f9f78ee090372cb6c8549bc57644c3194c013a0c5");
	assert.deepEqual([inputs,tools],[old.inputs,old.tools]);checkManagedHostFieldBuilds(trials,"maven");
	// These claims are byte-identical to the baseline, but originate from new, independently captured builds.
	assert.deepEqual(r.installs,old.installs);
	assert.deepEqual(Object.keys(r.stock).sort(),["ordinary","reviewed"]);
	for(const [j,t] of trials.entries())
	{
		assert.deepEqual([t.packs,t.results],[old.trials[j].packs,old.trials[j].results]);
		for(const route of ["ordinary","reviewed"])
		{
			const p=t.packs[route],i=r.installs[t.pass][route],s=r.stock[route];
			assert.equal(hash(i),t.results[route].install);checkJvmFieldInstall(p,i);
			assert.deepEqual(s.resolution,{
				direct: ["org.leanbridge:workshop:1.0.0"]
				, consumerPom: "c85365d489087a21f8bb184c7870012494837e5277b9b48461b69020375ee523"
				, seedFiles: 460
				, seed: "c6ab7a5e304bf7aa69323cb5efc8aacb64b3c2a99b631bf321bba3e153c49807"
				, installedPom: p.pom
				, paths: [componentPath+".jar",...Object.keys(callbackJvmLibraries)]
				, closure: i.closure
			});
			const sources=Object.fromEntries(["Installed.java","Installed.kt","WrongMeter.java","WrongMeter.kt"].map(n=>[n,controls["tests/fixtures/jvm-host-record/"+n]]));
			assert.deepEqual(s.sources,sources);assert.deepEqual(s.compiled,i.classes);
			assert.deepEqual(s.rejections,{"WrongMeter.java": "Pair<Object> cannot be converted to Pair<Meter>","WrongMeter.kt": "argument type mismatch"});
			assert.equal(s.image,recursiveJvmRuntimeImage);assert.deepEqual(s.stages,{installed: i.observations,relocated: i.observations});
		}
	}
	for(const id of ids)assert.ok(!occupied.has(id),"already counted: "+id);
	return ids;
}
/**
 * Compare installed JVM host fields against the original control.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param installed - Observed deployment of the published package.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedRepairedJvmHostFields(control,installed,occupied)
{
	assert.equal(sha256(control),"24ce7230d33296b32f159b84ec128b4f7ff3efc6f8c64e4e6e07a533934af2a3");
	assert.equal(sha256(installed),"3700ff57c3f4fd7964043138c9cddd02e73241bfdd34daf91abe1d417867669b");
	return repairedJvmHostFieldKeys(JSON.parse(control),JSON.parse(installed),occupied);
}
