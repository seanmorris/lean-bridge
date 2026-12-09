/** @file Authenticate one hosted native suite and its original package payloads without retaining another ZIP copy. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { readOwnedPerlCallbackVariantTar as readPackage } from "../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { checkCFamilyBuild,nativeCorpusSuites } from "./lib/candidate-c-family-corpus.mjs";
import { cFamilyOrigin,checkCFamilyComparisonLog,checkCFamilyOrigin } from "./lib/candidate-c-family-origin.mjs";
import { cFamilyPositionFacts } from "./lib/candidate-c-family-positions.mjs";
import { directIdentityContract,directIdentityPositions,directIdentitySource } from "./lib/candidate-callable-identity.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {containerOrigin,containerUpload,checkNativeContainerOrigin,checkNativeContainerComparison} from "./lib/candidate-native-container-origin.mjs";
import {nativeContainerField,nativeContainerFieldSuites} from "./lib/candidate-native-container-fields.mjs";
import {checkContainerAuthor} from "./lib/candidate-native-container-author.mjs";

const [checkout,suite,out,previous,...extra]=process.argv.slice(2);
const member=Object.hasOwn(nativeContainerFieldSuites,suite),suites=member?nativeContainerFieldSuites:nativeCorpusSuites,lane=member?containerOrigin:cFamilyOrigin;
assert.ok(out && !extra.length && Object.hasOwn(suites,suite),"Expected candidate checkout, named C-family suite, new compact output, and optional original ZIP");
const output=resolve(out),saved=previous && await realpath(previous),cwd=await realpath(checkout);
process.chdir(cwd); const git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run);
assert.equal(run.status,"completed","Wait for the original run to finish");
const job=member?singleAttemptJob(api,run):api("jobs/"+lane.job);assert.equal(job.id,lane.job);
const list=api("runs/"+run.id+"/artifacts?per_page=100"); assert.equal(list.artifacts.length,list.total_count); assert.ok(list.total_count<=Object.keys(suites).length);
const uploadName=member?containerUpload(suite):"candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier;
const chosen=list.artifacts.filter(a=>a.name===uploadName); assert.equal(chosen.length,1);
const a=api("artifacts/"+chosen[0].id); assert.equal(a.id,chosen[0].id);
const log=corpusApi("jobs/"+job.id+"/logs");
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
if(member)checkNativeContainerOrigin(suite,run,job,a,events);
else{
	checkCFamilyOrigin(suite,run,job,a);
	assert.ok(events.some(s=>s.startsWith("Lean (version 4.32.2,") && s.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
}
await withBoundedCandidateArchive(a,saved,member?280:330,async root=>{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw);
	if(member){assert.equal(raw.toString(),canonicalJson(c));checkNativeContainerComparison(events,suite,sha256(raw));}
	else checkCFamilyComparisonLog(log,suite,sha256(raw));
	assert.deepEqual(Object.keys(c).sort(),["candidate","rows","suite","test","verifier"]);
	assert.deepEqual([c.verifier,c.candidate,c.suite,c.test],[lane.verifier,corpusCandidate,suite,sha256(git("show",corpusCandidate+":tests/"+suite+".test.mjs"))]);
	const originals={},first=join(root,"first");
	const fixture=suites[suite][1],helper=n=>import(pathToFileURL(join(cwd,"tests/helpers/"+n+".mjs")));
	for(const pass of ["first","second"])
	{
		const f=join(root,pass); assert.deepEqual(await checkCFamilyBuild(f,suite,pass==="second" ? first : null),c.rows);
		originals[pass]={report: sha256(await readFile(join(f,"report.json"))),tap: sha256(await readFile(join(f,"run.tap"))),relocations: {}};
		for(const row of c.rows)
			originals[pass].relocations[row.profile+"/"+row.path]=sha256(await readFile(join(f,row.path,row.profile+"-relocation.json")));
		if(member)for(const route of ["ordinary-source","reviewed-ir"]) {
			const tree=await checkContainerAuthor(fixture,route,join(f,route),git,helper);
			assert.ok(c.rows.filter(r=>r.path===route).every(r=>r.sourceTree===tree));
		}
	}
	const sources={},scopes={},identity={},compilers={};
	for(const row of c.rows)
	{
		if(member){
			assert.match(row.compiler.version,/^\d+\.\d+(?:\.\d+)?$/u);if(compilers[row.profile])assert.deepEqual(compilers[row.profile],row.compiler);else compilers[row.profile]=row.compiler;
		}else assert.equal(events.filter(s=>s===row.compiler.sha256+"  /usr/bin/"+(row.profile==="c" ? "cc" : "c++")).length,1);
		const dir=join(first,row.path),modelBytes=await readFile(join(dir,"model.json")),client=await readFile(join(dir,row.profile+"-caller."+row.profile));
		let source;
		if(fixture==="aliases")source=(await helper("native-alias-consumers")).nativeAliasConsumer(row.profile);
		else if(fixture==="lists")source=await (await helper("native-list-consumers")).nativeListConsumer(row.profile);
		else if(fixture==="compounds") source=await (await helper("native-compound-consumers")).nativeCompoundConsumer(row.profile);
		else if(row.profile==="cpp") source=git("show",corpusCandidate+":tests/fixtures/"+(fixture==="callables" ? "callable" : "structured-callable")+"-consumers/cpp.cpp");
		else if(fixture==="callables") source=(await helper("callable-c-consumer")).callableCConsumer();
		else source=(await helper("structured-callable-c-consumer")).structuredCallableCConsumer();
		assert.deepEqual(Buffer.from(source),client); assert.equal(sha256(client),row.caller); sources[row.profile]=row.caller;
		const archive=await readFile(join(dir,"handoff",row.archive.path)); assert.equal(sha256(archive),row.archive.sha256);
		const files=readPackage(archive,row.archive.path.slice("archives/".length,-".tar.gz".length)),manifest=files.get("lean-bridge-package.json"),m=JSON.parse(manifest);
		assert.equal(sha256(manifest),row.manifest); assert.equal(sha256(canonicalJson(m.files)),row.files);
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
		for(const [path,expected] of Object.entries(m.files))
		{
			const bytes=files.get(path); assert.deepEqual({bytes: bytes.length,sha256: sha256(bytes)},expected);
		}
		assert.deepEqual(files.get("share/lean-bridge/component/model.json"),modelBytes); assert.equal(sha256(modelBytes),row.model);
		const ir=JSON.parse(modelBytes).bindingIr;
		const embedded=p=>files.get("share/lean-bridge/"+p);
		assert.deepEqual(JSON.parse(embedded("component/binding-ir.json")),ir);
		assert.equal(sha256(embedded("runtime.json")),m.runtimeIdentity);
		for(const [path,hash] of [["component/native-component.json",m.componentReceiptSha256],["native-c-adapter.json",m.adapterReceiptSha256]])
			assert.equal(sha256(canonicalJson(JSON.parse(embedded(path)))),hash);
		if(fixture==="callables")
		{
			assert.equal(directIdentitySource(row.profile,client.toString()),row.caller);
			const contract=directIdentityContract(ir); assert.deepEqual(contract,directIdentityPositions);
			identity[row.profile+"/"+row.path]=contract;
		}
		const positions=member?nativeContainerField(ir,fixture,row.profile,client):cFamilyPositionFacts(fixture,ir,row.profile,client.toString());
		if(member){
			assert.deepEqual(positions,row.member);
			assert.deepEqual([m.kind,m.profile,m.glibcMinimumVersion],["lean-bridge-native-c-package","native-library-v1","2.38"]);
			for(const lib of row.libraries)assert.equal(files.get("lib/"+lib).readUInt32BE(0),0x7f454c46);
		}
		if(scopes[row.profile]) assert.deepEqual(positions,scopes[row.profile]); else scopes[row.profile]=positions;
		assert.deepEqual([m.runtimeIdentity,m.bindingIrSha256,m.ecosystem],[row.runtime,row.binding,row.profile]);
		const prefix=fixture==="structured-callables" ? "structured" : fixture;
		assert.equal(sha256(files.get("include/"+prefix+(row.profile==="c" ? ".h" : ".hpp"))),row.header);
		for(const lib of row.libraries) assert.ok(files.has("lib/"+lib));
	}
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const receipt=canonicalJson({
		...c
		, schemaVersion: 1,scope: member?"installed-native-container-field":"installed-native-corpus-archive"
		, comparison: sha256(raw),log: sha256(log),originals,sources,scopes,identity
		, hosted: {
			run: run.id,attempt: run.run_attempt,job: job.id,conclusion: job.conclusion
			, upload: a.id,digest: a.digest,bytes: a.size_in_bytes,expires: a.expires_at
		}
	});
	await writeFile(output,receipt,{flag: "wx"}); console.log(suite+" archive: "+sha256(receipt));
});
