/** @file Read the original native PHP ZIP directly; validate the public surface, selected runtime and native images. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {phpDialsPackage,checkPhpDialsRuns} from "./candidate-php-immediate-install.mjs";
export const phpDialsProducer={verifier: "f570ede6c0a0cf53c68a08f3626e21628a2e7ec6",run: 48364745409,job: 148520567943};
/**
 * Inspect the Dials ZIP and generated PHP cursor API.
 *
 * @param dir - Working directory for the selected host.
 * @param receipt - Authenticated package receipt.
 * @param ir - Public binding IR for this author route.
 * @param ev - Elaboration evidence for the public declarations.
 */
export async function readPhpDialsZip(dir,receipt,ir,ev)
{
	const {package: p}=phpDialsPackage(receipt.packages),[a]=p.artifacts,bytes=await readFile(join(dir,a.path));
	assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);const files=readClosedPackageZip(bytes);
	const json=n=>{const b=files.get(n),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
	const inner="lean-bridge/package-receipt.json",m=json(inner),metadata=json("composer.json");
	assert.deepEqual(receipt.component,ir.component);assert.deepEqual(receipt.profiles,[{id: p.profile,bindingIrSha256: hashBindingIr(ir),runtimeIdentity: p.runtimeIdentity}]);
	assert.deepEqual([m.kind,m.schemaVersion,m.component,m.profile,m.name,m.version,m.namespace,m.sourceTreeSha256,m.bindingIrSha256,m.runtimeIdentity],
		["lean-bridge-native-php-io",1,ir.component,p.profile,p.name,p.version,"LeanDials",ev.sourceTreeSha256,hashBindingIr(ir),p.runtimeIdentity]);
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),inner].sort());
	for(const [n,v] of Object.entries(m.files))
	{const b=files.get(n);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)},n);}
	assert.deepEqual(json("lean-bridge/binding-ir.json"),ir);assert.deepEqual(json("lean-bridge/elaboration.json"),ev);
	assert.deepEqual([metadata.require,metadata.autoload,metadata.name,metadata.version],[{php: ">=8.2 <9","ext-ffi": "*","brick/math": "1.0.0"},{files: ["src/Api.php"]},p.name,p.version]);
	assert.ok(files.has("src/Internal/Cursor.php"));assert.ok(!files.has("src/Internal/Delivery.php"));
	const runtime=json("lean-bridge/runtime.json");
	assert.deepEqual([...files.keys()].filter(k=>k.startsWith("native/")).sort(),Object.keys(m.libraries).map(n=>"native/linux-x64/"+n).sort());
	assert.ok(Object.keys(m.libraries).length>=3);
	for(const [n,h] of Object.entries(m.libraries))
	{
		const b=files.get("native/linux-x64/"+n);assert.equal(sha256(b),h);assert.deepEqual([...b.subarray(0,6)],[127,69,76,70,2,1]);assert.deepEqual([b.readUInt16LE(16),b.readUInt16LE(18)],[3,62]);
	}
	for(const n of ["libleanshared.so","liblean_bridge_native.so"])assert.equal(m.libraries[n],runtime.files["lib/"+n].sha256);
	return {package: p,inner: sha256(files.get(inner)),publicApi: sha256(files.get("src/Api.php")),dist: createHash("sha1").update(bytes).digest("hex")};
}
/**
 * Check the installed PHP cursor against the published archive.
 *
 * @param i - Recorded downstream installation.
 * @param archive - Verified release archive and public members.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkPhpDialsInstall(i,archive,inputs)
{
	const {package: p,publicApi,inner,dist}=archive;const {tools,resolved,observations}=i;
	assert.match(tools.version,/^8\.3\.\d+$/u);assert.match(tools.composerVersion,/^Composer version 2\./u);for(const k of ["php","composer"])assert.match(tools[k],/^[a-f0-9]{64}$/u);
	assert.deepEqual(resolved.map(v=>[v.name,v.version]),[["brick/math","1.0.0"],[p.name,p.version]]);assert.match(resolved[0].shasum,/^[a-f0-9]{40}$/u);assert.equal(resolved[1].shasum,dist);
	checkPhpDialsRuns(observations,inputs);assert.deepEqual(i,{tools,resolved,observations,archive: p.artifacts[0].sha256,publicApi,inner});
}
