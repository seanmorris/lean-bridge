/** @file Verify the new host-pair acceptance against authentic prior Lean answers, not invented test results. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { componentOracleAgreement,nativeOracleAnswers } from "../../scripts/lib/candidate-component-oracle.mjs";
import { componentOracleTargets,oracleProfiles,oracleRoutes } from "../../scripts/lib/candidate-oracle-handoff.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),bytes=k=>readFileSync(new URL(k+".json",dir));
const original=bytes("native-oracle-corpus"),base=JSON.parse(original),cross=JSON.parse(bytes("oracle-answers"));

test("the two reusable baseline answers are bound to the accepted four-host release upload on both routes",()=>{
	assert.deepEqual(oracleProfiles,["c","cpp","python","ruby"]);
	assert.equal(cross.candidate,corpusCandidate); assert.equal(cross.receipt,sha256(original));
	assert.equal(cross.receipt,JSON.parse(bytes("ledger")).nativeOracle.sha256); assert.equal(cross.upload,base.hosted.artifact.id);
	assert.deepEqual(Object.keys(cross.answers),["shop","telemetry"]); assert.equal(Object.keys(cross.inputs).length,4);
	for(const r of base.accepted)
	{
		const answer=cross.answers[r.library];
		assert.equal(Object.keys(answer).length,47); assert.equal(sha256(canonicalJson(answer)),r.oracle);
		assert.equal(r.oracle,nativeOracleAnswers[r.library]); assert.equal(cross.inputs[r.library+"/"+r.route],r.runs);
	}
});

test("component oracle rejects changed answers, different builds, runtime or source, and a missing installed host",()=>{
	const hash=sha256("test control"); assert.deepEqual(componentOracleTargets,["php-native","wit-wasi"]);
	for(const [id,oracle] of Object.entries(cross.answers)) for(const route of oracleRoutes)
	{
		const archives=componentOracleTargets.map(target=>({target,runtime: hash,archive: {path: target,sha256: sha256(target)}}));
		const copy={archives,bindingIr: hash,source: hash,model: hash,receipt: hash};
		const runs=archives.map(({target,archive})=>({
			library: id,path: route,profile: target,archive: {...archive,target}
			, reviewed: route==="reviewed-ir"
			, independentBuilds: 2
			, archiveSha256: archive.sha256
			, bindingIrSha256: hash
			, sourceTreeSha256: hash
			, declarationEvidence: {modelSha256: hash}
			, receiptSha256: hash,runtimeIdentity: hash,observation: {profile: target}
			, isolation: {sourcesRemovedBeforeInstall: true,compilerPathDisabled: true,offlineInstall: true}
			, oracle,oracleEvidence: {resultSha256: nativeOracleAnswers[id]}
		}));
		const check=(rows,copies=[copy,copy])=>componentOracleAgreement(id,route,copies,rows);
		check(runs); assert.throws(()=>check(runs.slice(0,1)));
		assert.throws(()=>check(runs,[copy,{...copy,model: sha256("different")}]));
		for(const changes of [{oracle: {}},{runtimeIdentity: "foreign"},{sourceTreeSha256: "other"},{archiveSha256: "other"},{isolation: {}}])
			assert.throws(()=>check([runs[0],{...runs[1],...changes}]));
	}
});
