/** @file Compare four consumer link-metadata designs using unchanged native code from the two original hosted uploads. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {deploymentFileHash} from "./lib/candidate-systems-cmake-install.mjs";
import {layoutTrial} from "./lib/candidate-layout-trial.mjs";
import {installBaseline,layouts,summarizeLayouts} from "./lib/candidate-layout-verdict.mjs";

const [input,output,...extra]=process.argv.slice(2);assert.ok(input&&output&&!extra.length,"Expected original ZIP directory and unused output filename");
const bytes=await readFile(new URL("../docs/evidence/candidate-226b7fe8/systems-cmake-install.json",import.meta.url));
assert.equal(sha256(bytes),installBaseline);const baseline=JSON.parse(bytes),routes={};
for(const route of ["ordinary","reviewed"])
{
	const ref=baseline.routes[route],zip=resolve(input,route+".zip"),st=await lstat(zip);
	assert.ok(st.isFile());assert.equal(st.size,ref.upload.bytes);assert.equal("sha256:"+await deploymentFileHash(zip),ref.upload.digest);
	const parent=await mkdtemp(join(tmpdir(),"host-null-input-")),profiles={};
	try
	{
		for(const profile of ["c","cpp","wit-wasi"])
		{
			const row=ref.results[profile+"/pkg-config"],trials={};
			const member="first/handoff/archives/host-null-demo-1.0.0-"+profile+".tar.gz";
			execFileSync("/usr/bin/unzip",["-q",zip,member,"-d",parent]);
			const archive=join(parent,member);assert.equal(await deploymentFileHash(archive),row.archive);
			for(const layout of layouts)trials[layout]=await layoutTrial(archive,profile,layout,row);
			profiles[profile]=summarizeLayouts(profile,row,trials);assert.equal(await deploymentFileHash(archive),row.archive);
			console.log(route+" "+profile+": all four metadata controls checked");
		}
		routes[route]={upload: ref.upload,profiles};
	}
	finally
	{await rm(parent,{recursive: true,force: true});}
}
const tools={};
for(const [tool,flag] of [["cmake","--version"],["pkg-config","--version"],["cc","--version"],["c++","--version"],["ld","--version"]])
	tools[tool]=execFileSync("/usr/bin/"+tool,[flag],{encoding: "utf8",env: {PATH: "/usr/bin:/bin",LC_ALL: "C"}}).split("\n")[0];
const report={
	schemaVersion: 1
	, scope: "metadata-only-layout-experiment"
	, contributesInstalledRows: 0
	, candidate: baseline.candidate
	, originalInstallControl: installBaseline
	, layout: "prefix/bin/caller with prefix/lib, moved together"
	, tools,routes
};
await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});
