/** @file Do not silently replace a missing dependency, peer or archive in a component-only verification. */
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {createDeterministicTarGzFromFiles} from "../src/release/deterministic-archive.mjs";
import {corpusPhpEngine,corpusPhpPackages} from "../scripts/lib/successor-php-wasm-install.mjs";

const rt="@lean-bridge/php-wasm-copied-runtime",version="0.0.0-copied1."+"a".repeat(64);
const archive=m=>{
	const bytes=createDeterministicTarGzFromFiles({sourceDateEpoch: 1,files: [{path: "package/package.json",bytes: Buffer.from(JSON.stringify(m)),mode: 0o644}]});
	return {name: m.name,version: m.version,bytes,sha256: sha256(bytes)};
};
test("a release must declare the exact transitive runtime and mandatory interpreter peer",()=>{
	const component={name: "lean-bridge-aliases-wasm",version: "1.0.0",dependencies: {[rt]: version},peerDependencies: {"php-wasm": "0.1.0"}},provider={name: rt,version};
	const check=(c,r=provider)=>corpusPhpPackages("aliases",[archive(c),archive(r)]);
	assert.equal(check(component).length,2);
	for(const bad of [{dependencies: {}},{dependencies: {[rt]: "*"}},{peerDependencies: {}},{peerDependencies: {"php-wasm": "*"}},{peerDependenciesMeta: {"php-wasm": {optional: true}}},{scripts: {install: "false"}}])
		assert.throws(()=>check({...component,...bad}));
	assert.throws(()=>check(component,{...provider,dependencies: {extra: "1.0.0"}}));
	assert.throws(()=>corpusPhpPackages("variants",[archive(component),archive(provider)]));
	assert.throws(()=>corpusPhpPackages("aliases",[archive(component),{...archive(provider),sha256: "0".repeat(64)}]));
});
test("reject a substituted upstream interpreter before parsing or unpacking it",async()=>{
	await assert.rejects(corpusPhpEngine(fileURLToPath(import.meta.url)),{code: "ERR_ASSERTION"});
});
