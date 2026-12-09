/** @file Restore only the shared compiler input from a previously verified exact-candidate npm release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,stat,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {readVerifiedPhpWasmCopiedRuntime} from "../src/build/php-wasm-copied-artifacts.mjs";
import {readOwnedPerlCallbackVariantTar} from "../tests/helpers/owned-perl-callback-result-variant-archives.mjs";

// See docs/evidence/candidate-226b7fe8/php-wasm-collections.json: first ordinary build, original Actions upload 16179572744.
const [zip,dest,...rest]=process.argv.slice(2);assert.ok(zip&&dest&&!rest.length);
const digest="899ac5928af6f4f31f059a2c22fc94b0140eeaf387b97bb0b4556b2080c00555";
assert.equal((await stat(zip)).size,12030629);assert.equal(sha256(await readFile(zip)),digest);
const member=p=>execFileSync("unzip",["-p",zip,"first/ordinary-source/handoff/"+p],{maxBuffer:2*1024**2});
const receipt=member("package-set-receipt.json"),identity="36241aa79aea5270c22a19cbcd68212eb0edd5a76cbeaa5f6d33d1335ee87242";
assert.equal(sha256(receipt),"df65e4e35e26159b930ebea1c0651097c8a130b564ddf1ead2fd603f12d43f4c");
const providers=JSON.parse(receipt).packages.filter(p=>p.role==="runtime");assert.equal(providers.length,1);
const [p]=providers;assert.deepEqual([p.target,p.ecosystem,p.name,p.runtimeIdentity,p.artifacts.length],["php-wasm","npm","@lean-bridge/php-wasm-copied-runtime",identity,1]);
const [a]=p.artifacts,bytes=member(a.path);assert.equal(a.bytes,1661063);assert.equal(a.sha256,"17edc9f7fae09b25a12e61223d5aea486bc065846305e3017741b3a0c3eefa84");
assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);const files=readOwnedPerlCallbackVariantTar(bytes,"package");
const manifest=files.get("compiled/runtime.json");assert.equal(sha256(manifest),identity);
const expected=["runtime.json",...Object.keys(JSON.parse(manifest).files)].sort();
assert.deepEqual([...files.keys()].filter(k=>k.startsWith("compiled/")).map(k=>k.slice(9)).sort(),expected);
// No Fin component, author source, prebuilt caller, or historical execution is restored.
await mkdir(dest);for(const k of expected){const f=join(dest,k);await mkdir(dirname(f),{recursive:true});await writeFile(f,files.get("compiled/"+k),{flag:"wx"});}
const verified=await readVerifiedPhpWasmCopiedRuntime(dest);assert.equal(verified.identity,identity);
console.log("Verified exact-candidate shared runtime "+identity+" from Actions upload 16179572744; no component reused.");
