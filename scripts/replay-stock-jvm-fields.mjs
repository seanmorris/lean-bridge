/** @file Replay the installed Java and Kotlin field callers, independent of producer fault injection. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {jvmAliasConsumer,jvmAliasPublicChecks,jvmAliasRejections} from "../tests/helpers/jvm-alias-fixture.mjs";
import {jvmCollectionConsumer,jvmCollectionPublicChecks,jvmCollectionRejections} from "../tests/helpers/jvm-collection-fixture.mjs";
import {jvmVariantConsumer,jvmVariantPublicChecks,jvmVariantRejections} from "../tests/helpers/jvm-variant-fixture.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {extendPacketClient} from "./lib/candidate-jvm-container-fields.mjs";
import {jvmFieldSuites} from "./lib/candidate-jvm-corpus.mjs";
import {jvmFieldPass} from "./lib/repaired-jvm-field-pass.mjs";
import {replayJvmClient} from "./lib/stock-jvm-client.mjs";
import {jvmFieldParents} from "./lib/stock-jvm-field-audit.mjs";
import {replayJvmArchive} from "./lib/successor-jvm-archive.mjs";

const fixtures={
	collections: {source: jvmCollectionConsumer,signatures: jvmCollectionPublicChecks,rejections: jvmCollectionRejections}
	, aliases: {source: jvmAliasConsumer,signatures: jvmAliasPublicChecks,rejections: jvmAliasRejections,kotlinMetadata: true}
	, variants: {
		source: host=>extendPacketClient("variants",host,jvmVariantConsumer(host))
		, signatures: jvmVariantPublicChecks
		, rejections: jvmVariantRejections,kotlinMetadata: true
	}
};
const [mode,output,saved,...extra]=process.argv.slice(2);
assert.ok(["historical","repaired"].includes(mode)&&output&&!extra.length,"Expected historical|repaired NEW_REPORT [ZIP_DIRECTORY]");
const {historical,repaired}=await jvmFieldParents();
const raw=mode==="repaired"?repaired:historical,parent=JSON.parse(raw);
const observations=[],suites=Object.keys(jvmFieldSuites);
for(const suite of suites)for(const route of Object.values(parent.suites[suite].routes))
	for(const [host,caller] of Object.entries(route.callers))
	{
		const fixture=fixtures[suite],source=fixture.source(host);
		const program=fixture.kotlinMetadata&&host==="kotlin"?source.replace("fun main() {","fun main() {\n    checkKotlinMetadata()"):source;
		assert.equal(sha256(program),caller.source,suite+"/"+host+" public caller");
	}
const zip=name=>saved?join(saved,name+".zip"):null;
const artifact=pin=>({id: pin.id??pin.upload,size_in_bytes: pin.bytes,digest: pin.digest});
const results=items=>items.map(({id,status,observed,sourceSha256})=>[id,status,observed,sourceSha256]);
const visit=async(suite,pass,dir)=>{
	const s=parent.suites[suite],original=s.originals[pass],test=s.test??original.test;
	const verified=await jvmFieldPass(dir,suite,test,null);
	assert.deepEqual(verified.original,{test,...original});
	if(mode==="repaired")assert.deepEqual(verified.routes,s.routes);
	if(pass!=="first")return;
	const {reports}=JSON.parse(await readFile(join(dir,"report.json")));
	for(const report of reports)
	{
		const {profile,path: route}=report;
		const {jvm,observation}=await replayJvmClient(dir,report,fixtures[suite]);
		for(const key of [
			"archiveSha256","pomSha256","bindingIrSha256"
			, "packageReceiptSha256","compiledProjectionSha256"
			, "declarationsSha256","consumerSourceSha256","signaturesSha256"
			, "runtimeModules","nativeLibraries"
		])
			assert.deepEqual(jvm[key],report.jvm[key],key);
		assert.deepEqual(results(observation.results),results(report.observation.results));
		const matches=observation.results.filter(x=>x.status==="matched");
		const count=key=>Number(matches.find(x=>x.id===suite+"/"+key).observed.integer);
		const checks=count("assertions"),calls=report.calls===undefined?null:count("calls");
		const rejections=observation.results.filter(x=>x.status==="rejected-at-compile-time").map(x=>x.id);
		observations.push({
			suite,route,profile,archive: jvm.archiveSha256,pom: jvm.pomSha256
			, source: jvm.consumerSourceSha256,signatures: jvm.signaturesSha256
			, checks,calls,rejections
		});
		console.log(suite,route,profile,checks,"checks, twice");
	}
};
if(mode==="repaired")
{
	const comparison=await replayJvmArchive(artifact(parent.hosted),zip(mode),suites,visit,parent.sharedArchives);
	assert.equal(sha256(comparison),parent.comparison);
}
else for(const suite of suites)
{
	const collections=suite==="collections",name=collections?suite:suite+"-first";
	await withBoundedCandidateArchive(artifact(parent.hosted.uploads[name]),zip(name),collections?256:128,
		root=>visit(suite,"first",collections?join(root,suite,"first"):root));
}
assert.equal(observations.length,12);
await writeFile(output,canonicalJson({mode,parent: sha256(raw),observations}),{flag: "wx"});
