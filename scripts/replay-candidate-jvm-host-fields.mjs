/** @file Inspect both original Maven builds and the two independent Java/Kotlin observations per installation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkManagedHostFieldBuilds} from "./lib/repaired-managed-host-field-build.mjs";
import {reinstallJvmHostFields} from "./lib/repaired-jvm-host-field-install.mjs";
import {hostRecordInputs} from "./lib/candidate-host-record-inputs.mjs";
import {checkJvmFieldArchive,checkJvmFieldInstall,jvmFieldsTitle} from "./lib/candidate-jvm-host-field-archive.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
const [out,...extra]=process.argv.slice(2);assert.ok(out,"Expected new receipt path");
const repair=extra.length>0;assert.deepEqual(extra,repair?["--repair"]:[]);
const candidate=repair?workshopPackageProduct:corpusCandidate;
const [run,job,verifier,tag]=repair?[49195827184,151341421791,"89fddfa036810ab184db969243daffec8068cc23","repaired-jvm-host-fields"]
	:[48267844555,148177717955,"778b4985758bb8a02b260807773312ad9ec914a3","jvm-host-fields"];
const hash=v=>sha256(canonicalJson(v)),get=p=>execFileSync("git",["show",candidate+":"+p],{cwd: new URL("../",import.meta.url)});
const inputs=hostRecordInputs("jvm",get),routes=["ordinary","reviewed"],controls={};for(const p of [
	inputs.test
	, ...["native-host-import-check","offline-author-cli","native-effect-consumers","package-set"].map(n=>"tests/helpers/"+n+".mjs")

	, ...["Installed.java","Installed.kt","WrongMeter.java","WrongMeter.kt"].map(n=>"tests/fixtures/jvm-host-record/"+n)
	, "tests/fixtures/dotnet-host-record/Workshop.lean"
	, "tests/fixtures/jvm-sync-io/settings.xml"
	, "tests/fixtures/jvm-sync-io/prerequisites.xml"
	, "src/release/package-set-receipt.mjs"])controls[p]=sha256(get(p));
assert.equal(hash({inputs,controls}),repair?"3113916de7a7e7f42612a37f9f78ee090372cb6c8549bc57644c3194c013a0c5":"ce9ad9ff510042151dd43bfa4e9a4c52b74c207113f12194b663e92cb2fc1d1d");
const {uploads,pins,events,log}=callbackUploads({
	run
	, job
	, verifier
	, tag
	, artifactStem: "jvm-host-fields"
	, artifactProduct: candidate
	, workflow: "candidate-jvm-host-fields.yml"
	, title: "Installed Java and Kotlin host-object field identity"
	, setup: ["Check out the verifier","Check out the immutable candidate","Check field inputs and prepare the offline Maven dependency seed"]
	, execution: "Run both clean builds and the relocated JVM callers"},
k=>k==="control"?"Retain comparison and original JVM reports":"Retain "+k.replace("-"," ")+" Maven package");
const json=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const {c,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const c=await json(join(root,"comparison.json")),expected=["comparison.json"],order=[];
	assert.deepEqual(c,{schemaVersion: 1,candidate,verifier,inputs,controls,tools: c.tools,trials: c.trials});
	assert.match(c.tools.java,/22\.0\.2/u);assert.match(c.tools.javac,/22\.0\.2/u);assert.equal(c.tools.runtime,"java.base@22.0.2");assert.match(c.tools.kotlinCompiler,/^[a-f0-9]{64}$/u);
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].packs,c.trials[1].packs);
	assert.notEqual(c.trials[0].packs.ordinary.receipt,c.trials[0].packs.reviewed.receipt);
	if(repair)checkManagedHostFieldBuilds(c.trials,"maven");
	for(const t of c.trials)
{
		const prefix=t.pass+"/",tap=await readFile(join(root,prefix+"run.tap"));expected.push(prefix+"run.tap");assert.equal(sha256(tap),t.tap);checkCorpusTap(tap.toString(),jvmFieldsTitle);
		order.push("JVM host fields "+t.pass+" started");assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.results).sort(),routes);
		for(const route of routes)
{
			const f=prefix+route+".execution.json",g=prefix+route+".package-set.json";expected.push(f,g);
			const e=await json(join(root,f)),pack=t.packs[route],results=t.results[route],receipt=await json(join(root,g));
			const old=JSON.parse(get("docs/evidence/jvm-host-record-20261126/"+route+".execution.json"));
			assert.deepEqual(e,{...old,packageSetSha256: hash(receipt)});assert.equal(hash(receipt),pack.receipt);assert.equal(hash(e),results.report);
			order.push(t.pass+" "+route+" installed JVM host fields "+hash({pack,results}));
}
}
	const comparison=hash(c);order.push("JVM host fields verified "+comparison);
	assert.deepEqual(events.filter(l=>/^JVM host fields (?:first started|second started|verified )|^(?:first|second) (?:ordinary|reviewed) installed JVM host fields /u.test(l)),order);
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());return {c,comparison};
});
const installs={},stock={};for(const t of c.trials)
{installs[t.pass]={};for(const route of routes)
{
	const key=t.pass+"-"+route;await withBoundedCandidateArchive(uploads[key],null,165,async root=>{
		const p=await checkJvmFieldArchive(join(root,"handoff"),route,inputs);assert.deepEqual(p,t.packs[route]);
		const i=await json(join(root,"installed.json"));assert.equal(hash(i),t.results[route].install);checkJvmFieldInstall(p,i);
		assert.deepEqual(i.observations,JSON.parse(get("docs/evidence/jvm-host-record-20261126/"+route+".execution.json")).observations);
		assert.deepEqual(await nativeArtifactPaths(root),[...repair?["compiler.json"]:[],"handoff/archives/workshop-1.0.0.jar","handoff/archives/workshop-1.0.0.pom","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256","installed.json"]);
		if(repair)
{
			assert.deepEqual(await json(join(root,"compiler.json")),t.captures[route]);
			if(t.pass==="first")
{
				stock[route]=await reinstallJvmHostFields({handoff: join(root,"handoff"),pack: p,installed: i,get,controls});
				console.log("Independently restored and relocated "+route+" Workshop Java and Kotlin callers.");
}
}
		installs[t.pass][route]=i;console.log("Replayed "+key+" JVM field package "+p.receipt);
	});
}}
const raw=canonicalJson({...c,installs,comparison,hosted: {run,job,attempt: 1,uploads: pins},log: sha256(log),scope: "installed-jvm-host-object-fields",...repair?{stock}:{}});
await writeFile(out,raw,{flag: "wx"});console.log("Verified JVM field receipt "+sha256(raw));
