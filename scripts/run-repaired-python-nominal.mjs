/** @file Compile both full Python nominal APIs twice, preserving actual lock-absent calls and complete wheel bytes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {retainPackageSetEvidence} from "../tests/helpers/package-set.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonNominalRoutes} from "./lib/python-nominal-original.mjs";
import {pythonNominalPins} from "./lib/python-nominal-contract.mjs";
import {repairedPythonNominalInputs,capturePythonNominalBuild} from "./lib/repaired-python-nominal.mjs";
import {openStockPythonNominal} from "./lib/stock-python-nominal.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedPythonNominalInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});for(const route of pythonNominalRoutes)
{const p=await inputs.prepare(route);await p.cleanup();}if(destination==="--preflight")
{console.log(canonicalJson(inputs.sources));process.exit(0);}assert.equal(process.env.GITHUB_ACTIONS,"true","Lean/native compilation runs only in the fresh hosted checkout");assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));const out=resolve(destination);assert.equal(out,join(process.env.GITHUB_WORKSPACE,"python-nominal-builds"));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),roots=new Set(),groups={};await mkdir(out);
for(const route of pythonNominalRoutes)
{
	const folder=join(out,route);await mkdir(folder);const trials=[];let first;for(const pass of ["first","second"])
	{
		const p=await inputs.prepare(route);try
		{
			console.log(route+"/"+pass+": clean native Python nominal compiler build");const options={projectRoot: p.projectRoot,outputRoot: join(p.temporary,"release"),targets: ["pypi"],cache: {policy: "off",directory: null},environment: {...process.env,LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR: "2.38"}},built=await buildCanonicalProject(options),read=async name=>{const raw=await readFile(join(options.outputRoot,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},data={configuration: p.configuration,manifest: await read("native-release.json"),model: await read("native/component/model.json"),component: await read("native/component/native-component.json"),receipt: await read("package-set-receipt.json")},capture=await capturePythonNominalBuild(options,built,data,route,pass,roots);assert.equal((await inspectLeanProject(p.projectRoot)).sourceTreeSha256,pythonNominalPins[route].tree);await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"package-set-receipt.json")});const opened=await openStockPythonNominal(options.outputRoot,data,route);assert.equal(hash(opened),route==="ordinary"?"8d3685e456d9bc0c4753e7ac556308b8a9ab4d40d158084a9ec3e99fafa90792":"381d587a591ef02d300bb744f1dcdd9e7f736b6918b80c5bafaa845e03b9de7d");if(first)assert.deepEqual({data,opened},first);else
			{first={data,opened};await retainPackageSetEvidence(options.outputRoot,join(folder,"handoff"));}const dir=join(folder,pass);await mkdir(dir);await save(join(dir,"data.json"),data);await save(join(dir,"capture.json"),capture);trials.push({capture: hash(capture),semantic: hash(data),opened: hash(opened)});console.log(route+"/"+pass+" verified "+hash(data));
		}finally
		{await p.cleanup();}
	}const group={product,verifier,route,sources: inputs.sources,trials};await save(join(folder,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,8);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);console.log("Verified four full Python nominal cold builds: "+hash(groups));
