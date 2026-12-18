/** @file Verify real wasm32 PHP callbacks through installed npm/Composer packages in Node and in isolated Chromium contexts. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {validateBrickMathInstall} from "../../tests/helpers/brick-math.mjs";
import {phpRecursiveCallableDocumentation} from "../../tests/helpers/php-recursive-callable-docs.mjs";
import {phpWasmRecursiveCallableConsumer} from "../../tests/helpers/php-wasm-recursive-callable-fixture.mjs";
import {phpWasmRecursiveBrowserSource,phpWasmRecursiveNodeSource} from "../../tests/helpers/php-wasm-recursive-callable-hosts.mjs";
import {openWasmRelease} from "./candidate-php-wasm-installed.mjs";
import {checkPhpWasmHandoff} from "./candidate-php-wasm-handoff.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";
export const zendRecursiveTitle="recursive and nested-alias PHP-Wasm callables execute from offline-installed npm and Composer archives";
const hash=v=>sha256(canonicalJson(v)),subset=(o,p)=>Object.fromEntries(Object.entries(o).filter(([k])=>k.startsWith(p)).map(([k,v])=>[k.slice(p.length),v]));
const modes=["weak","strict"],loads=["startup","lazy"],expectedCalls=["node/embedded","node/composer","node/bundled","chromium/bundled"].flatMap(pre=>loads.flatMap(l=>modes.map(m=>pre+"/"+l+"/"+m)));
/**
 * Verify the deployed recursive calls and selected PHP-Wasm libraries.
 *
 * @param rows - Recorded observations by author route.
 * @param libs - Expected deployed libraries.
 * @param deployment - Deployment settings for the downstream application.
 */
export function checkZendRecursiveCalls(rows,libs,deployment)
{
	assert.deepEqual(rows.map(v=>[v.realm,v.arrangement,v.loading,v.mode].join("/")),expectedCalls);
	for(const r of rows)
	{
		assert.deepEqual(r.observed,{actualPhpBits: 32,checks: 1130,compiledLean: true,exports: 33,fiberStartAvailable: false,installedPackage: true,primitiveChecks: 0,publicApiOnly: true,rejections: 388,seeds: 6,shapes: ["array","list","option","result","tuple","record","variant","alias","recursive"]});
		assert.equal(r.invalidStayedCold,true);assert.equal(r.repeatedRequests,20);
		if(r.arrangement==="composer")assert.deepEqual(r.documentation,{verbatim: true,stdout: "42\n20\n42\n"});else assert.equal(r.documentation,undefined);
		assert.deepEqual(r.phases.map(s=>[s.stage,[...s.libraries].sort()]),["ready","autoload","invalid","complete"].map(stage=>[stage,stage==="complete"||r.loading==="startup"?Object.keys(libs).sort():[]]));
		if(r.realm==="chromium")
		{
			for(const f of r.requests)assert.deepEqual(deployment[f.path],{bytes: f.bytes,sha256: f.sha256},f.path);
			for(const f of ["browser.mjs","recursive-host.mjs","consumer.php","bundled/consumer.mjs","node_modules/php-wasm/PhpWeb.mjs"])assert.ok(r.requests.some(t=>t.path===f),f);
			assert.ok(r.requests.some(t=>t.path.startsWith("node_modules/php-wasm/")&&t.path.endsWith(".wasm")));
			for(const v of Object.values(libs))assert.equal(r.requests.filter(t=>t.sha256===v.sha256).length,1);
		}
	}
	return expectedCalls;
}
/**
 * Check the recursive PHP-Wasm build for this suite.
 *
 * @param folder - Working directory for the trial.
 * @param suite - Selected application or signature suite.
 */
