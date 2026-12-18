/** @file Check direct Subtype author selections and installed archive replay. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {structuralSubtypeReview} from "./helpers/structural-subtype-installed-fixture.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,directOutput,subtypeHosts,subtypeObserved,subtypePins} from "../scripts/lib/candidate-direct-subtype.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {checkDirectTrial} from "../scripts/lib/candidate-direct-subtype-replay.mjs";
import {directSite} from "../scripts/lib/candidate-direct-subtype.mjs";
import {strictFinPhp} from "../scripts/lib/candidate-php-direct-fin.mjs";

test("the candidate review names exactly the direct input constructor, not a produced-result check",()=>{
	const review=structuralSubtypeReview();assert.equal(sha256(canonicalJson(review)),subtypePins.review);checkSubtypeDeclaration(review);
	for(const change of [
		d=>{d.parameters=[];}
		, d=>{d.parameters[0].type.name="int";}
		, d=>{d.source.declaration+="Other";}
		, d=>{d.source.extensions["lean-lang.org/refinements"].parameters[0].constructor=null;}
		, d=>{d.source.extensions["lean-lang.org/refinements"].result.constructor="StructuralSubtypes.checkedPositive";}
	]){
		const copy=structuredClone(review);change(copy.declarations.find(d=>d.name==="scalar"));assert.throws(()=>checkSubtypeDeclaration(copy));
	}
});
for(const [h,host] of Object.entries(subtypeHosts))
{
	test(h+": the focused caller checks both the accepted value and exact refusal on either author route",async()=>{
		const path=new URL("./fixtures/candidate-direct-subtype/"+host.boundary,import.meta.url),bytes=await readFile(path);
		assert.deepEqual(adaptSubtypeCaller(bytes,"ordinary-source"),bytes);
		assert.equal(adaptSubtypeCaller(bytes,"reviewed-ir").toString(),bytes.toString().replace("arg0 was rejected","value0 was rejected"));
		assert.match(bytes.toString(),/arg0 was rejected by StructuralSubtypes\.checkedPositive/u);
		assert.ok(bytes.includes("checkedPositive rejected zero"));assert.throws(()=>adaptSubtypeCaller(bytes,"other"));
	});
	test(h+": every installed mode must report the full corpus and the recovery call after rejection",()=>{
		const full='{"checks":4119,"rejections":1042,"snapshotControls":6}\n',out=[full,directOutput],portable=h==="ruby"||h==="rust",php=h==="php-native";
		const create=()=>({
			archive: "a".repeat(64),source: "b".repeat(64),bounds: "c".repeat(64)
		, observations: portable
			?[false,true].map(relocated=>({relocated,outputs: [...out]}))
			:out.map((s,i)=>({id: i?"boundary":"original",source: (i?"c":"b").repeat(64),...php?{cold: {weak: s,strict: s},relocated: {weak: s,strict: s}}:{original: s,relocated: s}}))});
		assert.equal(subtypeObserved(h,create()).checks,4119);
		for(const [i,bad] of [[0,full.replace("1042","1041")],[1,directOutput.replace("zero\n1","zero\n0")],[1,directOutput.replace(/^[0-9]+/u,"7")]])
{
			const c=create();if(portable)c.observations[1].outputs[i]=bad;else if(php)c.observations[i].relocated.strict=bad;else c.observations[i].relocated=bad;
			assert.throws(()=>subtypeObserved(h,c));
}
		const c=create();c.observations.pop();assert.throws(()=>subtypeObserved(h,c));
	});
}

test("archive replay binds each route, public source, archive and installation closure",async()=>{
	const hash=v=>sha256(canonicalJson(v)),h=v=>sha256(v),review=structuralSubtypeReview(),route="ordinary-source",pass="first";
	const model={bindingIr: review,bindingIrSha256: hashBindingIr(review),sourceIdentity: {sourceTreeSha256: subtypePins.trees[route]},exports: [{name: "StructuralSubtypes.scalar",refinements: directSite}]};
	const modelBytes=Buffer.from(canonicalJson(model)),inputs={review,client: {},bounds: {}},receipt={test: "synthetic-evidence-control"},packages={},clients={};
	const tools={php: {version: "8.3.1",composerVersion: "Composer version 2.1",php: h("php"),composer: h("composer")}};
	for(const [host,desc] of Object.entries(subtypeHosts))
{
		const src=inputs.client[host]=await readFile(new URL("./fixtures/structural-subtype-consumers/"+desc.caller,import.meta.url));
		const edge=inputs.bounds[host]=await readFile(new URL("./fixtures/candidate-direct-subtype/"+desc.boundary,import.meta.url));
		const p=packages[desc.target]={archive: h(host),manifest: h("inner"),fileSet: h("member set")};
		const output=['{"checks":4119,"rejections":1042,"snapshotControls":6}\n',directOutput],c=clients[host]={archive: p.archive};
		if(host==="dotnet"||host==="php-native")
{
			const feed={entry: host},deps=h("deps"),t={php: {sha256: tools.php.php},composer: {sha256: tools.php.composer}};
			if(host==="php-native")p.composer={artifact: {sha256: p.archive},manifest: p.manifest,fileSet: p.fileSet,dependency: deps,feed: hash(feed)};
			c.observations=[src,edge].map((s,i)=>{
				const common={id: i?"boundary":"original",source: h(s),closure: {receiptSha256: p.manifest,packageFileSetSha256: p.fileSet}};
				if(host==="dotnet")return {...common
					, original: output[i],relocated: output[i]
				, closure: {...common.closure,interpreterSha256: h("dotnet")
					, cacheFilesSha256: h("cache")
					, buildInputsSha256: h("inputs")
					, deployedFilesSha256: h("deployment"+i)}};
				const modes={weak: output[i],strict: output[i]};return {...common
					, strict: h(strictFinPhp(s))
					, cold: modes
					, relocated: {...modes}
					, feed
					, tools: t
					, closure: {...common.closure,dependencyFilesSha256: deps,generatedFilesSha256: h("generated"),vendorFilesSha256: h("vendor"),toolsSha256: hash(t)}};
			});
}else
{
			Object.assign(c,{source: h(src),bounds: h(edge),observations: [false,true].map(relocated=>({relocated,outputs: [...output]}))});
			if(host==="rust")
{p.vendor={archive: h("deps")};Object.assign(c,{registry: p.vendor.archive,sourceRemoved: true,lock: h("lock"),executables: {consumer: h("consumer"),bounds: h("bounds")}});}
			else c.interpreter=h("ruby");
}
}
	const trial={route,pass,clients,release: {binding: model.bindingIrSha256,sourceTree: subtypePins.trees[route],model: h(modelBytes),receipt: hash(receipt)}};
	const call=t=>checkDirectTrial({route,pass,trial: t,receipt,modelBytes,inputs,callerTools: tools,packages});
	assert.equal(call(trial).original,hash(trial));
	for(const mutate of [
		t=>{t.route="reviewed-ir";}
		, t=>{t.clients.ruby.source=h("different caller");}
		, t=>{t.clients.rust.registry=h("other registry");}

		, t=>{t.clients.dotnet.observations[1].closure.receiptSha256=h("other archive");}
		, t=>{t.clients["php-native"].observations[0].strict=h("other script");}
		, t=>{t.release.receipt=h("other receipt");}
		, t=>{t.clients.ruby.archive=h("other gem");}]){
		const changed=structuredClone(trial);mutate(changed);assert.throws(()=>call(changed));
		}
});
