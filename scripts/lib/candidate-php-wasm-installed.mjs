/** @file Reconcile the contents of all three archives with the actual installed Node and Chromium callers. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { basename,join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readClosedPackageZip } from "../../tests/helpers/closed-package-zip.mjs";
import { readOwnedPerlCallbackVariantTar } from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import { phpWasmIsolationFlags } from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {zendPacketSuites,checkZendPacketObservation} from "./candidate-zend-packet-fields.mjs";

const subset=(files,prefix)=>Object.fromEntries(Object.entries(files).filter(([p])=>p.startsWith(prefix)).map(([p,v])=>[p.slice(prefix.length),v]));
const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const modes=["weak","strict"];

/**
 * Require all twelve distinct observations. A repeated realm, a missing
 * rejection/recovery, and a bundled substitute cannot earn an installed cell.
 *
 * @param suite - Original PHP-Wasm fixture.
 * @param row - Unmodified candidate report on this route.
 * @param set - Original PHP-Wasm subreceipt.
 * @param libs - Component and shared-runtime .so names and file identities.
 */
export function wasmInstallObservations(suite,row,set,libs)
{
	const packet=Object.hasOwn(zendPacketSuites,suite),nullable=suite==="php-wasm-host-null",record=suite==="php-wasm-collections",compound=suite==="php-wasm-compounds" || record || nullable || packet,structured=suite==="php-wasm-structured-callables",e=compound ? row.phpWasm : row,installed=e.deployment;
	assert.ok(compound || structured || suite==="php-wasm-callables"); assert.equal(row.sourceRemovedBeforeInstallation,true);
	for(const k of compound ? phpWasmIsolationFlags : ["unchangedDeployment","handoffRemovedBeforeExecution","compilerFreePath","offlineInstall"]) assert.equal(e[k],true,k);
	assert.deepEqual(Object.entries(installed).filter(([p])=>p.startsWith("bundled/assets/") && p.endsWith(".so")).map(([,v])=>v.sha256).sort(),Object.values(libs).map(v=>v.sha256).sort());
	for(const a of set.archives)
	{
		const prefix=(a.role==="api" ? "vendor/" : "node_modules/")+a.name+"/";
		const packed=subset(set.files,a.directory+"/"); assert.ok(Object.keys(packed).length>0);
		assert.deepEqual(subset(installed,prefix),packed);
	}
	const keys=["node/embedded","node/composer","chromium/bundled"].flatMap(realm=>["startup","lazy"].flatMap(loading=>modes.map(m=>[realm,loading,m].join("/"))));
	assert.deepEqual(e.executions.map(x=>[x.realm,x.arrangement,x.loading,x.mode].join("/")),keys);
	const expected=Object.keys(libs).sort(),counts=new Set();
	for(const x of e.executions)
	{
		if(compound)
		{
			assert.deepEqual(x.phases.map(p=>p.stage),["ready","autoload","invalid","complete"]);
			for(const phase of x.phases) assert.deepEqual([...phase.libraries].sort(),x.loading==="startup" || phase.stage==="complete" ? expected : []);
			const o=x.observation;
			if(nullable)
			{
				assert.deepEqual([o.wordBits,o.checks,o.rejections,o.nestedOptionDistinct,o.profile,o.path,o.callerMode],[32,214,30,true,"php-wasm",row.path,x.mode]);
				assert.equal(o.api,"/vendor/"+set.composerSettings.name+"/src/Api.php");assert.deepEqual(o.positions,["parameter","result","field","callback-parameter","callback-result"]);
				counts.add(o.checks);continue;
			}
			assert.equal(o.word_bits,32);assert.equal(o.api,"/vendor/"+set.composerSettings.name+"/src/Api.php");
			if(packet)checkZendPacketObservation(suite,o);
			else
			{assert.equal(o.primitives.length,19);assert.equal(new Set(o.primitives.map(p=>p.name)).size,19);assert.ok(o.primitives.every(p=>p.checks>0));assert.ok(o.checks>40000);}
			counts.add(o.checks);
			if(record)
			{assert.ok(o.checks>190000 && o.calls>4300 && o.rejections>=67);assert.equal(o.records,7);assert.equal(o.documentation,row.documentation.stdout);}
		}
		else
		{
			assert.deepEqual([...x.libraryNames].sort(),expected); assert.equal(x.libraries,2);assert.equal(x.bailoutRecovery,true);
			assert.equal(x.checks,e.checks);assert.ok(x.checks>(structured ? 100000 : 50000));counts.add(x.checks);
			if(structured) assert.equal(x.documentationExecuted,true);
		}
	}
	if(structured)
	{
		assert.equal(row.documentationExecutions,12); assert.equal(row.publisherDocumentation.compiled,true);
	}
	if(compound)
	{
		assert.equal(row.handoffRemovedBeforeExecution,true); assert.deepEqual(e.packageSet,set);
	}
	assert.equal(counts.size,1); assert.match(e.browserVersion,/^\d+\.\d+\.\d+\.\d+$/u);
	return {checks: [...counts][0],observations: sha256(canonicalJson(e.executions)),browserVersion: e.browserVersion,libraries: libs};
}

