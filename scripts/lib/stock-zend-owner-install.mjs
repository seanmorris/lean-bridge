/** @file Two separate downstream apps: the standalone package and the same package installed beside an independent owner. */
import assert from "node:assert/strict";
import {lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {installVerifiedNpmByName} from "./candidate-zend-npm-install.mjs";
import {installZendComposerByName} from "./candidate-zend-worker-deploy.mjs";
import {copiedPhpPackages} from "./successor-php-wasm-install.mjs";
import {zendOwnerCalls} from "./repaired-zend-owner-builds.mjs";
import {zendInstallerFiles} from "./stock-zend-install-metadata.mjs";
const hash=v=>sha256(canonicalJson(v)),runtime="@lean-bridge/php-wasm-copied-runtime";
/**
 * Open the verified Zend ownership packages.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param ref - Reference evidence for the original release.
 */
async function openPackages(handoff,ref)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual(receipt,ref.receipt);assert.equal(result.receiptSha256,hash(ref.receipt));const entries={};
	for(const p of receipt.packages)
	{const [a]=p.artifacts;assert.equal(p.artifacts.length,1);
		const path=join(handoff,a.path),bytes=await readFile(path);assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);
		entries[p.role]={name: p.name,version: p.version,bytes,sha256: a.sha256};
	}
	assert.deepEqual(Object.keys(entries).sort(),["api","component","runtime"]);return entries;
}
/**
 * Install and exercise one Zend ownership route.
 *
 * @param options - Zend ownership handoff, toolchain and PHP application.
 * @param options.base - Base directory for the installation.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.ref - Reference evidence for the original release.
 * @param options.hosted - Hosted producer metadata.
 * @param options.load - Load a helper from the immutable product checkout.
 * @param options.engine - PHP-Wasm interpreter package used by the application.
 * @param options.phpSource - Source of the PHP application.
 * @param options.emsdkRoot - Root of the Emscripten toolchain.
 * @param options.output - Base path for the two independent installer captures.
 */
