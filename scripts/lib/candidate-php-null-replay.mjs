/** @file Bind PHP nullable-value observations to the original Composer, npm and runtime bytes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {installedNullPositions} from "./candidate-npm-contracts.mjs";
import {checkPhpWasmHandoff} from "./candidate-php-wasm-handoff.mjs";
import {openWasmRelease,wasmInstallObservations} from "./candidate-php-wasm-installed.mjs";

const positions=["parameter","result","field","callback-parameter","callback-result"],direct=["weak","strict"];
const hash=x=>assert.match(x,/^[a-f0-9]{64}$/u),identity=b=>({bytes: b.length,sha256: sha256(b)});
/**
 * Match each reported lexical caller to the source rendered by the pinned candidate.
 *
 * @param e - Deployment inventory and source digests from the executing host.
 * @param caller - Pinned test's source factory.
 * @param route - Ordinary or reviewed.
 */
export function checkPhpNullSources(e,caller,route)
{
	assert.deepEqual(Object.keys(e.consumerSources).sort(),["strict","weak"]);
	for(const mode of direct)
	{
		const bytes=Buffer.from(caller(mode,route));assert.equal(e.consumerSources[mode],sha256(bytes));
		assert.deepEqual(e.deployment[mode+".php"],identity(bytes));
	}
	assert.notEqual(e.consumerSources.weak,e.consumerSources.strict);
}
/**
 * Inspect actual archive members first, then compare them with each installed caller.
 *
 * @param handoff - Directory containing the outer package-set receipt.
 * @param row - One original report on one author route.
 * @param author - Independently reconstructed source tree, binding review and semantic identity.
 * @param load - Import an original candidate module.
 */
