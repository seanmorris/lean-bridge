/** @file Check Python and Ruby clients that already ran in the native oracle producer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusHostCase} from "../../tests/fixtures/type-corpus/cases.mjs";
import {corpusCaseSupported,validateCorpusDeclarations,validateCorpusObservation} from "../../tests/helpers/type-corpus.mjs";
import {validateReviewedCorpusBuild} from "../../tests/helpers/type-corpus-reviewed-native.mjs";

/**
 * Validate a real install against the wheel/gem's embedded model and the independent Lean oracle.
 *
 * @param options - Authenticated producer inputs and actual recorded host execution.
 */
export function scriptedOracleInstall(options)
{
	const {root,library: l,route,product,model,copy,cases,row: r,log}=options,host=r.profile;
	assert.ok(["python","ruby"].includes(host));const python=host==="python",target=python?"pypi":"rubygems";
	const [{runtime,archive}]=copy.archives.filter(a=>a.target===target);
	const version=python?"3.11.18":"3.3.12",module=l[host+"Module"];
	assert.equal(r.independentBuilds,2);assert.equal(r.observation.hostVersion,version);
	assert.ok(log.includes(python?"Successfully set up CPython ("+version+")":"ruby "+version+" ("));
	assert.deepEqual([r.library,r.path,r.archiveSha256,r.runtimeIdentity,r.archive,r.observation.module],
		[l.id,route,archive.sha256,runtime,{...archive,target,name: l.id+"-corpus",version: "1.0.0"},module]);
	assert.deepEqual(r.isolation,{compilerPathDisabled: true,offlineInstall: true,sourcesRemovedBeforeInstall: true});
	assert.deepEqual(r.declarationEvidence.signatures,validateCorpusDeclarations(l,model));
	if(route==="reviewed-ir")validateReviewedCorpusBuild(r,l);else assert.equal(r.reviewed,undefined);
	assert.deepEqual([r.rejection.status,r.rejection.code,r.rejection.export],["unsupported","native-elaboration-unsupported",l.pendingExport+"Variant"]);
	validateCorpusObservation(l,cases,r.oracle,r.observation);
	const path=join(root,"blobs",archive.sha256),opts={maxBuffer: 8<<20};
	const data=python?null:execFileSync("tar",["-xOf",path,"data.tar.gz"],{maxBuffer: 80<<20});
	const member=n=>python?execFileSync("unzip",["-p",path,module+"/lean_bridge/component/"+n],opts):execFileSync("tar",["-xzOf","-","lean-bridge/component/"+n],{...opts,input: data});
	const raw=member("model.json"),ir=JSON.parse(member("binding-ir.json"));assert.deepEqual(JSON.parse(raw),model);
	assert.deepEqual(ir,model.bindingIr);assert.equal(hashBindingIr(ir),copy.bindingIr);
	const git=file=>sha256(execFileSync("git",["show",product+":"+file],{maxBuffer: 2<<20}));
	const caller=git("tests/fixtures/type-corpus/consumers/"+host+"."+(python?"py":"rb"));
	const positives={};
	for(const entry of cases)
	{
		if(!corpusCaseSupported(l,entry,host))continue;
		const kind=corpusHostCase(entry,host).expectation.kind;if(kind==="compile-rejection")continue;
		const rows=r.observation.results.filter(x=>x.id===entry.id);assert.equal(rows.length,1);
		assert.equal(rows[0].status,kind==="lean-oracle"?"matched":"rejected-as-expected");
		if(kind==="lean-oracle")for(const c of entry.coverage)for(const p of c.positions)(positives[[host,c.shape,route,p].join("/")]??=[]).push(entry.id);
	}
	const installer=git("tests/helpers/type-corpus-native.mjs"),observation=sha256(canonicalJson(r.observation));
	const errors=r.observation.results.filter(x=>x.status==="rejected-as-expected").map(x=>x.id);
	return {host,version,module,archive,caller,installer,runtime,model: sha256(raw),ir: copy.bindingIr,observation,cases: r.observation.results.length,positives,errors};
}
