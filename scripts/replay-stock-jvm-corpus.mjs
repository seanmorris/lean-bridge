/** @file Reinstall exact paired Maven archives and run the original JVM corpus through shutdown. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {jvmCallableConsumer,jvmCallablePublicChecks,jvmCallableRejections} from "../tests/helpers/jvm-callable-fixture.mjs";
import {jvmCompoundConsumer,jvmCompoundPublicChecks,jvmCompoundRejections} from "../tests/helpers/jvm-compound-fixture.mjs";
import {jvmStructuredCallableConsumer,jvmStructuredCallableExamples,jvmStructuredCallableRejections} from "../tests/helpers/jvm-structured-callable-fixture.mjs";
import {checkJvmCorpusBuild,jvmCallerEvidence,jvmFixtures} from "./lib/candidate-jvm-corpus.mjs";
import {replayJvmClient} from "./lib/stock-jvm-client.mjs";
import {replayJvmArchive} from "./lib/successor-jvm-archive.mjs";
import {verifiedRepairedJvmCases} from "./lib/successor-jvm-corpus.mjs";

const fixtures={
	callables: {source: jvmCallableConsumer,signatures: jvmCallablePublicChecks,rejections: jvmCallableRejections,kotlinMetadata: true}
	, compounds: {source: jvmCompoundConsumer,signatures: jvmCompoundPublicChecks,rejections: jvmCompoundRejections,kotlinMetadata: true}
	, "structured-callables": {
		source: jvmStructuredCallableConsumer
		, signatures: jvmStructuredCallableConsumer
		, rejections: jvmStructuredCallableRejections
		, examples: jvmStructuredCallableExamples
	}
};

const [mode,output,saved,...extra]=process.argv.slice(2);
assert.ok(["historical","repaired"].includes(mode)&&output&&!extra.length,"Expected historical|repaired NEW_REPORT [ORIGINAL_ZIP]");
assert.deepEqual(Object.keys(fixtures).sort(),Object.keys(jvmFixtures).sort());
const bytes=folder=>readFile(new URL("../docs/evidence/"+folder+"/jvm-corpus-hosted.json",import.meta.url));
const earlier=await bytes("successor-c601940"),repair=await bytes("package-repair-f3376a0");
verifiedRepairedJvmCases(earlier,repair);
const raw=mode==="repaired"?repair:earlier;
const parent=JSON.parse(raw),{upload: id,bytes: size,digest}=parent.hosted;
const artifact={id,size_in_bytes: size,digest};

const observations=[];
const comparison=await replayJvmArchive(artifact,saved,Object.keys(jvmFixtures),async(suite,pass,dir)=>{
	const rows=await checkJvmCorpusBuild(dir,suite);
	assert.deepEqual(rows,parent.results[suite]);
	const report=await readFile(join(dir,"report.json"));
	assert.equal(sha256(report),parent.passes[suite][pass].report);
	if(pass!=="first")return; // The second build must reproduce the same archives and callers.
	const {reports}=JSON.parse(report);
	for(const row of rows)for(const expected of row.callers)
	{
		const {profile}=expected;
		const original=reports.find(r=>r.path===row.path&&r.profile===profile);
		const [pkg]=original.packages;
		const {observation,jvm}=await replayJvmClient(dir,original,fixtures[suite]);
		const checks=Number(observation.results.find(entry=>entry.id===jvmFixtures[suite][1]+"/assertions").observed.integer);
		const result=jvmCallerEvidence({
			profile,packages: [pkg],jvm,observation,checks
			, bindingIrSha256: row.bindingIr,sourceRemovedBeforeInstallation: true
			, relocatedBeforeInstallation: true},pkg,suite);
		assert.deepEqual(result,expected);
		assert.deepEqual(jvm.documentation,original.jvm.documentation);
		assert.deepEqual(observation.results.filter(entry=>entry.status==="rejected-at-compile-time").map(entry=>entry.sourceSha256)
			,original.observation.results.filter(entry=>entry.status==="rejected-at-compile-time").map(entry=>entry.sourceSha256));
		observations.push({suite,route: row.path,archive: jvm.archiveSha256,result});
		console.log(suite,row.path,profile,checks,"checks, twice");
	}
},parent.sharedArchives);
assert.equal(sha256(comparison),parent.comparison);
assert.equal(observations.length,12);
await writeFile(output,canonicalJson({mode,parent: sha256(raw),observations}),{flag: "wx"});