export async function checkPhpNullRelease(handoff,row,author,load)
{
	const wasm=row.profile==="php-wasm";assert.ok(wasm || row.profile==="php-native");
	const {phpHostNullNativeConsumer,phpHostNullNativeRequest,phpHostNullWasmConsumer,phpHostNullWasmRequest}=await load("tests/helpers/php-host-null-fixture.mjs");
	const {validateBrickMathInstall}=await load("tests/helpers/brick-math.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),runtime=receipt.profiles[0].runtimeIdentity;
	assert.equal(result.archives,wasm?3:1);assert.equal(receipt.profiles.length,1);assert.equal(receipt.profiles[0].bindingIrSha256,row.bindingIrSha256);
	assert.equal(result.receiptSha256,row.receiptSha256);assert.deepEqual(receipt.packages,row.packages);assert.equal(receipt.source.treeSha256,author.tree);
	const e=wasm?row.phpWasm:row.php;checkPhpNullSources(e,wasm?phpHostNullWasmConsumer:phpHostNullNativeConsumer,row.path);
	let raw,details;
	if(wasm)
	{
		const set=e.packageSet,opened=await openWasmRelease(handoff,row,set);raw=opened.modelRaw;
		assert.deepEqual(e.component,opened.manifest);assert.deepEqual(e.runtime,opened.runtime);checkPhpWasmHandoff(JSON.parse(raw),set,row.packages);
		assert.equal(set.runtimeIdentity,runtime);const facts=wasmInstallObservations("php-wasm-host-null",row,set,opened.libs);
		assert.deepEqual(Object.keys(e.requests).sort(),["composer","embedded"]);for(const k of ["composer","embedded"])
		{
			const b=Buffer.from(phpHostNullWasmRequest(k,row.path));assert.equal(e.requests[k],sha256(b));assert.deepEqual(e.deployment["request-"+k+".json"],identity(b));
		}
		validateBrickMathInstall(e.composer,e.deployment);const {phpWasmDriverHashes}=await load("tests/helpers/type-corpus-php-wasm-evidence.mjs");
		for(const [path,hash] of Object.entries(phpWasmDriverHashes)) assert.equal(e.deployment[path].sha256,hash);
		assert.equal(e.driverSha256,phpWasmDriverHashes["driver.mjs"]);hash(e.browserSha256);hash(e.nodeSha256);
		assert.equal(e.host.version,"0.1.0");hash(e.host.archiveSha256);const prefix="node_modules/php-wasm/";
		assert.deepEqual(Object.fromEntries(Object.entries(e.deployment).filter(([p])=>p.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v])),e.host.files);
		details={...facts,component: set.componentIdentity,loader: set.loaderIdentity,sources: e.consumerSources,requests: e.requests,programs: phpWasmDriverHashes,node: e.nodeSha256,browser: e.browserSha256,host: e.host.archiveSha256};
	}
	else
	{
		const [pkg]=row.packages,[a]=pkg.artifacts,bytes=await readFile(join(handoff,a.path));assert.deepEqual(identity(bytes),{bytes: a.bytes,sha256: a.sha256});
		const files=readClosedPackageZip(bytes),innerPath="lean-bridge/package-receipt.json",innerBytes=files.get(innerPath),inner=JSON.parse(innerBytes),prefix="vendor/"+pkg.name+"/";
		assert.equal(innerBytes.toString(),canonicalJson(inner));assert.deepEqual(e.packageReceipt,inner);assert.equal(e.packageReceiptSha256,sha256(innerBytes));
		assert.deepEqual([inner.kind,inner.namespace,inner.glibcMinimumVersion,inner.name,inner.version,inner.runtimeIdentity],["lean-bridge-ordinary-php-package","LeanHostNullDemo","2.38",pkg.name,pkg.version,runtime]);
		assert.deepEqual([...files.keys()].sort(),[innerPath,...Object.keys(inner.files)].sort());assert.equal(e.archiveSha256,a.sha256);
		const deployed=Object.fromEntries(Object.entries(e.deployment).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));assert.equal(Object.keys(deployed).length,files.size);
		for(const [path,b] of files)
		{const id=identity(b);if(path!==innerPath) assert.deepEqual(inner.files[path],id);assert.deepEqual(deployed[path],id);}
		raw=files.get("lean-bridge/component/model.json");const model=JSON.parse(raw);assert.deepEqual(model.bindingIr,JSON.parse(files.get("lean-bridge/component/binding-ir.json")));
		assert.equal(sha256(files.get("lean-bridge/runtime.json")),runtime);assert.deepEqual(model.sourceIdentity,inner.sourceIdentity);
		validateBrickMathInstall(e,e.deployment);const request=Buffer.from(phpHostNullNativeRequest(row.path));assert.deepEqual(e.deployment["request.json"],identity(request));assert.equal(e.requestSha256,sha256(request));
		const libs=Object.fromEntries([...files].filter(([p])=>/^native\/linux-x64\/lib\w+\.so$/u.test(p)).map(([p,b])=>[p,sha256(b)]));assert.equal(Object.keys(libs).length,4);
		for(const {observation: o} of e.executions)
		{
			const suffix="/"+prefix+"src/Api.php";assert.ok(o.api.endsWith("/php-native/relocated"+suffix));const base=o.api.slice(0,-"src/Api.php".length);
			assert.deepEqual(o.libraries,Object.fromEntries(Object.entries(libs).map(([p,h])=>[base+p,h])));assert.equal(o.hostVersion,e.version);
		}
		hash(e.hostSha256);hash(e.composerSha256);assert.match(e.composerVersion,/^Composer version 2\./u);
		details={libraries: libs,checks: 215,rejections: 30,sources: e.consumerSources,request: e.requestSha256,host: e.hostSha256,version: e.version,composer: e.composerSha256,inner: e.packageReceiptSha256};
	}
	const model=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(model));assert.equal(sha256(raw),row.modelSha256);assert.equal(model.sourceIdentity.sourceTreeSha256,author.tree);
	assert.equal(row.sourceTreeSha256,author.tree);assert.equal(hashBindingIr(model.bindingIr),row.bindingIrSha256);assert.equal(model.bindingIrSha256,row.bindingIrSha256);
	assert.deepEqual(installedNullPositions(model.bindingIr),positions);assert.equal(author.semantic(model.bindingIr),author.semantic(author.review));
	assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,row.path==="reviewed-ir"?canonicalJson(author.review):null);
	return {route: row.path,binding: row.bindingIrSha256,model: row.modelSha256,tree: author.tree,runtime,receipt: row.receiptSha256,packages: row.packages,...details};
}
