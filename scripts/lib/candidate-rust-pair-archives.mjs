/** @file Authenticate the two component identities, the shared Cargo provider and the installed field positions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {openRustHostCrate} from "./candidate-rust-worker-crate.mjs";
/**
 * Hash an observation from the paired Rust applications.
 *
 * @param v - Value to encode in canonical form.
 */
export const pairHash=v=>sha256(canonicalJson(v));
export const pairRoutes=["ordinary","reviewed","peer"];
const runtime="lean-bridge-task-runtime",one=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Identify the public Gauge and Inspector operations.
 *
 * @param ir - Public binding IR for this author route.
 */
export function rustPairSites(ir)
{
	const record="lean:Gauge.Pair",box="host:meter.Box",named=id=>({kind: "named",id});
	assert.equal(ir.schemaVersion,4);const get=(xs,id)=>one(xs.filter(v=>v.id===id));
	const pair=get(ir.types,record),member=get(ir.types,box);
	assert.deepEqual([pair.kind,pair.representation,pair.aggregate.ownership,pair.fields.map(f=>f.name)],["record","owned","lease",["lead","sample","sequence","spare"]]);
	assert.deepEqual([member.kind,member.representation,member.host.targets],["resource","identity",["rust"]]);
	for(const n of [0,3])assert.deepEqual([pair.fields[n].type,pair.fields[n].mutability],[named(box),"immutable"]);
	const flip=get(ir.declarations,"lean:Gauge.flip");assert.equal(flip.source.declaration,"Gauge.flip");
	assert.deepEqual([flip.parameters.map(p=>[p.type,p.ownership]),flip.result.type,flip.result.ownership],[[[named(record),"borrow"]],named(record),"lease"]);
	return {record,fields: ["lead","spare"],member: box,operation: flip.id,position: "field"};
}
/**
 * Authenticate the paired crates and their original binding evidence.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inputs - Pinned source files and tool inputs.
 * @param irBytes - Original public binding bytes.
 * @param evBytes - Original host export evidence bytes.
 */
export async function openRustPairHandoff(dir,route,inputs,irBytes,evBytes)
{
	assert.ok(pairRoutes.includes(route));const peer=route==="peer",name=peer?"inspector":"workshop";
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	assert.deepEqual([result.profiles,result.archives],[["native-rust-host-v1"],2]);
	const {facts,files,ir,ev}=openRustHostCrate(await readFile(join(dir,"archives",name+"-1.0.0.crate")),receipt,name,false);
	assert.deepEqual(files.get("lean-bridge/binding-ir.json"),irBytes);assert.deepEqual(files.get("lean-bridge/elaboration.json"),evBytes);
	assert.equal(facts.source,peer?inputs.peer.tree:inputs.history.default[route].tree);
	assert.equal(ev.reviewedSourceSha256,route==="reviewed"?inputs.reviewedInput:null);
	let contract=null;
	if(!peer)contract=rustPairSites(ir);
	else assert.ok(ir.declarations.some(d=>d.source.declaration==="Inspector.increment"));
	return {...facts,receipt: result.receiptSha256,contract,publicApi: sha256(files.get("src/lib.rs"))};
}
/**
 * Verify public dependency resolution, not just matching filenames in the staging directory.
 *
 * @param lock - Cargo lockfile from the installed application.
 * @param metadata - Recorded package resolution metadata.
 * @param workshop - Primary application package.
 * @param peer - Independent peer package.
 */
export function rustPairRegistry(lock,metadata,workshop,peer)
{
	const pkg=n=>one(metadata.packages.filter(p=>p.name===n)),node=n=>one(metadata.resolve.nodes.filter(p=>p.id===pkg(n).id));
	assert.equal(metadata.resolve.root,pkg("host-consumer").id);
	assert.deepEqual(node("host-consumer").deps.map(d=>d.pkg).sort(),["inspector","workshop"].map(n=>pkg(n).id).sort());
	assert.deepEqual(node(runtime).features,["host-objects"]);
	assert.deepEqual(workshop.runtime,peer.runtime);assert.equal(workshop.support,peer.support);
	assert.equal(pkg(runtime).version,"1.0.0-r"+workshop.support);
	const deps=rustLockPackages(lock.toString()).filter(p=>p.source);
	assert.equal(new Set(deps.map(p=>p.name+"@"+p.version)).size,deps.length);
	const coord=p=>p.name+"@"+p.version;
	assert.deepEqual(metadata.packages.filter(p=>p.id!==metadata.resolve.root).map(coord).sort(),deps.map(coord).sort());
	assert.deepEqual(metadata.packages.filter(p=>!p.source).map(p=>p.name),["host-consumer"]);
	assert.ok(metadata.packages.filter(p=>p.source).every(p=>p.source==="registry+https://github.com/rust-lang/crates.io-index"));
	for(const d of deps)
	{assert.equal(d.source,"registry+https://github.com/rust-lang/crates.io-index");assert.match(d.checksum,/^[0-9a-f]{64}$/u);}
	for(const [n,asset] of [["workshop",workshop.component],["inspector",peer.component],[runtime,workshop.runtime]])
	{
		const entry=one(deps.filter(p=>p.name===n));assert.deepEqual([entry.version,entry.checksum],[pkg(n).version,asset.sha256]);
		if(n!==runtime)assert.equal(one(node(n).deps.filter(d=>d.pkg===pkg(runtime).id)).pkg,pkg(runtime).id);
	}
	return {provider: pkg(runtime).version,lock: sha256(lock),registry: pairHash(deps)};
}
