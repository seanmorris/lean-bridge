/** @file Reinstall both uploaded CPAN cursor builds independently without rebuilding Lean. */
import assert from "node:assert/strict";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {inspectPerlCursorHandoff} from "./lib/candidate-perl-cursor-archives.mjs";
import {checkCursorControl,checkCursorInstall} from "./lib/candidate-perl-cursor-replay.mjs";
import {perlCursorInputs} from "./lib/candidate-perl-immediate.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {installPerlCursorTrial} from "./lib/candidate-perl-worker-install.mjs";
import {readTrialJson} from "./lib/candidate-trial-handoff.mjs";

const lane={tag: "perl-immediate"
	, workflow: "candidate-perl-immediate.yml"
	, verifier: "86823e1173bfff7eba13e03d669c57101abaa6e8"
	, run: 48444268342,job: 148803659754
	, title: "Install Dials cursor callers on four Perl ABIs"
	, execution: "Build both author routes twice and run relocated CPAN cursor callers"
	, setup: ["Check out the verifier"
		, "Check out the immutable candidate"
		, "Check immutable inputs and install pinned Lean"
		, "Restore the four CPAN interpreters at their original absolute prefix"
		, "Verify or build four version and threading combinations"]};
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout);process.chdir(cwd);
const inputs=await perlCursorInputs(cwd),{sources,load}=inputs,hash=v=>sha256(canonicalJson(v));
const templates={build: await readFile("src/backends/perl/Build.pm"),header: await readFile("src/backends/perl/sync-wire.h")};
const clients={"consumer.pl": inputs.client,"observations.pl": inputs.boundary};
if(out==="--preflight")
{console.log("Restaged frozen CPAN Dials authors and independently identified their public callers "+hash(sources));process.exit(0);}
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.LEAN_BRIDGE_LEAN_PREFIX,"/unavailable/candidate-lean");
await assert.rejects(lstat(process.env.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const commands={},tools={};for(const cfg of perlProofConfigs)
{
	commands[cfg]=join(process.env.GITHUB_WORKSPACE,".toolchains/perl",cfg,"bin/perl");tools[cfg]=sha256(await readFile(commands[cfg]));
}
const {uploads,pins,events,log}=namedCandidateUploads(lane,["control","first","second"],k=>k==="control"?"Retain authenticated install traces and comparison":"Retain "+k+" clean set of two CPAN handoffs");
const {c,rows}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const c=await readTrialJson(join(root,"comparison.json")),locations=checkCursorControl(c,lane.verifier,sources,events);
	const wanted=["comparison.json"],rows=[];
	for(const l of locations)
{
		const data=async f=>{const path=l.loc+"/"+f+".json";wanted.push(path);return readTrialJson(join(root,path));};
		assert.deepEqual(await data("installed"),l.row);rows.push({...l,traces: await data("traces"),files: await data("files")});
}
	assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());return {c,rows};
});
const installs=[],facts=c.trials[0].facts;let behavior;
for(const {pass} of c.trials)await withBoundedCandidateArchive(uploads[pass],null,220,async root=>{
	const openings={},wanted=[];
	for(const route of dialsRoutes)
{
		const dir=join(root,route),opened=await inspectPerlCursorHandoff(dir,route,inputs,templates);openings[route]=opened;
		assert.deepEqual(opened.fact,facts[route]);
		const names=["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json","lean-bridge.exports.json"];
		if(route==="reviewed-ir")names.push("dials.binding-ir.json");
		names.push(...Object.values(opened.fact.packs).map(p=>p.artifact.path));wanted.push(...names.map(f=>route+"/"+f));
}
	assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());
	for(const {loc,route,row,traces,files} of rows.filter(r=>r.pass===pass))
{
		const {components}=openings[route],{configuration,mode}=row,expected={components,configuration,mode};
		const original=checkCursorInstall(row,traces,files,{...expected,executable: c.tools[configuration]});
		if(behavior)assert.deepEqual(original,behavior);else behavior=original;
		const report=await mkdtemp(join(tmpdir(),"lb-reinstall-dials-"));
		try
{
			const fresh=await installPerlCursorTrial({load,command: commands[configuration],components,configuration,mode,clients,report});
			const json=f=>readTrialJson(join(report,f+".json"));assert.deepEqual(await json("installed"),fresh);
			const ft=await json("traces"),ff=await json("files");
			assert.deepEqual(checkCursorInstall(fresh,ft,ff,{...expected,executable: tools[configuration]}),original);
			assert.deepEqual(fresh.interpreter.identity,row.interpreter.identity);
			installs.push({loc
				, original: hash(row)
				, fresh: hash(fresh)
				, behavior: hash(original)
				, traces: [hash(traces),hash(ft)],files: [row.files,fresh.files]
				, roles: [row.evidence,fresh.evidence]
				, loaded: [hash(row.cold),hash(fresh.cold)]});
			console.log(loc+" independently reinstalled CPAN cursors "+hash(installs.at(-1)));
}finally
{await rm(report,{recursive: true});}
}
});
assert.equal(installs.length,32);
const receipt={schemaVersion: 1
	, scope: "installed-cpan-synchronous-cursors"
	, candidate: corpusCandidate
	, producer: lane.verifier,run: lane.run,job: lane.job,uploads: pins
	, sourceFiles: sources
	, log: sha256(log)
	, comparison: hash(c)
	, tools: {producer: c.tools,replay: tools}
	, facts,behavior,installs};
await writeFile(out,canonicalJson(receipt),{flag: "wx"});console.log("Verified independent CPAN cursor receipt "+hash(receipt));
