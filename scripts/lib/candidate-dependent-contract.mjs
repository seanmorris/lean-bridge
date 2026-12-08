/** @file Verify that the exported Fin bound refers to the first live parameter, not to a field or a literal. */
import assert from "node:assert/strict";

export const dependentPackage="dependentsignatures";
export const dependentPaths=["ordinary-source","reviewed-ir"];
export const dependentBrowsers=["browser-javascript","browser-react","browser-worker"];
export const engines=["chromium","firefox","webkit"];
const huge=2n**130n+1n;
export const dependentOutcome={
	accepted: ["1","19",String(huge*2n-1n)]
	, refused: [["0","0"],["9","9"],["8","9"],[String(huge),String(huge)]]
	, recoveries: ["1","19","19",String(huge*2n+1n)]
};

/**
 * Verify the concrete relation in the shipped binding and its generated public code.
 *
 * @param ir - Binding IR inside the actual package.
 * @param js - Public JS adapter from that same archive.
 * @param ts - Public TypeScript declarations.
 */
export function directDependentContract(ir,js,ts)
{
	assert.equal(ir.declarations.length,1);const [d]=ir.declarations,nat={kind: "primitive",name: "nat"};
	assert.deepEqual([d.id,d.name,d.parameters.map(p=>p.type),d.result.type],["lean:DependentSignatures.dependent","dependent",[nat,nat],nat]);
	assert.deepEqual(d.source.extensions["lean-lang.org/refinements"],{parameters: [null,{kind: "fin-parameter",parameter: 0}],result: null});
	const names=d.parameters.map(p=>p.name);assert.ok(names.every(n=>/^[a-z][a-z\d]*$/u.test(n)) && new Set(names).size===2);
	assert.ok(js.includes('validate.assertFin('+names[1]+', '+names[0]+', "dependent.'+names[1]+'");'),"Missing live earlier-argument guard");
	assert.match(ts,/export declare function dependent\(\w+: bigint, \w+: bigint\): bigint;/u);
	return {export: d.id,position: "signature",boundParameter: 0,finParameter: 1,names};
}

/**
 * Validate an actual observable result without accepting a compile-only or scalar-record substitute.
 *
 * @param observed - Result from one browser execution.
 * @param profile - Requested host realm.
 */
export function checkDependentBrowserResult(observed,profile)
{
	assert.ok(dependentBrowsers.includes(profile));assert.match(observed.hostVersion,/^\d+\.\d+/u);
	assert.deepEqual(observed,{schemaVersion: 1,profile,module: dependentPackage,realm: profile==="browser-worker" ? "dedicated-worker" : "window",results: dependentOutcome,hostVersion: observed.hostVersion});
}

/**
 * Require all three actual engines, both React variants, and the recovery observations.
 *
 * @param profile - Target browser host.
 * @param report - Complete original per-host result.
 * @param report.browser - Network and lifecycle evidence for every requested engine.
 * @param report.phases - Results captured across each lifecycle transition.
 * @param facts - Verified archive identities.
 * @param checkResult - Validator for the selected public signature.
 */
export function checkDependentBrowserRun(profile,{browser,phases},facts,checkResult=checkDependentBrowserResult)
{
	assert.deepEqual(browser.requestedEngines,engines);
	assert.equal(browser.externalNetworkBlocked,true);assert.equal(browser.installedSourcesRemoved,true);
	const wasm=[facts.wasm,facts.core].sort();assert.deepEqual(browser.installedAssets.map(x=>x.sha256).sort(),wasm);
	const react=profile==="browser-react",variants=react ? ["production","strict"] : ["production"];
	const expected=engines.flatMap(engine=>variants.map(variant=>({engine,variant})));
	assert.deepEqual(browser.executions.map(({engine,variant})=>({engine,variant})),expected);
	const schedule=react ? ["first","remount-1","remount-2","failure-recovery","pending-unmount"] : ["first","rerun",...profile==="browser-worker" ? ["worker-restart"] : [],"failure-recovery"];
	assert.deepEqual(phases.map(({engine,variant,phase})=>[engine,variant,phase]),expected.flatMap(({engine,variant})=>schedule.map(phase=>[engine,variant,phase])));
	for(const [i,execution] of browser.executions.entries())
	{
		checkResult(execution.observation,profile);
		for(const x of phases.slice(i*schedule.length,(i+1)*schedule.length)) assert.deepEqual(x.observation,execution.observation);
		assert.deepEqual([...new Set(execution.assets.map(x=>x.sha256))].sort(),wasm);
		assert.equal(execution.failedAssetRecovery,true);
		if(react) assert.equal(execution.pendingUnmount,true);
		if(profile==="browser-worker") assert.deepEqual(execution.lifecycle,{created: 2,terminated: 2,live: 0});
	}
}