export async function installZendOwnerRoute({base,route,ref,hosted,load,engine,phpSource,emsdkRoot,output})
{
	const author=hosted.reviewed?"reviewed":"ordinary",mode=route.slice(author.length+1),full=mode==="full";assert.equal(route,author+"-"+mode);assert.ok(full||mode==="result-only");
	const dir=join(base,"evidence",mode,author),primary=await openPackages(join(dir,"handoff"),ref.primary),peer=await openPackages(join(dir,"checked-peer-handoff"),ref.peer);
	assert.deepEqual(primary.runtime,peer.runtime);assert.equal(primary.runtime.name,runtime);
	const one=copiedPhpPackages(primary.component.name,[primary.component,primary.runtime]),two=copiedPhpPackages(peer.component.name,[peer.component,peer.runtime]);
	const {runCopied,copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{bundlePhpWasmGraph}=await load("tests/helpers/php-wasm-graph-browser.mjs");
	const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs"),{checkOwnedPhpWasmBrowser}=await load("tests/helpers/owned-php-wasm-browser.mjs");
	const {ownedPhpWasmInstalledHost}=await load("tests/helpers/owned-php-wasm-packages.mjs"),{buildOwnedPhpWasmObserver}=await load("tests/helpers/owned-php-wasm-observer.mjs");
	const {checkOwnedCheckedRecordPhpWasmContexts}=await load("tests/helpers/owned-checked-record-php-wasm-contexts.mjs");
	const source=await readFile("tests/fixtures/structured-types/owned-checked-record-"+(full?"":"result-only-")+"php-wasm.php");
	const name=primary.component.name,namespace="LeanOwnedCheckedRecords",runner=ownedPhpWasmInstalledHost(name,false,namespace);
	assert.deepEqual([sha256(source),sha256(runner)],[ref.calls.caller,ref.calls.runner]);
	const root=await mkdtemp(join(tmpdir(),"lb-stock-zend-owners-")),installs={},stages={},captures={};
	try
	{
		const original=join(root,"apps"),moved=join(root,"moved apps");await mkdir(original);
		for(const kind of ["primary","pair"])
		{
			const app=join(original,kind),feed=join(root,kind+"-feed"),home=join(root,kind+"-composer");await mkdir(app);
			const components=kind==="primary"?[one[0]]:[one[0],two[0]],requests=Object.fromEntries(components.map(p=>[p.name,p.version]));
			const npm=await installVerifiedNpmByName(app,[...components,one[1],engine],requests);
			const composer=await installZendComposerByName({app,feed,home,archives: kind==="primary"?[primary.api]:[primary.api,peer.api],brickMathRepository,composerFileUrl});
			assert.deepEqual(npm.direct,requests);assert.deepEqual(Object.keys(npm.packages).sort(),[...Object.keys(requests),runtime,engine.name].sort());
			if(output)
			{
				const metadata={},files={};
				for(const file of zendInstallerFiles)
				{
					const bytes=await readFile(join(app,file));
					metadata[file]=bytes.toString("utf8");
					files[file]={bytes: bytes.length,sha256: sha256(bytes)};
				}
				captures[kind]=canonicalJson({files,metadata});
			}
			await rm(feed,{recursive: true});await rm(home,{recursive: true});
			installs[kind]={npm,composer};console.log(route,kind,"installed by name");
		}
		const primaryDir=join(original,"primary"),diagnostics=join(root,"diagnostics");
		const observer=await buildOwnedPhpWasmObserver({directory: diagnostics,runtimeRoot: join(primaryDir,"node_modules",runtime,"compiled"),phpSource,emsdkRoot});
		assert.deepEqual(observer.identity,hosted.observer);assert.equal(sha256(observer.bytes),hosted.observer.binarySha256);await rm(diagnostics,{recursive: true});
		for(const kind of ["primary","pair"])await writeFile(join(original,kind,"observer.so"),observer.bytes,{flag: "wx"});
		await writeFile(join(primaryDir,"consumer.php"),source,{flag: "wx"});await writeFile(join(primaryDir,"run.mjs"),runner,{flag: "wx"});
		await bundlePhpWasmGraph(primaryDir,name);
		for(const [stage,apps] of [["installed",original],["relocated",moved]])
		{
			if(stage==="relocated")
			{await rename(original,moved);await assert.rejects(lstat(original),{code: "ENOENT"});}
			const primaryApp=join(apps,"primary"),pair=join(apps,"pair"),executions=[];
			for(const arr of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const strict of ["0","1"])
			{
				const r=await runCopied(process.execPath,["run.mjs",arr,loading,strict],primaryApp,copiedCleanEnvironment);assert.equal(r.stderr,"");executions.push(JSON.parse(r.stdout));
			}
			const expected={ownedCheckedRecord: true,mode,...full?{heldOriginalError: true}:{}};
			const browser=await checkOwnedPhpWasmBrowser(primaryApp,()=>{},expected,{phpNamespace: namespace,minimumChecks: full?101:4});
			const model=async(p,v)=>{const path=join(pair,"node_modules",p.component.name,"compiled/model.json");assert.equal(await realpath(path),path);
				const m=JSON.parse(await readFile(path));assert.deepEqual([m.sourceIdentity.sourceTreeSha256,m.bindingIrSha256],[v.receipt.source.treeSha256,v.receipt.profiles[0].bindingIrSha256]);return m;};
			const crossRuntime=await checkOwnedCheckedRecordPhpWasmContexts({
				deployment: pair
				, name
				, primary: await model(primary,ref.primary)
				, peer: await model(peer,ref.peer)
				, mode
				, /**
				 * Discard test diagnostics when replaying the ownership client outside the test runner.
				 */
				diagnostic(){}
			});
			const calls=zendOwnerCalls({executions,browser,crossRuntime,consumerSha256: sha256(await readFile(join(primaryApp,"consumer.php"))),runnerSha256: sha256(await readFile(join(primaryApp,"run.mjs")))},mode);
			assert.deepEqual(calls,ref.calls);stages[stage]={
				calls,node: executions,browser: browser.observations.map(b=>b.executions)
				, peerNode: crossRuntime.executions
				, peerBrowser: crossRuntime.browser.observations.map(b=>b.executions)};
			console.log(route,stage,"80 original primary and cross-package calls matched");
		}
		assert.deepEqual(stages.relocated,stages.installed);
		for(const [kind,capture] of Object.entries(captures))
			await writeFile(output+"."+kind+".metadata",capture,{flag: "wx"});
		return {
			route
			, receipt: hash(ref.primary.receipt)
			, peerReceipt: hash(ref.peer.receipt)
			, installs
			, observer: observer.identity
			, node: sha256(await readFile(process.execPath))
			, chromium: sha256(await readFile(process.env.CHROMIUM_PATH))
			, stages: {installed: stages.installed,relocated: hash(stages.relocated)}};
	}finally
	{await rm(root,{recursive: true});}
}
