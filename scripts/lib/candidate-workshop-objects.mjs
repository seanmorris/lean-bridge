/** @file Inspect application object identity carried through a released threaded JavaScript component. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {replayFiveConsumers} from "./candidate-five-replay.mjs";

export const workshopReview="490fe42796c28f22422da952137b787ac35be7ea742645e8ffd20f61d03fe8ec";
export const workshopPlacements=["host-object/parameter","host-object/result","host-object/callback-parameter","host-object/callback-result"];
export const workshopFiles={"object-app.mjs": "object-positions.mjs","typed.mts": "object-positions.mts","object-node.mjs": "object-node.mjs","object-react.mjs": "object-react.mjs","object-worker.mjs": "object-worker.mjs"};
const fixture="tests/fixtures/javascript-threaded-host-callbacks/";
const one=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Materialize the original authored fixture and independent review before compiling either route.
 *
 * @param project - Fresh author project.
 * @param route - Original ordinary or reviewed configuration.
 * @param prepare - The pinned candidate's project preparation helper.
 */
export async function prepareWorkshopObjects(project,route,prepare)
{
	assert.ok(["ordinary","reviewed"].includes(route));const {config}=await prepare(project,"javascript-threaded-host-callbacks");
	if(route==="reviewed")
	{
		const b=await readFile(new URL("../../tests/fixtures/candidate-npm-consumers/workshop-callbacks.binding-ir.json",import.meta.url));
		assert.equal(sha256(b),workshopReview);workshopObjectContract(JSON.parse(b));
		delete config.exports;await writeFile(join(project,"lean-bridge.exports.json"),JSON.stringify(config));
		await writeFile(join(project,"author.binding-ir.json"),b,{flag: "wx"});
	}
}
/**
 * A Box is a JavaScript-owned resource, not a Lean resource. The callback
 * must actually carry this Box in both directions, not just a numeric reading.
 *
 * @param ir - Public IR from the actual package.
 */
export function workshopObjectContract(ir)
{
	const box={kind: "named",id: "host:meter.Box"},t=one(ir.types.filter(v=>v.id===box.id));
	assert.deepEqual([t.kind,t.representation,t.host],["resource","identity",{dynamic: false,identity: "weak-canonical",targets: ["javascript"]}]);
	const find=n=>one(ir.declarations.filter(d=>d.source.declaration==="Workshop."+n));
	const lease=(s,type)=>assert.deepEqual([s.type,s.ownership,s.lifetime.scope],[type,"lease","explicit"]);
	const identity=find("identity"),map=find("mapBox");assert.equal(identity.parameters.length,1);lease(identity.parameters[0],box);lease(identity.result,box);
	assert.equal(map.parameters.length,2);lease(map.parameters[0],box);lease(map.result,box);
	assert.ok(map.effects.includes("async") && map.effects.includes("host-call"));
	const cb=map.parameters[1].type;assert.equal(cb.kind,"named");lease(map.parameters[1],cb);
	const c=one(ir.types.filter(v=>v.id===cb.id));assert.deepEqual([c.kind,c.representation,c.callable.resultMode,c.callable.invocation],["callback","identity","promise","many"]);
	assert.equal(c.callable.parameters.length,1);lease(c.callable.parameters[0],box);lease(c.callable.result,box);
	assert.deepEqual(c.callable.failure.errors,["error:JavaScriptCallbackError"]);
	return {hostObject: box.id,callback: cb.id,placements: [...workshopPlacements]};
}
/**
 * Four positions in one client; a browser engine does not stand in for another.
 *
 * @param observed - Caller results in a single browser.
 */
export function checkWorkshopObjectsBrowser(observed)
{
	const expected={visits: 2,levels: [8,8],drained: true};
	assert.deepEqual(observed,{page: expected,react: expected,worker: expected,text: "8:8"});
}
/**
 * Reinstall both verified archives, preserve the true entry point and compare after relocation.
 *
 * @param handoff - Original package-local npm archive pair.
 * @param report - Original, five-profile comparison for this author route.
 * @param checkout - Immutable candidate and locked TypeScript.
 * @param blob - Candidate Git blob reader.
 * @param compiler - TypeScript version and compiler digest.
 * @param [installByName] - Resolve the component from the verified feed without declaring its runtime.
 */
export async function replayWorkshopObjectClients(handoff,report,checkout,blob,compiler,installByName)
{
	checkWorkshopObjectsBrowser(report.browser);
	assert.deepEqual(report.node,report.browser.page);assert.deepEqual(report.typescript,report.node);assert.equal(report.typescriptVersion,compiler.typescript);
	assert.deepEqual(Object.keys(report.sources).sort(),Object.values(workshopFiles).sort());
	const sourceHashes={},files={};
	for(const [dest,name] of Object.entries(workshopFiles))
	{
		assert.equal(report.sources[name],sha256(blob(fixture+name)));sourceHashes[dest]=report.sources[name];
		files[dest]="javascript-threaded-host-callbacks/"+name;
	}
	return replayFiveConsumers(handoff,{...report,sourceHashes},checkout,compiler,files,true,undefined,installByName);
}
