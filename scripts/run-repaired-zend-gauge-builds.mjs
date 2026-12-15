/** @file Compile the full standalone Workshop/Gauge and independent Sidekick authors twice on hosted CPUs; installed acceptance remains separate. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {retainPackageSetEvidence} from "../tests/helpers/package-set.mjs";
import {zendGaugeAuthors} from "./lib/candidate-zend-gauge-inputs.mjs";
import {repairedZendGaugeInputs,readZendGaugeArchives,captureZendGaugeBuild} from "./lib/repaired-zend-gauge-build.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedZendGaugeInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(path,v)=>writeFile(path,canonicalJson(v),{flag: "wx"});for(const route of zendGaugeAuthors)
{const p=await inputs.prepare(route);await p.cleanup();}if(destination==="--preflight")
{console.log("Verified all full standalone PHP Gauge and peer authors with real Lake captures "+hash({product,codeTree: inputs.codeTree,files: inputs.sources}));process.exit(0);}assert.equal(process.env.GITHUB_ACTIONS,"true","Lean/Emscripten compilation runs only on a fresh hosted checkout");assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));const out=resolve(destination);assert.equal(out,join(process.env.GITHUB_WORKSPACE,"zend-gauge-builds"));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{validateJavaScriptHostModules}=await inputs.load("src/abi/component-host-io.mjs"),{assertOwnedJavaScriptRuntime}=await inputs.load("src/release/owned-javascript-npm-package.mjs"),groups={},roots=new Set();await mkdir(out);for(const route of zendGaugeAuthors)
{
	const folder=join(out,route),trials=[];await mkdir(folder);let first;for(const pass of ["first","second"])
	{
		const p=await inputs.prepare(route),dir=join(folder,pass);await mkdir(dir);const options={projectRoot: p.projectRoot,outputRoot: join(p.temporary,"release"),targets: ["php-wasm"],lakeSnapshot: p.lakeSnapshot,environment: process.env,cache: {policy: "off",directory: null}};try
		{
			console.log(route+"/"+pass+": clean standalone PHP-Wasm Gauge compiler build");const built=await buildCanonicalProject(options);await save(join(dir,"returned.json"),built);await retainPackageSetEvidence(options.outputRoot,join(dir,"handoff"));const read=async name=>{const raw=await readFile(join(options.outputRoot,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"package-set-receipt.json")}),{receipt: packageReceipt}=await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"packages/php-wasm/package-set-receipt.json")}),opened=await readZendGaugeArchives(options.outputRoot,receipt),data={configuration: p.configuration,manifest: await read("php-wasm-host-release.json"),receipt,packageReceipt,documents: opened.documents,inventory: opened.inventory,packages: opened.packages};await save(join(dir,"data.json"),data);const capture=await captureZendGaugeBuild(options,built,data,inputs,route,pass,roots);await save(join(dir,"capture.json"),capture);const component=opened.members.component,runtime=opened.members.runtime,binary=component.get("internal/component.wasm"),broker=component.get("internal/host-domain.wasm"),{javaScriptHostIOAbi}=await inputs.load("src/abi/component-host-io.mjs"),abi=javaScriptHostIOAbi(data.documents.api,data.documents.hostImports,capture.component,true);await validateJavaScriptHostModules(binary,broker,abi);assertOwnedJavaScriptRuntime({mainModule: runtime.get("internal/main.mjs"),mainWasm: runtime.get("internal/main.wasm"),sideWasm: binary,privateAbi: abi,hostBroker: broker});if(first)assert.deepEqual(data,first);else first=data;trials.push({data: hash(data),capture: hash(capture)});console.log(route+"/"+pass+" verified "+hash(data));
		}catch(error)
		{
			await save(join(dir,"failure.json"),{name: error.name,code: error.code??null,message: error.message,stack: String(error.stack).slice(0,12000),stdout: String(error.details?.stdout??"").slice(-12000),stderr: String(error.details?.stderr??"").slice(-12000)});try
			{
				await lstat(options.outputRoot);await retainPackageSetEvidence(options.outputRoot,join(dir,"diagnostic-handoff"));await copyFile(join(options.outputRoot,"php-wasm-host-release.json"),join(dir,"diagnostic-manifest.json"));
			}catch(retentionError)
			{await save(join(dir,"retention-error.json"),{name: retentionError.name,code: retentionError.code??null,message: retentionError.message});}throw error;
		}finally
		{await p.cleanup();}
	}const group={product,verifier,suite: "gauge",route,sources: {files: inputs.sources,codeTree: inputs.codeTree},trials};await save(join(folder,"group.json"),group);groups[route]=hash(group);
}assert.equal(roots.size,12);assert.equal(new Set(Object.values(groups)).size,3);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);console.log("Verified six standalone PHP-Wasm Gauge cold builds: "+hash(groups));
