/** @file Reconstruct the authors and verify installed bounded-value calls against the original archives. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {finLanguages,finLanguageRoutes} from "./candidate-language-fin.mjs";
import {inspectLanguageFinPackage,checkFinVendor} from "./candidate-language-fin-archives.mjs";
import {finReplayLane} from "./candidate-fin-replay-lanes.mjs";
export {finOrigin} from "./candidate-fin-replay-lanes.mjs";

const keys=(o,xs)=>assert.deepEqual(Object.keys(o).sort(),[...xs].sort());
const digest=s=>assert.match(s,/^[0-9a-f]{64}$/u);
const once=(events,line)=>assert.equal(events.filter(s=>s===line).length,1,line);

/**
 * Validate the digest-bound outcome from both deployment locations, including the extra host requirements.
 *
 * @param host - Python, Ruby or Rust.
 * @param trace - Installed observations from the authenticated job.
 * @param expected - Independent archive and client identities, interpreter floor or offline registry.
 * @param suite - Original or optional-reply client suite, from the verifier.
 */
export function checkLanguageFinTrace(host,trace,expected,suite="language-fin")
{
	const common=["archive","source","bounds","observations"],extra={python: ["version","interpreter","inner","baseline"],ruby: ["interpreter"],rust: ["lock","executables","registry","sourceRemoved"]};
	keys(trace,[...common,...extra[host]]);for(const k of common.slice(0,3)) assert.equal(trace[k],expected[k],k);
	const outputs=finReplayLane(suite).expected(host);
	assert.deepEqual(trace.observations,[false,true].map(relocated=>({relocated,outputs})));
	if(host==="python")
	{assert.equal(trace.version,expected.version);assert.equal(trace.inner,expected.inner);digest(trace.baseline);}
	if(host!=="rust") digest(trace.interpreter);
	else
	{
		assert.equal(trace.registry,expected.registry);assert.equal(trace.sourceRemoved,true);digest(trace.lock);
		keys(trace.executables,["consumer","bounds"]);for(const v of Object.values(trace.executables)) digest(v);
		assert.notEqual(trace.executables.consumer,trace.executables.bounds);
	}
}

/**
 * Verify one original Actions ZIP, rebuilding only the tiny author source tree, not the delivered archives.
 *
 * @param root - Extracted and authenticated original upload for this route.
 * @param route - Ordinary or reviewed source.
 * @param blob - Immutable Git blob reader taking commit and path.
 * @param events - Original first-attempt log lines without timestamps.
 * @param suite - The named first-attempt job, selected independently of the ZIP.
 */
