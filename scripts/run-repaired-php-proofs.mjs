/** @file Build-only producer: no installed-case credit is earned until the exact archives are replayed independently. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpProofInputs,phpProofPins,phpProofProfiles,phpProofRoutes} from "./lib/repaired-php-proof-inputs.mjs";
import {checkPhpProofCapture} from "./lib/repaired-php-proof-capture.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
const [checkout,dest,...other]=process.argv.slice(2);assert.ok(dest&&!other.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=await phpProofInputs(cwd),{load,sources}=inputs,{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeEntryIntent}=await load("src/build/lake-entry-intent.mjs");
const hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const prepare=async route=>{
	const p=await inputs.prepare(route),pin=phpProofPins[route];
	assert.equal((await inspectLeanProject(p.projectRoot)).sourceTreeSha256,pin.tree);assert.equal(hash(p.configuration),pin.config);
	assert.equal((await prepareLakeEntryIntent({projectRoot: p.projectRoot,purpose: "analysis",ownedGraphs: true})).lakeSnapshot.sha256,pin.snapshot);return p;
};
if(dest==="--preflight")
{
	for(const route of phpProofRoutes)
	{const p=await prepare(route);await rm(p.directory,{recursive: true});}
	console.log("Verified PHP proof inputs, both author trees and both captured Lake snapshots.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {assertDirectProofErasurePhpComponents,retainDirectProofErasurePhpComponents}=await load("tests/helpers/direct-proof-erasure-packages.mjs");
const environment=nativeFixtureEnvironment(phpProofProfiles),out=resolve(dest),roots=new Set(),groups={};await mkdir(out);
if(environment.LEAN_BRIDGE_TEST_PHP_COPIED_RUNTIME)environment.LEAN_BRIDGE_PHP_COPIED_RUNTIME=environment.LEAN_BRIDGE_TEST_PHP_COPIED_RUNTIME;
const php=environment.LEAN_BRIDGE_PHP??"/usr/bin/php",composer=environment.LEAN_BRIDGE_COMPOSER??"/usr/bin/composer";
const tools={node: process.version,php: {version: execFileSync(php,["-n","-r","echo PHP_VERSION;"],{encoding: "utf8",env: environment}),sha256: sha256(await readFile(php))},composer: {sha256: sha256(await readFile(composer))}};
assert.match(tools.php.version,/^8\.3\.\d+$/u);
const read=async p=>JSON.parse(await readFile(p));
for(const route of phpProofRoutes)
{
	const dir=join(out,route);await mkdir(dir);const trials=[],stable=[];
	for(const pass of ["first","second"])
	{
		console.log(route+"/"+pass+": clean mixed PHP proof build");const p=await prepare(route),output=join(p.directory,"release"),records=join(dir,pass);await mkdir(records);
		try
		{
			const options={projectRoot: p.projectRoot,outputRoot: output,targets: phpProofProfiles,environment,cache: {policy: "off",directory: null}};
			const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			const manifest=await read(join(output,"multi-profile-release.json"));assert.deepEqual(built,{...manifest,output: await realpath(output),targets: phpProofProfiles});
			const components=await assertDirectProofErasurePhpComponents(output);
			const receipt=(await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")})).receipt;
			const profile=async(prefix,wasm)=>({model: await read(join(output,prefix,wasm?"php-wasm/component/model.json":"native/component/model.json"))
				, receipt: (await readVerifiedPackageSetReceipt({receiptPath: join(output,prefix,"package-set-receipt.json")})).receipt
				, release: await read(join(output,prefix,wasm?"php-wasm-release.json":"native-release.json"))
				, componentReceipt: wasm?components.phpWasm.componentReceiptSha256:components.native.nativeComponentReceiptSha256,
				...wasm?{packageSet: await read(join(output,prefix,"packages/php-wasm/php-wasm-package-set.json"))}: {}});
			const data={manifest,receipt,configuration: p.configuration,native: await profile("profiles/native",false),zend: await profile("profiles/php-wasm",true),components};
			const capture={
				product
				, route
				, pass
				, targets: built.targets
				, cache: options.cache
				, author: sha256(await realpath(p.projectRoot))
				, output: sha256(await realpath(output))
				, configuration: phpProofPins[route].config
				, manifest: hash(manifest)
				, models: {native: hash(data.native.model),zend: hash(data.zend.model)}
				, receipts: {combined: hash(receipt),native: hash(data.native.receipt),zend: hash(data.zend.receipt)}};
			checkPhpProofCapture(capture,data,roots);await retainDirectProofErasurePhpComponents(records,0,output);
			await save(join(records,"data.json"),data);await save(join(records,"capture.json"),capture);
			if(pass==="first")for(const [name,prefix] of [["native","profiles/native"],["zend","profiles/php-wasm"]])await retainPackageSetEvidence(join(output,prefix),join(dir,"handoff-"+name));
			else assert.deepEqual(data,stable[0]);stable.push(data);
			const semantic=hash(data);trials.push({capture: hash(capture),semantic});console.log(route+"/"+pass+" verified "+semantic);
		}finally
		{await rm(p.directory,{recursive: true});}
	}
	const group={product,verifier,route,sources,tools,trials};await save(join(dir,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,8);console.log("Verified mixed PHP proof builds: "+hash(groups));
