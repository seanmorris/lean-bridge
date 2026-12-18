/** @file Require normal Cargo resolution of Gauge and Inspector through one synchronous ownership runtime. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
export const rustPairManifest='[package]\nname="host-consumer"\nversion="1.0.0"\nedition="2021"\n[features]\nworker=[]\n[dependencies]\n"workshop"="=1.0.0"\ninspector="=1.0.0"\n[profile.dev]\ndebug=0\nincremental=false\n';
export const rustPairWrongOwner='\nworkshop::bind_objects!(Other{Box=Meter});\nfn wrong(b:&Binding<App>,p:&Pair<Other>){let _=b.flip(p);}\n';
/**
 * Inspect actual locked Cargo metadata, including each component's automatic provider edge.
 *
 * @param metadata - Actual offline Cargo metadata.
 * @param lock - Actual generated Cargo.lock bytes.
 * @param packages - Three verified package records: two applications and their one shared runtime.
 */
export function checkStockRustPairGraph(metadata,lock,packages)
{
	assert.equal(packages.length,3);const one=xs=>{assert.equal(xs.length,1);return xs[0];},pkg=n=>one(metadata.packages.filter(p=>p.name===n)),node=n=>one(metadata.resolve.nodes.filter(v=>v.id===pkg(n).id)),runtime="lean-bridge-task-runtime",provider=one(packages.filter(p=>p.role==="runtime"));assert.equal(metadata.resolve.root,pkg("host-consumer").id);assert.deepEqual(pkg("host-consumer").dependencies.map(p=>p.name).sort(),["inspector","workshop"]);assert.deepEqual(node("host-consumer").deps.map(d=>d.pkg).sort(),[pkg("inspector").id,pkg("workshop").id].sort());const children={};for(const name of ["workshop","inspector"])
	{children[name]=node(name).deps.map(n=>one(metadata.packages.filter(p=>p.id===n.pkg)).name).sort();assert.deepEqual(children[name],[runtime,"num-bigint","sha2"]);}
	assert.deepEqual([node(runtime).features,node(runtime).deps],[["host-objects"],[]]);assert.equal(pkg(runtime).version,provider.version);assert.ok(!metadata.packages.some(p=>["async-io","futures-core","polling"].includes(p.name)));const resolved=rustLockPackages(lock.toString()).filter(p=>p.source),registry="registry+https://github.com/rust-lang/crates.io-index";assert.equal(new Set(resolved.map(p=>p.name+"@"+p.version)).size,resolved.length);assert.deepEqual(metadata.packages.filter(p=>!p.source).map(p=>p.name),["host-consumer"]);assert.deepEqual(metadata.packages.filter(p=>p.source).map(p=>p.name+"@"+p.version).sort(),resolved.map(p=>p.name+"@"+p.version).sort());for(const p of resolved)
	{assert.equal(p.source,registry);assert.equal(pkg(p.name).source,registry);assert.equal(pkg(p.name).version,p.version);assert.match(p.checksum,/^[a-f0-9]{64}$/u);}
	for(const p of packages)
	{const selected=one(resolved.filter(n=>n.name===p.name));assert.deepEqual([selected.version,selected.checksum],[p.version,p.artifacts[0].sha256]);}
	return {direct: ["inspector","workshop"],children,provider: {name: runtime,version: provider.version,features: ["host-objects"],dependencies: []},resolved,summary: {provider: provider.version,lock: sha256(lock),registry: sha256(canonicalJson(resolved))}};
}