export async function replayLanguageFinRoute(root,route,blob,events,suite="language-fin")
{
	assert.ok(finLanguageRoutes.includes(route));const reviewed=route==="reviewed";
	const lane=finReplayLane(suite),{sourceSet,reviewSha}=lane,optional=suite==="option-fin";
	const configFile="lean-bridge.exports.json",reviewFile="api.binding-ir.json";
	const names=["handoff","vendor","model.json","comparison.json",configFile,...reviewed?[reviewFile]:[]];
	assert.deepEqual((await readdir(root)).sort(),names.sort());
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(c));
	keys(c,["schemaVersion","candidate","verifier","route","sources","contract","tools","builds","runs",...optional?["suite"]:[]]);
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.route],[1,corpusCandidate,lane.verifier,route]);if(optional) assert.equal(c.suite,suite);
	once(events,route+" candidate language Fin receipt "+sha256(raw));
	const source={},review=lane.review();assert.equal(sha256(canonicalJson(review)),reviewSha);
	const profiles=Object.entries(finLanguages),targets=Object.fromEntries(profiles.map(([,v])=>[v.target,{name: lane.packageName,version: "1.0.0"}]));
	const config={...lane.configure(route),targets};const project=await mkdtemp(join(tmpdir(),"lb-verify-fin-author-"));let sourceTree;
	try
	{
		for(const name of ["LICENSE",lane.leanFile,"lakefile.toml","lean-toolchain","package.json"])
		{const p=lane.fixture+"/"+name,b=blob(corpusCandidate,p);source[p]=sha256(b);await writeFile(join(project,name),b,{flag: "wx"});}
		for(const [name,value] of [[configFile,config],...reviewed?[[reviewFile,review]]:[]])
		{const b=await readFile(join(root,name));assert.equal(b.toString(),canonicalJson(value));await writeFile(join(project,name),b,{flag: "wx"});}
		({sourceTreeSha256: sourceTree}=await inspectLeanProject(project));
	}
	finally
	{await rm(project,{recursive: true});}
	assert.equal(sourceTree,lane.trees[route]);
	for(const [h,{ext}] of profiles)
	{const p=lane.source(h,ext),q=lane.bounds(ext);source[p]=sha256(blob(optional?lane.verifier:corpusCandidate,p));source[q]=sha256(blob(lane.verifier,q));}
	assert.equal(sha256(canonicalJson(source)),sourceSet);assert.deepEqual(source,c.sources);
	const modelRaw=await readFile(join(root,"model.json")),m=JSON.parse(modelRaw),model=sha256(modelRaw),binding=hashBindingIr(m.bindingIr);
	const contract=lane.contract(m.bindingIr);assert.deepEqual(contract,lane.contract(review));assert.deepEqual(c.contract,contract);
	assert.deepEqual([m.bindingIrSha256,m.sourceIdentity.sourceTreeSha256],[binding,sourceTree]);
	const handoff=join(root,"handoff"),{receipt: r,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.archives,3);assert.deepEqual(r.packages.map(p=>p.target).sort(),Object.keys(targets).sort());
	assert.equal(r.source.treeSha256,sourceTree);const receipt=result.receiptSha256,runtime=r.packages[0].runtimeIdentity;
	assert.deepEqual(r.profiles,[{id: "native-library-v1",bindingIrSha256: binding,runtimeIdentity: runtime}]);
	const archives=r.packages.map(p=>p.artifacts[0]);assert.deepEqual(c.builds,[0,1].map(()=>({sourceTree,receipt,model,binding,archives})));
	for(const pass of ["first","second"]) once(events,route+" "+pass+" verified canonical Fin packages "+receipt);
	keys(c.runs,profiles.map(([h])=>h));keys(c.tools,["python","ruby","cargo","rustc"]);
	assert.deepEqual(c.tools.python,["Python 3.11.18","Python 3.12.16"]);assert.match(c.tools.ruby,/^ruby 3\.3\.12 /u);
	assert.match(c.tools.cargo,/^cargo 1\.90\.0 /u);assert.match(c.tools.rustc,/^rustc 1\.90\.0 /u);
	const packages={},runs=c.runs;let vendor;
	for(const [host,{ext,target}] of profiles)
	{
		const pkg=r.packages.find(p=>p.target===target),{facts,lock}=await inspectLanguageFinPackage(handoff,pkg,route,suite);
		packages[host]=facts;assert.deepEqual([facts.contract,facts.model,facts.binding,facts.sourceTree,facts.runtime],[contract,model,binding,sourceTree,runtime]);
		const expected={archive: facts.archive,source: source[lane.source(host,ext)],bounds: source[lane.bounds(ext)],inner: facts.inner};
		once(events,route+" "+host+" installed and relocated Fin callers "+sha256(canonicalJson(runs[host])));
		if(host==="python")
		{
			assert.equal(runs.python.length,2);
			for(const [i,v] of ["3.11.18","3.12.16"].entries()) checkLanguageFinTrace(host,runs.python[i],{...expected,version: v},suite);
			assert.notEqual(runs.python[0].interpreter,runs.python[1].interpreter);
		}
		else
		{
			if(host==="rust")
			{vendor=await checkFinVendor(join(root,"vendor"),lock);expected.registry=vendor.archive;}
			checkLanguageFinTrace(host,runs[host],expected,suite);
		}
	}
	return {route,comparison: sha256(raw),sourceSet,sourceTree,receipt,model,binding,runtime,contract,packages,vendor,runs,tools: c.tools};
}