export async function checkZendRecursiveBuild(folder,suite)
{
	assert.equal(suite,"php-wasm-recursive-callable-packages");checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),zendRecursiveTitle);
	const report=JSON.parse(await readFile(join(folder,"report.json")));
	assert.deepEqual([report.schemaVersion,report.mixed,report.compiledLean,report.installedPackage,report.observations.map(r=>[r.path,r.reviewed])],[1,false,true,true,[["ordinary",false],["reviewed",true]]]);
	const docs=await phpRecursiveCallableDocumentation(),caller=await phpWasmRecursiveCallableConsumer(),common=await readFile("tests/fixtures/structured-callable-consumers/php-wasm-recursive-host.mjs");
	for(const s of ["foreach(['alias','plain'] as $alias)","exported('call_nested_'.$alias)","check(equal($seen,$expected))","check(equal($recursive($tree,12),$tree))"])assert.ok(caller.includes(s),s);
	const rows=[];
	for(const r of report.observations)
	{
		const path=r.reviewed?"reviewed-ir":"ordinary-source",dir=join(folder,path),root=join(dir,"handoff"),get=p=>readFile(join(dir,p));
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
		const set=JSON.parse(await get("php-wasm-package-set.json")),bytes=await get("model.json"),model=JSON.parse(bytes),all=JSON.parse(await get("deployment.json"));
		checkPhpWasmHandoff(model,set,receipt.packages);assert.deepEqual(set.npmSettings,{name: "@lean-bridge-test/recursive-callables",version: "1.0.0"});assert.deepEqual(set.composerSettings,{name: "lean-bridge-test/recursive-callables",version: "1.0.0"});
		const {modelRaw,manifest,runtime,libs}=await openWasmRelease(root,{packages: receipt.packages,modelSha256: sha256(bytes),bindingIrSha256: r.receipt.bindingIrSha256},set);
		assert.deepEqual(modelRaw,bytes);assert.deepEqual(r.receipt,manifest);assert.deepEqual(r.model,model);assert.deepEqual(runtime,report.runtimeManifest);
		assert.equal(report.runtimeIdentity,set.runtimeIdentity);assert.deepEqual(r.archives,set.archives);
		assert.equal(sha256(canonicalJson(r.metadata)),manifest.metadataSha256);
		const tree=receipt.source.treeSha256;assert.equal(model.sourceIdentity.sourceTreeSha256,tree);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),r.reviewed);
		const request={path: r.path,mixed: false,extension: r.generatedManifest.extension};
		const sources={browser: sha256(phpWasmRecursiveBrowserSource(request)),node: sha256(phpWasmRecursiveNodeSource(set.npmSettings.name,request)),common: sha256(common),consumer: sha256(caller),documentation: sha256(docs.example.source),bundle: all["bundled/consumer.mjs"].sha256};
		assert.deepEqual(r.sources,sources);for(const [k,f] of Object.entries({browser: "browser.mjs",node: "run.mjs",common: "recursive-host.mjs",consumer: "consumer.php",documentation: "recursive-callbacks.php"}))assert.equal(all[f].sha256,sources[k]);
		assert.deepEqual(r.documentation,{authorSha256: sha256(docs.author),configurationSha256: sha256(docs.configuration),consumerSha256: sources.documentation,standaloneLeanChecked: true,compiledVerbatim: true});
		for(const k of ["sourceUnchanged","authorRemoved","installedFilesUnchanged","compilerFreeReassembly","deterministicReassembly"])assert.equal(r[k],true,k);
		assert.equal(r.sourceSha256,sha256(docs.source));validateBrickMathInstall(r.composer,all);
		assert.deepEqual(subset(all,"node_modules/php-wasm/"),r.host.files);assert.equal(r.host.manifest.version,"0.1.0");
		const npm=r.npmLock.packages;assert.equal(npm["node_modules/php-wasm"].integrity,"sha512-Ksz6QjGH0ZWOy6Jg2zhFuJ+cCYbM+KA4PZp4cEwqF/6zj461QVun7nyckREUgSJVeORya5wwYFd4K8n+IQKLEw==");
		const packages={};for(const p of receipt.packages)
		{
			const [a]=p.artifacts,member=set.archives.find(v=>v.role===p.role),base=(p.role==="api"?"vendor/":"node_modules/")+p.name;
			assert.deepEqual(r.installedFiles[base],subset(set.files,member.directory+"/"));assert.deepEqual(subset(all,base+"/"),r.installedFiles[base]);
			if(p.role!=="api")assert.equal(npm[base].integrity,"sha512-"+createHash("sha512").update(await readFile(join(root,a.path))).digest("base64"));
			else for(const list of [r.composer.lock.packages,r.composer.installed.packages])assert.deepEqual(list.map(v=>v.name).sort(),["brick/math",p.name].sort());
			packages[p.role]={name: p.name,version: p.version,archive: a,files: hash(r.installedFiles[base])};
		}
		const calls=checkZendRecursiveCalls([...r.executions,...r.browser.executions],libs,all);assert.match(r.browser.executableSha256,/^[a-f0-9]{64}$/u);
		rows.push({
			path
			, tree
			, packages
			, model: sha256(bytes)
			, binding: manifest.bindingIrSha256
			, receipt: result.receiptSha256
			, set: hash(set)
			, source: r.sourceSha256
			, sources
			, program: r.executions[0].observed
			, contract: portableRecursiveContract(model.bindingIr)
			, libs
			, runtime: set.runtimeIdentity
			, component: set.componentIdentity
			, loader: set.loaderIdentity
			, host: r.host.archiveSha256
			, browser: {version: r.browser.version,executable: r.browser.executableSha256}
			, calls,browserRequests: r.browser.executions.map(v=>hash(v.requests))});
	}
	return rows;
}
