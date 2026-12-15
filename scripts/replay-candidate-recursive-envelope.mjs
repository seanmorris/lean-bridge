/** @file Check the ordered hosted build log, reopen both original handoffs, and rerun the public calls with no Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {configureEnvelope,envelopeCaller,envelopeHosts,envelopeInputs,envelopePair,envelopePins,envelopeTargets} from "./lib/candidate-recursive-envelope.mjs";
import {checkEnvelopeClients,compareEnvelopePasses,openEnvelopeHandoff} from "./lib/candidate-envelope-replay.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {composerDependency} from "./lib/candidate-composer-package-replay.mjs";
import {composerTools,runComposerPair} from "./lib/candidate-composer-install.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";

const [checkout,out,...rest]=process.argv.slice(2);assert.ok(checkout&&out&&!rest.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=await envelopeInputs(cwd),hash=v=>sha256(canonicalJson(v));
assert.equal(hash(inputs.sources),envelopePins.sources);assert.equal(hash(inputs.review),envelopePins.review);
const verifier="a2a4ff68a17610eaf4191b85b39765b8d8ea5f80",ids={run: 48395529271,job: 148630762218};
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],name="package-set-receipt.json",maxMiB=300;
const steps=[
	"Check out verifier and independent callers"
	, "Check out the immutable producer without historical evidence"
	, "Verify inputs before installing downstream tools"

	, "Install isolated SDK and record tool paths"
	, "Run both clean producers and their source-free consumers"
	, "Retain ordinary-source packages and observations"
	, "Retain reviewed-IR packages and observations"];
const spec={
	verifier
	, workflow: "candidate-recursive-envelope.yml"
	, tag: "ci/vo1224-recursive-envelope/"
	, groups: routes
	, title: "Install and relocate recursive Envelope.tree NuGet and Composer packages"
	, start: "clean NuGet and Composer build and installed recursive Envelope.tree callers"
	, finish: "Verified NuGet and Composer recursive Envelope.tree routes: "
	, steps
	, uploads: Object.fromEntries(routes.map(r=>[r,["recursive-envelope-"+r+"-"+candidate+"-",maxMiB]]))};
assert.equal(process.env.GITHUB_ACTIONS,"true");
const origin=fetchCandidateTrialOrigin(spec,ids),records={},groupDigests={};
const {nativeFixtureEnvironment}=await inputs.load("tests/helpers/copied-fixture-install.mjs"),environment=nativeFixtureEnvironment(Object.keys(envelopeHosts));
await assert.rejects(lstat(environment.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const dotnet=await realpath(environment.LEAN_BRIDGE_DOTNET),freshTools={dotnet: sha256(await readFile(dotnet)),sdk: execFileSync(dotnet,["--version"],{encoding: "utf8",timeout: 30000}).trim(),php: await composerTools(environment)};
const dependency=await composerDependency(inputs.load);
for(const route of routes)
{
	const reviewed=route==="reviewed-ir",tmp=await mkdtemp(join(tmpdir(),"lb-envelope-author-"));let config;
	try
	{
		const p=join(tmp,"author");config=await configureEnvelope(cwd,p,route,inputs.review,envelopeTargets);
		const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");assert.equal((await inspectLeanProject(p)).sourceTreeSha256,envelopePins.trees[route]);
	}finally
	{await rm(tmp,{recursive: true});}
	const artifact=origin.uploads[route];
	records[route]=await withBoundedCandidateArchive(artifact,null,maxMiB,async root=>{
		await assertTrialNames(root,["handoff","second-handoff","group.json",...passes]);
		const group=await readTrialJson(join(root,"group.json")),bounds=Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)]));
		assert.deepEqual(group,{candidate,verifier,route,sources: inputs.sources,bounds,tools: group.tools,trials: group.trials});
		assert.deepEqual(group.tools,freshTools);
		const prior={},verified=[],opened=[];
		for(const [i,pass] of passes.entries())
{
			const d=join(root,pass),handoff=join(root,i===0?"handoff":"second-handoff");
			await assertTrialNames(d,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json",...reviewed?["api.binding-ir.json"]:[]]);
			const mb=await readFile(join(d,"model.json")),pack=await openEnvelopeHandoff(handoff,mb,route,inputs,dependency);
			for(const f of [name,name+".sha256"])assert.deepEqual(await readFile(join(d,f)),await readFile(join(handoff,f)));
			assert.deepEqual(await readTrialJson(join(d,"lean-bridge.exports.json")),config);
			if(reviewed)assert.deepEqual(await readTrialJson(join(d,"api.binding-ir.json")),inputs.review);
			const trial=await readTrialJson(join(d,"trial.json"));assert.deepEqual(trial.release,pack.release);prior[pass]=trial.clients;
			const observations=checkEnvelopeClients(route,trial.clients,inputs,group.tools,pack.packages);verified.push({trial,observations});opened.push(pack);
}
		assert.equal(opened.length,2);assert.deepEqual(opened[1],opened[0]);compareEnvelopePasses(group,origin.builds[route],verified);
		const {receipt,packages,release}=opened[1],handoff=join(root,"second-handoff"),fresh={};
		for(const [profile,{target}] of Object.entries(envelopeHosts))
{
			const opts={profile,pkg: receipt.packages.find(p=>p.target===target),handoff,environment,load: inputs.load,source: envelopeCaller(profile,inputs.client[profile],route),bounds: inputs.bounds[profile]};
			fresh[profile]=profile==="dotnet"?await runManagedSignatureClient({...opts,checkResults: envelopePair}):await runComposerPair(opts);
}
		assert.deepEqual(checkEnvelopeClients(route,fresh,inputs,freshTools,packages),verified[0].observations);
		groupDigests[route]=hash(group);return {upload: {id: artifact.id,bytes: artifact.size_in_bytes,digest: artifact.digest},group,release,packages,originals: prior,fresh};
	});
	console.log(route+": authenticated both original NuGet/Composer handoffs and repeated the recursive field checks");
}
assert.equal(hash(groupDigests),origin.comparison);
const raw=canonicalJson({schemaVersion: 1,scope: "installed-recursive-envelope-field",candidate,producer: verifier,hosted: origin.hosted,log: origin.log,comparison: origin.comparison,records,freshTools});
await writeFile(out,raw,{flag: "wx"});console.log("Verified recursive Envelope.tree receipt "+sha256(raw));
