/** @file Reopen the original producer uploads, verify its raw traces, and install the same bytes without Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {perlPairReview,perlPairHistory,perlPairTrees,stagePerlPairProject} from "./lib/candidate-perl-pair-project.mjs";
import {inspectPerlPairHandoff} from "./lib/candidate-perl-pair-archives.mjs";
import {installPerlPairTrial} from "./lib/candidate-perl-worker-install.mjs";
import {checkPairControl,checkPairInstall,perlPairProducer as lane,pairRoutes} from "./lib/candidate-perl-pair-replay.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";

const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const sources={},get=p=>{const bytes=git("show",candidate+":"+p);if(!p.startsWith("docs/evidence/"))assert.deepEqual(bytes,readFileSync(join(cwd,p)));sources[p]=sha256(bytes);return bytes;};
const hash=v=>sha256(canonicalJson(v)),fixture=f=>readFileSync(new URL("../tests/fixtures/candidate-perl-pair/"+f,import.meta.url));
const review=perlPairReview(fixture("Gauge.binding-ir.json")),clients={"installed-origin.pl": fixture("installed-origin.pl")};
const history=perlPairHistory(get);for(const c of ["installed.pl","failures.pl"])clients[c]=get("tests/fixtures/perl-host-record/"+c);
sources["verifier:Gauge.binding-ir.json"]=hash(review);sources["verifier:installed-origin.pl"]=sha256(clients["installed-origin.pl"]);
assert.equal(sources["verifier:installed-origin.pl"],"ce0b50b9e2fa2fd7cf038175427d8497d06cff01d5cbab83de442331bb1779bd");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),author=await mkdtemp(join(tmpdir(),"lb-verify-perl-pair-inputs-"));
try
{
	for(const route of pairRoutes)
	{
		const p=await stagePerlPairProject(join(author,route),route,get,route==="reviewed-ir"?review:undefined);
		assert.equal((await inspectLeanProject(p)).sourceTreeSha256,perlPairTrees[route]);
	}
}finally
{await rm(author,{recursive: true});}
assert.equal(hash(sources),"49ac1d9930ea087086774b77c3a8281f971cecaa75a2f5f61bc91a1c5d399694");
get("src/backends/perl/Build.pm");
if(out==="--preflight")
{console.log("Authenticated original Gauge and Inspector applications and three author trees for independent replay");process.exit(0);}
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.LEAN_BRIDGE_LEAN_PREFIX,"/unavailable/candidate-lean");
await assert.rejects(lstat(process.env.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const commands={},tools={};for(const cfg of perlProofConfigs)
{
	commands[cfg]=join(process.env.GITHUB_WORKSPACE,".toolchains/perl",cfg,"bin/perl");tools[cfg]=sha256(await readFile(commands[cfg]));
}
const {uploads,pins,events,log}=namedCandidateUploads(lane,["control","first","second"],k=>k==="control"?"Retain authenticated install traces and comparison":"Retain "+k+" clean set of three CPAN handoffs");
const {c,rows}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const c=await readTrialJson(join(root,"comparison.json")),locations=checkPairControl(c,sources,history,events),wanted=["comparison.json"],rows=[];
	for(const l of locations)
{
		const data=async f=>{const path=l.loc+"/"+f+".json";wanted.push(path);return readTrialJson(join(root,path));};
		assert.deepEqual(await data("installed"),l.row);rows.push({...l,traces: await data("traces"),files: await data("files")});
}
	assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());return {c,rows};
});
const installs=[],facts=c.trials[0].facts;let behavior;
for(const {pass} of c.trials)await withBoundedCandidateArchive(uploads[pass],null,220,async root=>{
	const wanted=[],opened={};
	for(const route of pairRoutes)
{
		const dir=join(root,route),pack=await inspectPerlPairHandoff(dir,route,load,get);
		assert.deepEqual(pack.fact,facts[route]);opened[route]=pack;
		wanted.push(...["package-set-receipt.json"
			, "package-set-receipt.json.sha256"
			, "host-export-evidence.json"
			, "binding-ir.json"
			, ...Object.values(pack.fact.packs).map(p=>p.artifact.path)].map(file=>route+"/"+file));
}
	assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());
	for(const {loc,route,row,traces,files} of rows.filter(r=>r.pass===pass))
{
		const components={},packages={};
		for(const [role,r,k] of [["Runtime",route,"runtime"],["Gauge",route,"component"],["Inspector","peer","component"]])
{
			const obj=opened[r],pack=obj.fact.packs[k],manifest=obj.manifests[k],loader=k==="component"?obj.loader:undefined;
			packages[role]={archive: pack.archive,manifest,loader};components[role]={archive: join(root,r,pack.artifact.path),sha: pack.archive,manifest,loader};
}
		const {configuration,mode}=row,inputs={configuration,mode,packages,clients};
		const original=checkPairInstall(row,traces,files,{...inputs,executable: c.tools[configuration]});
		if(behavior)assert.deepEqual(original,behavior);else behavior=original;
		const report=await mkdtemp(join(tmpdir(),"lb-perl-pair-fresh-"));
		try
{
			const fresh=await installPerlPairTrial({load,configuration,mode,command: commands[configuration],components,clients,report});
			const json=f=>readTrialJson(join(report,f+".json"));assert.deepEqual(await json("installed"),fresh);
			const ft=await json("traces"),ff=await json("files");
			assert.deepEqual(checkPairInstall(fresh,ft,ff,{...inputs,executable: tools[configuration]}),original);
			assert.deepEqual(fresh.interpreter.identity,row.interpreter.identity);
			installs.push({loc
				, original: hash(row)
				, fresh: hash(fresh)
				, behavior: hash(original)
				, traces: [hash(traces),hash(ft)]
				, files: [row.files,fresh.files]
				, roles: [row.evidence,fresh.evidence]
				, loaded: [hash(row.cold),hash(fresh.cold)]});
			console.log(loc+" independently reinstalled and verified "+hash(installs.at(-1)));
}finally
{await rm(report,{recursive: true});}
}
});
guard();assert.equal(installs.length,32);
const receipt={schemaVersion: 1
	, scope: "installed-cpan-pair-host-fields"
	, candidate
	, producer: lane.verifier
	, run: lane.run
	, job: lane.job
	, uploads: pins
	, sourceFiles: sources
	, history
	, log: sha256(log)
	, comparison: hash(c)
	, tools: {producer: c.tools,replay: tools}
	, facts
	, behavior
	, installs};
await writeFile(out,canonicalJson(receipt),{flag: "wx"});console.log("Verified independent CPAN Gauge field receipt "+hash(receipt));
