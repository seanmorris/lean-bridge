/** @file Bind both clean NuGet package uploads, raw SDK-free executions and the donor-free candidate callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkNugetBuild} from "./candidate-nuget-corpus.mjs";
import {nugetPacketPins,clrPacketLaunches} from "./candidate-nuget-packet-fields.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";

import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const clrPacketVerifier="8b457cc26feeeb71c3de14138fb956360abbf3c2",clrPacketIds={run: 48295316004,job: 148273055951};
export const suites=["aliases","variants"],passes=["first","second"],routes=["ordinary-source","reviewed-ir"];
export const clrPacketOrigin={
	verifier: clrPacketVerifier
	, workflow: "candidate-clr-packets.yml"
	, tag: "ci/vo1224-clr-packets/"
	, title: "Installed CLR alias, list and variant packet fields"
	, groups: ["packet"]
	, steps: ["Check out the verifier","Check out the immutable candidate","Verify the isolated SDK before building either package","Install the pinned Lean and .NET toolchains",...suites.flatMap(s=>["Execute both clean "+s+" builds",...passes.map(p=>"Retain "+s+" "+p+" original handoffs"),"Retain "+s+" comparison and diagnostics"])]
	, batches: Object.fromEntries(suites.map(s=>[s,{start: "installed "+s+" callers",finish: "clr-packet-"+s+" checked: "}]))
	, uploads: Object.fromEntries(suites.flatMap(s=>[...passes,"control"].map(p=>[s+"-"+p,["candidate-clr-packet-"+s+"-"+p+"-",p==="control"?8:180]])))};
const hash=v=>sha256(canonicalJson(v));
/**
 * Load the original Packet callers from a clean NuGet producer checkout.
 *
 * @param cwd - Producer working directory.
 * @param s - Alias or variant suite.
 * @param product - Required Git revision.
 */
export async function clrPacketOriginals(cwd,s,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	assert.ok(suites.includes(s));const git=(...args)=>execFileSync("git",args,{cwd}),prefix=s==="aliases"?"alias":"variant";
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const files=["tests/dotnet-"+s+".test.mjs",...["dotnet.cs","dotnet-invalid.json"].map(n=>"tests/fixtures/"+prefix+"-consumers/"+n)];
	const sources={};for(const path of [...files,"tests/helpers/dotnet-copied-install.mjs","tests/helpers/copied-fixture-install.mjs",...(s==="aliases"?["tests/helpers/dotnet-alias-install.mjs"]:[])])
	{
		const b=git("show",product+":"+path);assert.deepEqual(await readFile(join(cwd,path)),b);sources[path]=sha256(b);
	}
	assert.deepEqual(files.map(p=>sources[p]),nugetPacketPins[s]);return sources;
}

/**
 * Replay both NuGet author routes and check their recorded launches.
 *
 * @param root - Extracted build upload.
 * @param s - Alias or variant suite.
 * @param options - Required build evidence.
 * @param options.cold - Require separate compiler captures for both author routes.
 */
export async function replayClrPacketBuild(root,s,{cold=false}={})
{
	await assertTrialNames(root,[...routes,"test.sha256","run.tap","report.json",...cold?routes.map(r=>r+"-build.json"):[]]);
	const rows=await checkNugetBuild(root,s),report=await readTrialJson(join(root,"report.json")),launches={};
	assert.deepEqual(rows.map(r=>r.path),routes);
	for(const row of rows)
	{
		const path=row.path,dir=join(root,path);
		await assertTrialNames(dir,["model.json","lean-bridge.exports.json","handoff","runtime-launches.json",...path==="reviewed-ir"?["reviewed.binding-ir.json"]:[]]);
		const handoff=join(dir,"handoff");await assertTrialNames(handoff,["package-set-receipt.json","package-set-receipt.json.sha256","archives"]);
		await assertTrialNames(join(handoff,"archives"),[row.archive.path.slice("archives/".length)]);
		const trace=await readTrialJson(join(dir,"runtime-launches.json"));
		const original=report.reports.filter(x=>x.path===path);assert.equal(original.length,1);clrPacketLaunches(s,original[0],trace);
		launches[path]=trace;
	}
	for(const k of ["receipt","model","sourceTree"])assert.notEqual(rows[0][k],rows[1][k],k);
	assert.notEqual(rows[0].archive.sha256,rows[1].archive.sha256);
	return {rows,original: {tap: sha256(await readFile(join(root,"run.tap"))),report: hash(report),launches}};
}

/**
 * Compare the NuGet controls with the original applications and build records.
 *
 * @param root - Extracted control upload.
 * @param s - Alias or variant suite.
 * @param rows - Verified builds by author route.
 * @param originals - Pinned producer inputs.
 */
export async function replayClrPacketControls(root,s,rows,originals)
{
	await assertTrialNames(root,["comparison.json",s]);await assertTrialNames(join(root,s),passes);
	const c=await readTrialJson(join(root,"comparison.json"));
	assert.deepEqual(c,{candidate: corpusCandidate,verifier: clrPacketVerifier,results: {[s]: rows},failures: []});
	for(const pass of passes)
	{
		const d=join(root,s,pass);await assertTrialNames(d,["run.tap","test.sha256"]);
		assert.equal(await readFile(join(d,"test.sha256"),"utf8"),nugetPacketPins[s][0]+"\n");
		assert.equal(sha256(await readFile(join(d,"run.tap"))),originals[pass].tap);
	}
	return hash(c);
}