/**
 * Decode originals without trusting filenames as hashes; bind the archived
 * model, binding IR, runtime and ABI to the delivered files and executable tests.
 *
 * @param dir - Retained build route.
 * @param suite - Exact candidate test.
 * @param row - Its original installed report.
 */
export async function replayWasmPackages(dir,suite,row)
{
	const set=JSON.parse(await readFile(join(dir,"php-wasm-package-set.json"))),modelBytes=await readFile(join(dir,"model.json"));
	const {modelRaw,libs}=await openWasmRelease(join(dir,"handoff"),row,set);assert.deepEqual(modelRaw,modelBytes);
	const facts=wasmInstallObservations(suite,row,set,libs);return {...facts,component: set.componentIdentity,loader: set.loaderIdentity};
}
/**
 * Verify both npm archives and the Composer archive, including their payload inventories and loaded libraries.
 * Read the model from the actual package so a caller need not have preserved a separate author tree.
 *
 * @param handoff - Verified package-set directory.
 * @param row - Original installed result.
 * @param set - Package inventory captured by the same consumer.
 */
export async function openWasmRelease(handoff,row,set)
{
	const all={};
	for(const pkg of row.packages)
	{
		const [a]=pkg.artifacts,raw=await readFile(join(handoff,a.path));
		assert.equal(raw.length,a.bytes);assert.equal(sha256(raw),a.sha256);
		const files=pkg.role==="api" ? readClosedPackageZip(raw) : readOwnedPerlCallbackVariantTar(raw,"package");
		const spec=set.archives.find(x=>x.role===pkg.role);
		const actual=Object.fromEntries([...files].map(([p,b])=>[p,{bytes: b.length,sha256: sha256(b)}]));
		assert.deepEqual(actual,subset(set.files,spec.directory+"/")); all[pkg.role]=files;
	}
	return inspectWasmArchiveMembers(all,row,set);
}
/**
 * Join the actual npm and Composer coordinates, generated model and two wasm libraries.
 *
 * @param all - Closed files decoded from the exact three release archives.
 * @param row - Expected outer packages and component model/binding hashes.
 * @param set - Coordinates and identities recorded for this installation.
 */
export function inspectWasmArchiveMembers(all,row,set)
{
	const component=all.component,runtime=all.runtime,manifest=JSON.parse(component.get("compiled/php-wasm-component.json"));
	const npm=JSON.parse(component.get("package.json")),provider=JSON.parse(runtime.get("package.json")),api=JSON.parse(all.api.get("composer.json"));
	const coordinates=p=>({name: p.name,version: p.version});
	assert.deepEqual(coordinates(npm),set.npmSettings);assert.deepEqual(coordinates(api),set.composerSettings);
	assert.deepEqual(coordinates(provider),coordinates(row.packages.find(p=>p.role==="runtime")));
	assert.deepEqual(npm.dependencies,{[provider.name]: provider.version});assert.equal(npm.peerDependencies["php-wasm"],"0.1.0");
	const extra=api.extra["lean-bridge"];assert.deepEqual(extra.npm,coordinates(npm));assert.deepEqual(api.autoload.files,["src/Api.php"]);
	for(const item of [npm.leanBridge,provider.leanBridge,extra]) assert.equal(item.runtimeIdentity,set.runtimeIdentity);
	for(const item of [npm.leanBridge,extra]) assert.equal(item.componentIdentity,set.componentIdentity);
	const modelRaw=component.get("compiled/model.json"),model=JSON.parse(modelRaw);assert.equal(sha256(modelRaw),row.modelSha256);
	assert.deepEqual(JSON.parse(component.get("compiled/binding-ir.json")),model.bindingIr);
	assert.deepEqual([manifest.pointerBits,manifest.bindingIrSha256,manifest.modelSha256,manifest.runtimeIdentity],[32,row.bindingIrSha256,row.modelSha256,set.runtimeIdentity]);
	assert.deepEqual(manifest.sourceIdentity,model.sourceIdentity);
	const rt=runtime.get("compiled/runtime.json");assert.equal(sha256(rt),set.runtimeIdentity); const r=JSON.parse(rt);assert.equal(r.pointerBits,32);
	const libs={};for(const [f,p,expected] of [[component,manifest.library,manifest.wasmLibrary],[runtime,r.library,r.files[r.library]]])
	{
		assert.match(p,/^lib\/[a-z0-9_.-]+\.so$/u);const b=f.get("compiled/"+p);assert.deepEqual(b.subarray(0,4),Buffer.from([0,97,115,109]));
		const id={bytes: b.length,sha256: sha256(b)}; assert.deepEqual(id,expected);libs[basename(p)]=id;
	}
	assert.equal(Object.keys(libs).length,2);
	const composer=JSON.parse(all.api.get("lean-bridge/compiled-package.json")); assert.equal(composer.bindingIrSha256,row.bindingIrSha256); assert.deepEqual(composer.sourceIdentity,model.sourceIdentity);
	hash(set.componentIdentity);hash(set.loaderIdentity);
	return {libs,modelRaw,manifest,runtime: r};
}
