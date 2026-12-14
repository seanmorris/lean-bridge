/** @file Capture eight genuine full wasm32 callback builds on hosted CPUs only; independent stock installs are a separate acceptance step. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {retainPackageSetEvidence} from "../tests/helpers/package-set.mjs";
import {repairedZendCallbackInputs,captureZendCallbackBuild,zendCallbackRuntime} from "./lib/repaired-zend-callback-build.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const hash=v=>sha256(canonicalJson(v)),save=(path,v)=>writeFile(path,canonicalJson(v),{flag: "wx"}),suites={};for(const suite of ["fin","subtype"])
{
	const inputs=await repairedZendCallbackInputs(cwd,suite);for(const route of ["ordinary-source","reviewed-ir"])
	{const p=await inputs.prepare(route);await p.cleanup();}suites[suite]=inputs;
}if(destination==="--preflight")
{console.log("Verified full original Fin/Tile and Subtype callback authors with actual Lake captures "+hash(Object.fromEntries(Object.entries(suites).map(([suite,v])=>[suite,v.sources]))));process.exit(0);}assert.equal(process.env.GITHUB_ACTIONS,"true","Lean/Emscripten builds run only on the fresh hosted checkout");assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));const out=resolve(destination);assert.equal(out,join(process.env.GITHUB_WORKSPACE,"zend-callback-builds"));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const roots=new Set();await mkdir(out);for(const [suite,inputs]of Object.entries(suites))
{
	const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{readVerifiedPhpWasmCopiedComponent,readVerifiedPhpWasmCopiedRuntime}=await inputs.load("src/build/php-wasm-copied-artifacts.mjs"),{readVerifiedPhpWasmCopiedPackageSet}=await inputs.load("src/release/php-wasm-copied-package.mjs"),folder=join(out,suite),groups={};await mkdir(folder);for(const route of ["ordinary-source","reviewed-ir"])
	{
		const record=join(folder,route),trials=[];await mkdir(record);let first;for(const pass of ["first","second"])
		{
			const p=await inputs.prepare(route),dir=join(record,pass);await mkdir(dir);const options={projectRoot: p.projectRoot,outputRoot: join(p.temporary,"release"),targets: ["php-wasm"],lakeSnapshot: p.lakeSnapshot,environment: process.env,cache: {policy: "off",directory: null}};try
			{
				console.log(route+"/"+pass+": clean PHP-Wasm "+suite+" callback compiler build");const built=await buildCanonicalProject(options),read=async name=>{const raw=await readFile(join(options.outputRoot,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},data={configuration: p.configuration,manifest: await read("php-wasm-release.json"),receipt: await read("package-set-receipt.json"),model: await read("php-wasm/component/model.json"),component: await read("php-wasm/component/php-wasm-component.json"),runtime: await read("php-wasm/runtime/runtime.json"),packageSet: await read("packages/php-wasm/php-wasm-package-set.json"),inventory: await read("php-wasm/component/artifacts.json"),metadata: await read("php-wasm/component/metadata.json")};await save(join(dir,"data.json"),data);await save(join(dir,"returned.json"),built);await retainPackageSetEvidence(options.outputRoot,join(dir,"handoff"));await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"package-set-receipt.json")});const runtime=await readVerifiedPhpWasmCopiedRuntime(join(options.outputRoot,"php-wasm/runtime"));assert.equal(runtime.identity,zendCallbackRuntime);const component=await readVerifiedPhpWasmCopiedComponent(join(options.outputRoot,"php-wasm/component"),runtime.identity),set=await readVerifiedPhpWasmCopiedPackageSet(join(options.outputRoot,"packages/php-wasm"));assert.deepEqual([component.model,component.receipt,set.report],[data.model,data.component,data.packageSet]);const capture=await captureZendCallbackBuild(options,built,data,inputs,suite,route,pass,roots);await save(join(dir,"capture.json"),capture);if(first)assert.deepEqual(data,first);else first=data;trials.push({data: hash(data),capture: hash(capture)});console.log(route+"/"+pass+" verified "+hash(data));
			}catch(error)
			{
				await save(join(dir,"failure.json"),{name: error.name,code: error.code??null,message: error.message,stack: String(error.stack).slice(0,12000),stdout: String(error.details?.stdout??"").slice(-12000),stderr: String(error.details?.stderr??"").slice(-12000)});try
				{
					await lstat(options.outputRoot);await retainPackageSetEvidence(options.outputRoot,join(dir,"diagnostic-handoff"));for(const name of ["php-wasm-release.json"])
						await copyFile(join(options.outputRoot,name),join(dir,"diagnostic-"+name));
				}catch(retentionError)
				{await save(join(dir,"retention-error.json"),{name: retentionError.name,code: retentionError.code??null,message: retentionError.message});}throw error;
			}finally
			{await p.cleanup();}
		}const group={product,verifier,suite,route,sources: inputs.sources,trials};await save(join(record,"group.json"),group);groups[route]=hash(group);
	}console.log("Verified four PHP-Wasm "+suite+" callback cold builds: "+hash(groups));
}assert.equal(roots.size,16);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);
