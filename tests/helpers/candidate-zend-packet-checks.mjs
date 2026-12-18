/** @file Isolate the completed PHP-Wasm Packet upload from sibling job logs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr} from "./native-alias-fixture.mjs";
import {phpVariantReviewedIr} from "./php-variant-fixture.mjs";
import {phpWasmAliasConsumer} from "./php-wasm-alias-fixture.mjs";
import {phpWasmVariantConsumer} from "./php-wasm-variant-fixture.mjs";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {zendPacketSuites,zendPacketMembers,checkZendPacketObservation} from "../../scripts/lib/candidate-zend-packet-fields.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {packetBuildEvents} from "../../scripts/lib/candidate-zend-packet-origin.mjs";

test("packet replay uses only the selected CI step, never a sibling's log or an unfinished upload",()=>{
	const step=id=>"##[group]Run bash ../verifier/scripts/run-candidate-zend-signature-ci.sh "+id,upload="##[group]Run actions/upload-artifact@v7";
	const e=[step("aliases"),"alias tools","php-wasm-aliases checked: A",upload,step("variants"),"variant tools","php-wasm-variants checked: B",upload];
	assert.deepEqual(packetBuildEvents(e,"variants"),e.slice(5,7));assert.deepEqual(packetBuildEvents(e,"aliases"),e.slice(1,3));
	for(const bad of [e.slice(0,-1),e.filter(l=>l!==step("variants")),[...e,step("variants")],[...e.slice(0,-1),step("aliases")]])assert.throws(()=>packetBuildEvents(bad,"variants"));
});

const pins={
	aliases: ["dfb1c49ee035a80443e4e5d3893b4fdb9a5966882656b506a1217892d815762c","082d08097e3c170c5a49bcd9530f7322ccf3a54b25ed74010853eea167712238"]
	, variants: ["224f2585957b3974c8e45898df043745f9fc105ce3113fbf12df2f2cd3483f1c","b2c9c305605a950ede0c37666e993f2e58ce5dc644fc359dcf2b700d9e09848c"]
};
for(const [suite,[,fixture,flag,title]] of Object.entries(zendPacketSuites))
{
	const alias=fixture==="aliases",key=alias?"alias":"variant",review=alias?nativeAliasReviewedIr:phpVariantReviewedIr,caller=alias?phpWasmAliasConsumer:phpWasmVariantConsumer;
	test(suite+" requires the public call to inspect the typed fields after returning from Lean",()=>{
		assert.equal(sha256(caller("weak","ordinary-source")),pins[fixture][1]);
		for(const mode of ["weak","strict"])for(const path of ["ordinary-source","reviewed-ir"])
{
			const src=caller(mode,path),ir=structuredClone(review()),members=zendPacketMembers(suite,ir,src);
			assert.deepEqual(members.map(m=>[m.shape,m.member]),alias?[["alias","count"]]:[["variant","current"],["list","events"]]);
			assert.throws(()=>zendPacketMembers(suite,ir,src.replaceAll(alias?"change_packet":"echo_nested","unused")));
			const record=ir.types.find(t=>t.name==="Packet");record.fields.find(f=>f.name===(alias?"count":"current")).type={kind: "primitive",name: "bool"};
			assert.throws(()=>zendPacketMembers(suite,ir,src));
}
		const source=caller("weak","ordinary-source"),raw=alias?source.match(/\$cases = \[([\s\S]*?)\n\];/u)[1]:source.match(/\$primitives = \[([^\]]+)\];/u)[1];
		const names=[...raw.matchAll(alias?/'([a-z0-9]+)' =>/gu:/'([a-z0-9]+)'/gu)].map(m=>m[1]);
		if(alias)names.push(...[...source.matchAll(/\$cases\['(\w+)'\] = \$cases\['\w+'\]/gu)].map(m=>m[1]));
		const primitives=alias?names.map(name=>({name,checks: 1})):names;
		const ok={php: "8.4.1",checks: 20001,aliases: 27,families: 7,constructors: 18,calls: 4001,rejected: 51,primitives};
		checkZendPacketObservation(suite,ok);for(const edit of [{php: "8.3.1"},{checks: 0},{primitives: primitives.slice(1)},{primitives: primitives.map(()=>primitives[0])},alias?{aliases: 1}:{rejected: 0}])assert.throws(()=>checkZendPacketObservation(suite,{...ok,...edit}));
	});
	const cwd=process.env.LEAN_BRIDGE_ZEND_PACKET_INPUT;
	if(cwd)test(suite+" stages the frozen test byte-for-byte and imports its real install helper",async t=>{
		const scratch=await mkdtemp(join(tmpdir(),"lb-zend-packet-preflight-"));t.after(()=>rm(scratch,{recursive: true,force: true}));
		const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
		const name=suite+".test.mjs",raw=git("show",corpusCandidate+":tests/"+name);
		assert.equal(sha256(raw),pins[fixture][0]);assert.equal(sha256(git("show",corpusCandidate+":tests/fixtures/"+key+"-consumers/php-wasm.php")),pins[fixture][1]);
		const staged=await stageObservedPackageTest(cwd,name,scratch,join(scratch,"evidence"),false,"php-wasm");assert.deepEqual(await readFile(staged),raw);
		const env={...process.env,["LEAN_BRIDGE_PHP_WASM_"+flag+"_TEST"]: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-reporter=tap",staged],{cwd,env,encoding: "utf8"});
		assert.ok(tap.includes("ok 1 - "+title+" # SKIP"));assert.ok(tap.includes("# fail 0"));
	});
}
