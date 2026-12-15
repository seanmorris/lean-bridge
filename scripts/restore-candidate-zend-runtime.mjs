/** @file Restore only the shared compiler input from a previously verified exact-candidate npm release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,stat,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {readVerifiedPhpWasmCopiedRuntime} from "../src/build/php-wasm-copied-artifacts.mjs";
import {readOwnedPerlCallbackVariantTar} from "../tests/helpers/owned-perl-callback-result-variant-archives.mjs";

// Only restore the compiler input belonging to the selected historical workload.
const [zip,dest,...rest]=process.argv.slice(2),owners=rest[0]==="--owners";assert.ok(zip&&dest);assert.deepEqual(rest,owners?["--owners"]:[]);
const pin=owners?{
	id: 16235563113
	, size: 15857559
	, digest: "20c524faf73303bb24a4122adc3cbb65a2385e915c4ae64dbad74ba5a175a0f4"
	, dir: "owned-checked-record-php-wasm/evidence/full/ordinary/handoff/"
	, receipt: "40bc4facfb174039e17f0742ae27f529f499f92357f2014e8bc187157cb5cd9c"
	, identity: "fbc32dc75641fc5d381ab6bddd05671cb59cad725d631e433cda14469ae1f25a"
	, bytes: 1661067
	, archive: "1f10c3182647b7d6dfe31d7d3590154f32468f1eb4f025955e58006d670c848c"
}:{
	id: 16179572744
	, size: 12030629
	, digest: "899ac5928af6f4f31f059a2c22fc94b0140eeaf387b97bb0b4556b2080c00555"
	, dir: "first/ordinary-source/handoff/"
	, receipt: "df65e4e35e26159b930ebea1c0651097c8a130b564ddf1ead2fd603f12d43f4c"
	, identity: "36241aa79aea5270c22a19cbcd68212eb0edd5a76cbeaa5f6d33d1335ee87242"
	, bytes: 1661063
	, archive: "17edc9f7fae09b25a12e61223d5aea486bc065846305e3017741b3a0c3eefa84"
};
assert.equal((await stat(zip)).size,pin.size);assert.equal(sha256(await readFile(zip)),pin.digest);
const member=p=>execFileSync("unzip",["-p",zip,pin.dir+p],{maxBuffer: 2*1024**2});
const receipt=member("package-set-receipt.json"),identity=pin.identity;
assert.equal(sha256(receipt),pin.receipt);
const providers=JSON.parse(receipt).packages.filter(p=>p.role==="runtime");assert.equal(providers.length,1);
const [p]=providers;assert.deepEqual([p.target,p.ecosystem,p.name,p.runtimeIdentity,p.artifacts.length],["php-wasm","npm","@lean-bridge/php-wasm-copied-runtime",identity,1]);
const [a]=p.artifacts,bytes=member(a.path);assert.equal(a.bytes,pin.bytes);assert.equal(a.sha256,pin.archive);
assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);const files=readOwnedPerlCallbackVariantTar(bytes,"package");
const manifest=files.get("compiled/runtime.json");assert.equal(sha256(manifest),identity);
const expected=["runtime.json",...Object.keys(JSON.parse(manifest).files)].sort();
assert.deepEqual([...files.keys()].filter(k=>k.startsWith("compiled/")).map(k=>k.slice(9)).sort(),expected);
// No Fin component, author source, prebuilt caller, or historical execution is restored.
await mkdir(dest);for(const k of expected)
{const f=join(dest,k);await mkdir(dirname(f),{recursive: true});await writeFile(f,files.get("compiled/"+k),{flag: "wx"});}
const verified=await readVerifiedPhpWasmCopiedRuntime(dest);assert.equal(verified.identity,identity);
if(owners)
{
	const {zendOwnerBuildControl}=await import("./lib/repaired-zend-owner-builds.mjs");
	const {rows}=await zendOwnerBuildControl();
	for(const {primary,peer} of Object.values(rows))for(const build of [primary,peer])
	{
		assert.equal(build.receipt.profiles[0].runtimeIdentity,verified.identity);
		assert.deepEqual(build.receipt.packages.filter(x=>x.role==="runtime").map(x=>x.artifacts),[[a]]);
	}
}
console.log("Verified exact-candidate shared runtime "+identity+" from Actions upload "+pin.id+"; no component reused.");
