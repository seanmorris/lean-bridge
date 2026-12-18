/** @file Do not turn a post-move rebuild or one working WIT ABI into a passing default deployment. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkCursorProfiles,cursorDeployment} from "../../scripts/lib/candidate-wit-cursor-deployment.mjs";

const read=n=>readFileSync(new URL(n,import.meta.url));
const raw=read("../../docs/evidence/candidate-226b7fe8/wit-cursors-local.json"),r=JSON.parse(raw);
test("Watch verifies both independent source reviews and four repeated archives, but only its canonical launcher survives the move",()=>{
	const control=cursorDeployment(raw);
	assert.equal(control.contributesInstalledRows,0);
	assert.deepEqual(control.observed.map(x=>[x.profile,x.route,x.afterMove]),[
		["native-wit-canonical-task-v1","ordinary","passed"]
		, ["native-wit-canonical-task-v1","reviewed","passed"]
		, ["native-wit-task-v1","ordinary","loader-failure"]
		, ["native-wit-task-v1","reviewed","loader-failure"]
	]);
	for(const mode of ["pollable","canonical"])
		assert.equal(sha256(read("../fixtures/candidate-wit-cursors/"+mode+".binding-ir.json")),r.author.reviews[mode].source);
});
test("a relink, a swapped author or ABI, a missing second build and a changed user program do not satisfy this investigation",()=>{
	for(const edit of [
		x=>{x.client.rows["pollable-reviewed"].checks.relocated=true;}
		, x=>{x.client.rows["pollable-ordinary"].checks.runpath=["$ORIGIN/../lib"];}
		, x=>{x.client.rows["canonical-ordinary"].checks.after="";}
		, x=>{x.client.rows["canonical-reviewed"].checks.guest="0".repeat(64);}
		, x=>{x.client.rows["canonical-reviewed"].reviewed=null;}
		, x=>{x.client.rows["canonical-reviewed"].profile="native-wit-task-v1";}
		, x=>{x.rounds.pop();}
		, x=>{delete x.client.rows["pollable-reviewed"];}
	]) {
		const x=structuredClone(r);edit(x);
		for(const round of x.rounds)round.client=sha256(canonicalJson(x.client));
		assert.throws(()=>checkCursorProfiles(x));
	}
	const changed=structuredClone(r);changed.candidate="other";
	assert.throws(()=>cursorDeployment(canonicalJson(changed)));
});
