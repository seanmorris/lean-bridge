/** @file Authenticate the producer job, reopen both uploads and reinstall all callers without building Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {adaptSubtypeCaller,checkSubtypePair,configureSubtype,directOutput,parseSubtypeResult,subtypeHosts,subtypeInputs,subtypeObserved,subtypePins,subtypeTargets} from "./lib/candidate-direct-subtype.mjs";
import {checkDirectTrial,openDirectPackages} from "./lib/candidate-direct-subtype-replay.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {composerTools,runComposerPair} from "./lib/candidate-composer-install.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";

const [checkout,out,...rest]=process.argv.slice(2);assert.ok(checkout&&out&&!rest.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=await subtypeInputs(cwd),hash=v=>sha256(canonicalJson(v));
assert.equal(hash(inputs.sources),subtypePins.sources);assert.equal(hash(inputs.review),subtypePins.review);
const verifier="420b8e8df8f6afab48e2d05f979070f830cc4787",ids={run: 48383912466,job: 148589052425};
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],name="package-set-receipt.json";
const uploadStep=r=>"Retain "+(r==="reviewed-ir"?"reviewed-IR":r)+" packages and observations";
const spec={
	verifier
	, workflow: "candidate-direct-subtype.yml"
	, tag: "ci/vo1224-direct-subtype/"
	, groups: routes
	, title: "Install and relocate direct Subtype NuGet, RubyGems, Cargo and Composer packages"
	, start: "clean four native package APIs build and installed direct Subtype callers"
	, finish: "Verified four native package APIs direct Subtype routes: "
	, steps: ["Check out verifier and independent callers","Check out the immutable producer without historical evidence","Verify inputs before installing downstream tools","Install isolated SDK and record tool paths","Run both clean producers and their source-free consumers",...routes.map(uploadStep)]
	, uploads: Object.fromEntries(routes.map(r=>[r,["direct-subtype-"+r+"-"+candidate+"-",320]]))};
const origin=fetchCandidateTrialOrigin(spec,ids),groupDigests={},records={};
const {nativeFixtureEnvironment}=await inputs.load("tests/helpers/copied-fixture-install.mjs"),environment=nativeFixtureEnvironment(Object.keys(subtypeHosts));
assert.equal(process.env.GITHUB_ACTIONS,"true");
await assert.rejects(lstat(environment.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const version=key=>execFileSync(environment[key],["--version"],{encoding: "utf8"}).trim();
const freshTools={dotnet: version("LEAN_BRIDGE_DOTNET"),ruby: version("LEAN_BRIDGE_RUBY"),cargo: version("LEAN_BRIDGE_CARGO"),rustc: version("LEAN_BRIDGE_RUSTC"),php: await composerTools(environment)};
for(const route of routes)
{
	const reviewed=route==="reviewed-ir",scratch=await mkdtemp(join(tmpdir(),"lb-subtype-review-"));let config;
	try
	{
		const p=join(scratch,"author");config=await configureSubtype(cwd,p,route,inputs.review,subtypeTargets);
		const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");assert.equal((await inspectLeanProject(p)).sourceTreeSha256,subtypePins.trees[route]);
	}finally
	{await rm(scratch,{recursive: true});}
	const artifact=origin.uploads[route];records[route]=await withBoundedCandidateArchive(artifact,null,320,async root=>{
		await assertTrialNames(root,["handoff","vendor","group.json",...passes]);await assertTrialNames(join(root,"vendor"),["dependencies.json","rust-dependencies.tar.gz"]);
		const group=await readTrialJson(join(root,"group.json")),bounds=Object.fromEntries(Object.entries(inputs.bounds).map(([k,b])=>[k,sha256(b)]));
		assert.deepEqual(group,{candidate,verifier,route,sources: inputs.sources,bounds,tools: group.tools,trials: group.trials});
		for(const k of ["ruby","dotnet","cargo","rustc"])assert.equal(group.tools[k],freshTools[k]);
		assert.equal(group.trials.length,2);
		const modelBytes=await readFile(join(root,"first","model.json")),handoff=join(root,"handoff"),{receipt,packages,release}=await openDirectPackages(root,modelBytes,inputs);
		const originals={};for(const [i,pass] of passes.entries())
{
			const d=join(root,pass);await assertTrialNames(d,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json",...reviewed?["api.binding-ir.json"]:[]]);
			for(const f of [name,name+".sha256"])assert.deepEqual(await readFile(join(d,f)),await readFile(join(handoff,f)));
			assert.deepEqual(await readFile(join(d,"model.json")),modelBytes);assert.deepEqual(await readTrialJson(join(d,"lean-bridge.exports.json")),config);
			if(reviewed)assert.deepEqual(await readTrialJson(join(d,"api.binding-ir.json")),inputs.review);
			const trial=await readTrialJson(join(d,"trial.json"));assert.deepEqual(trial.release,release);
			const actual=checkDirectTrial({route,pass,trial,receipt,modelBytes,inputs,callerTools: group.tools,packages});
			assert.deepEqual(actual,group.trials[i]);assert.equal(actual.semantic,origin.builds[route][i]);originals[pass]=trial.clients;
}
		assert.notEqual(group.trials[0].original,group.trials[1].original);assert.equal(group.trials[0].semantic,group.trials[1].semantic);
		const fresh={};for(const [profile,{target}] of Object.entries(subtypeHosts))
{
			const source=adaptSubtypeCaller(inputs.client[profile],route),bounds=adaptSubtypeCaller(inputs.bounds[profile],route),pkg=receipt.packages.find(p=>p.target===target);
			const opts={profile,source,bounds,pkg,handoff,load: inputs.load,environment};
			if(profile==="dotnet")fresh[profile]=await runManagedSignatureClient({...opts,checkResults: (_,outputs)=>checkSubtypePair(outputs)});
			else if(profile==="php-native")fresh[profile]=await runComposerPair(opts);
			else fresh[profile]=await runLanguageFinClient({...opts
				, env: environment
				, deps: {record: release.contract.vendor,path: join(root,"vendor",release.contract.vendor.archive)}
				, policy: {checks: 4119,parseResult: parseSubtypeResult,installParseResult: parseSubtypeResult,boundary: directOutput}});
			for(const pass of passes)assert.deepEqual(subtypeObserved(profile,fresh[profile]),subtypeObserved(profile,originals[pass][profile]));
}
		checkDirectTrial({route,pass: "fresh",trial: {route,pass: "fresh",release,clients: fresh},receipt,modelBytes,inputs,callerTools: freshTools,packages});
		groupDigests[route]=hash(group);
		return {upload: {id: artifact.id,bytes: artifact.size_in_bytes,digest: artifact.digest},group,release,packages,originals,fresh};
	});
	console.log(route+": independently authenticated four original packages and reran all four public consumers");
}
assert.equal(hash(groupDigests),origin.comparison);
const raw=canonicalJson({schemaVersion: 1,scope: "installed-direct-subtype-inputs",candidate,producer: verifier,hosted: origin.hosted,comparison: origin.comparison,log: origin.log,records,freshTools});
await writeFile(out,raw,{flag: "wx"});console.log("Verified direct Subtype receipt "+sha256(raw));
