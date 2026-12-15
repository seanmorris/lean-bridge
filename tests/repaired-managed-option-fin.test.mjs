/** @file Verify bounded optional values in managed applications. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {originalOptionReplies,checkReplyInputs,checkReplyTrial} from "../scripts/lib/repaired-managed-option-fin.mjs";
import {optionRepliesConfig} from "../scripts/lib/candidate-fin-option-replies.mjs";
import {replyTargets,replyPins} from "../scripts/lib/candidate-managed-option-fin.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
test("four original optional-Fin reply programs cannot be replaced by input-only or unchecked-boundary callers",async()=>{
	const old=await originalOptionReplies(),seen=new Set();
	const sources={...old.groups["ordinary-source"].sources,"tests/helpers/copied-fixture-install.mjs": "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"
		, "tests/helpers/pkg-config-arguments.mjs": "ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0"};
	checkReplyInputs(old,sources);assert.throws(()=>checkReplyInputs(old,{...sources,"verifier:bounds.cs": sources["verifier:valid.cs"]}));
	for(const route of ["ordinary-source","reviewed-ir"])for(const pass of ["first","second"])
{
		const orig=old.records[route][pass],t=structuredClone(orig.trial),r=t.release,rv=route==="reviewed-ir",runtime=orig.packages.nuget.runtime;
		assert.match(runtime,/^[0-9a-f]{64}$/u);
		t.capture={
			product: workshopPackageProduct
			, route
			, pass
			, tree: r.sourceTree
			, author: sha256(route+pass+"author")
			, output: sha256(route+pass+"output")
			, cache: {policy: "off",directory: null}
			, targets: ["maven","nuget","php-native"]
			, config: sha256(canonicalJson({...optionRepliesConfig(rv?"reviewed":"ordinary"),targets: replyTargets}))
			, binding: r.binding
			, model: r.model
			, review: rv?replyPins.review:null
			, runtime
			, receipt: r.receipt
			, archives: r.archives};
		checkReplyTrial(old,route,pass,t,runtime,seen);
		assert.throws(()=>checkReplyTrial(old,route,pass,t,runtime,seen),/reused/u);
		for(const edit of [
			v=>v.capture.targets.pop()
			, v=>v.clients.kotlin.observations[1].original=v.clients.kotlin.observations[0].original

			, v=>v.clients["php-native"].observations[1].relocated.strict="no refusals"
			, v=>v.clients.dotnet.observations[0].source=v.clients.dotnet.observations[1].source
			, v=>v.capture.review=sha256("other review")
			, v=>v.release.contract.direction="lean-to-application"]){
			const changed=structuredClone(t);edit(changed);assert.throws(()=>checkReplyTrial(old,route,pass,changed,runtime,new Set()));
			}
}assert.equal(seen.size,8);
});
