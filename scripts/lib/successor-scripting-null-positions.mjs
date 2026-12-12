/** @file Admit public HostNull calls only after every stock package manager selected the original archives. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {installedScriptingNullPositions} from "./candidate-scripting-null-cells.mjs";
import {repairedScriptingNullProducer,scriptingNullProducer} from "./candidate-scripting-null-replay.mjs";
import {checkScriptingNullInputs,checkScriptingNullBuildRoots} from "./repaired-scripting-null-inputs.mjs";
import {checkFreshScriptingNull} from "./repaired-scripting-null-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkNamedNullInstall} from "./successor-scripting-null-install.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";

/**
 * Distinguish the public component in the request from its runtime and reject substituting
 * an old, direct-archive or sibling-route install for any of the sixteen Perl observations.
 *
 * @param r - Independently replayed successor receipt.
 * @param [repair] - Require the repaired producer, four fresh builds and separate stock executions.
 */
export function successorScriptingNullPositions(r,repair=false)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.attempt,r.hosted.conclusion],[1,(repair?"repaired":"successor")+"-stock-scripting-host-null",repair?workshopPackageProduct:successorNpmProduct,repair?repairedScriptingNullProducer:scriptingNullProducer,1,"success"]);
	assert.ok([r.hosted.run,r.hosted.job].every(n=>Number.isSafeInteger(n)&&n>0));assert.match(r.log,/^[a-f0-9]{64}$/u);
	assert.deepEqual(Object.keys(r.hosted.uploads).sort(),["ordinary","reviewed"]);assert.notEqual(r.hosted.uploads.ordinary.id,r.hosted.uploads.reviewed.id);
	const keys=installedScriptingNullPositions(r);
	if(repair)
	{
		checkScriptingNullBuildRoots(Object.fromEntries(r.rows.map(v=>[v.route,v.roots])));
		const trees=Object.fromEntries(r.rows.map(v=>[v.route,v.builds[0].tree]));
		for(const v of r.rows)
		{checkScriptingNullInputs(v.inputs,trees,v.reviewSha);checkFreshScriptingNull(v,v.fresh);}
	}
	for(const {runs,packages,resolver,tools,builds} of r.rows)
	{
		for(const [i,v] of runs.python.entries())
		{
			assert.ok(v.resolution,"Missing named pip installation");checkNamedNullInstall("python",v.resolution,packages.python.archive);
			assert.equal(v.resolution.report.environment.python_full_version,tools.python[i]);
		}
		checkNamedNullInstall("ruby",runs.ruby.resolution,packages.ruby.archive);
		assert.equal(resolver.tools.length,2);
		for(const p of resolver.packages)
		{
			const expected=builds[0].artifacts.filter(a=>a.sha256===packages.perl[p.role].archive);
			assert.equal(expected.length,1);assert.deepEqual(p.artifacts,expected);
		}
		assert.deepEqual(Object.keys(resolver.reports).sort(),[...new Set(runs.perl.map(v=>v.resolution))].sort());
		for(const [hash,proof] of Object.entries(resolver.reports))
		{
			assert.equal(hash,sha256(canonicalJson(proof)));checkCpanResolution(proof,resolver.packages,"LeanBridge::HostNullDemo",resolver.tools);
		}
	}
	const [a,b]=r.rows;assert.deepEqual(a.resolver.tools,b.resolver.tools);
	for(const lang of ["python","ruby"])assert.notEqual(a.packages[lang].archive,b.packages[lang].archive);
	assert.notEqual(a.packages.perl.component.archive,b.packages.perl.component.archive);return keys;
}
