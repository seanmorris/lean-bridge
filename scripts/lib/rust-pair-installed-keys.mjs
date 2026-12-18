/** @file Require complete Gauge/Inspector builds and real named Cargo field/lifetime executions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {rustPairOriginal} from "./rust-pair-original.mjs";
import {rustPairSpec} from "./candidate-rust-pair-replay.mjs";
import {rustPairReceiptHash} from "./candidate-rust-pair-verification.mjs";
import {pairRoutes} from "./candidate-rust-pair-archives.mjs";
import {rustPairBuildPins,repairedRustPairSources,checkRustPairCapture,checkRustPairRefusal} from "./repaired-rust-pair.mjs";
import {checkStockRustPair,compareStockRustPair} from "./stock-rust-pair.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
export const rustPairInstalledScope="independent-installed-rust-host-record-fields";
export const repairedRustPairProducer={verifier: "09f12981ac1c91595fbe31a3ef06290a32af9a95",run: 49247569199,job: 151509227966};
export const repairedRustPairProvenance={"comparison": "b935a4ed772090d9c1f914231f52a83d4303a6d244862307ef5832674154b542","hosted": {"attempt": 1,"job": 151509227966,"run": 49247569199},"kind": "authenticated-repaired-producer","log": "d303d758cb8ae4e141e9950e6c43ee105c4e381f4defbf28552580bcaca461d8","uploads": {"ordinary": {"bytes": 52773049,"digest": "sha256:6e6d45331b671fc8d671198381641a12125bce9570e53fc1b97cb275204dbf86","id": 16732671087},"peer": {"bytes": 52705341,"digest": "sha256:80b5e6797585bab7c653243afdea68a850c24784ae258b147dbd217b524094ad","id": 16732990811},"reviewed": {"bytes": 52774238,"digest": "sha256:27299ce9770b03d88cc381e42e93611a78488c343e52aaa41b0901e6f2189c75","id": 16732886070}}};
export const rustPairOpenedPins={ordinary: "f43d5332dbe6a809a607a04aec0b8f93c0c7b0decaf61ce4eb452b15ad767133",reviewed: "440aaabc6078d3424101fde5f01573c9d75ef21e5eb3b80fb5b4d917d0f7d560",peer: "3b7bcd6f1fdda443ac7763549d2b503250d9020cf0a3bce6adb14b816dc612b9"};
/**
 * Historical controls validate the new receiver without counting repaired matrix cells.
 *
 * @param r - Actual authenticated handoffs, complete inventories and stock Cargo executions.
 */
export function checkRustPairControl(r)
{
	const old=rustPairOriginal();keys(r,["schemaVersion","scope","product","verifier","sources","provenance","registry","records","stock"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rustPairInstalledScope,corpusCandidate,rustPairSpec.verifier]);assert.deepEqual(r.sources,old.records.comparison.inputs.sources);assert.equal(hash(r.registry),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: rustPairReceiptHash,hosted: old.hosted,log: old.log,comparison: old.comparison,upload: old.upload});keys(r.records,pairRoutes);keys(r.stock,["ordinary","reviewed"]);
	for(const route of pairRoutes)
	{
		const row=r.records[route],pin=rustPairBuildPins[route];keys(row,["data","opened"]);keys(row.data,["receipt","ir","elaboration"]);keys(row.opened,["facts","files"]);assert.deepEqual([hash(row.data.receipt),hash(row.data.ir),hash(row.data.elaboration),hash(row.opened)],[pin.receipt,pin.ir,pin.elaboration,rustPairOpenedPins[route]]);
	}
	for(const route of ["ordinary","reviewed"])checkStockRustPair(r.stock[route],r.records[route].opened,r.records.peer.opened,route);return r;
}
/**
 * Require all six real builds, a real fresh-snapshot rejection and both source-free named Cargo applications.
 *
 * @param control - Independently executed historical stock acceptance.
 * @param r - Complete repaired compiler and stock acceptance.
 * @param occupied - Already credited installed matrix cases.
 */
export function rustPairInstalledCases(control,r,occupied)
{
	checkRustPairControl(control);const p=repairedRustPairProducer;keys(r,["schemaVersion","scope","product","verifier","sources","provenance","registry","records","stock"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rustPairInstalledScope,product,p.verifier]);assert.equal(hash(r.sources),repairedRustPairSources);assert.deepEqual(r.provenance,repairedRustPairProvenance);assert.deepEqual(r.registry,control.registry);keys(r.records,pairRoutes);keys(r.stock,["ordinary","reviewed"]);const roots=new Set(),groups={};
	for(const route of pairRoutes)
	{
		const row=r.records[route],{data,opened,group,trials,refusal}=row;keys(row,["data","opened","group","trials",...route==="reviewed"?["refusal"]:[]]);assert.equal(trials.length,2);assert.deepEqual(trials.map(t=>[t.capture.route,t.capture.pass]),["first","second"].map(pass=>[route,pass]));assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);for(const t of trials)
		{keys(t,["data","capture"]);keys(t.data,["configuration","manifest","receipt","ir","elaboration"]);checkRustPairCapture(t.capture,t.data,roots);}
		if(route==="reviewed")checkRustPairRefusal(refusal,roots);assert.deepEqual(group,{product,verifier: p.verifier,route,sources: r.sources,registry: hash(r.registry),trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)})),...refusal?{refusal: hash(refusal)}:{}});groups[route]=hash(group);assert.deepEqual(opened,control.records[route].opened);assert.equal(hash(opened),rustPairOpenedPins[route]);
	}
	assert.equal(roots.size,14);assert.equal(hash(groups),r.provenance.comparison);const cases=[];for(const route of ["ordinary","reviewed"])
	{
		checkStockRustPair(r.stock[route],r.records[route].opened,r.records.peer.opened,route);compareStockRustPair(control.stock[route],r.stock[route]);const key="rust/host-object/"+(route==="ordinary"?"ordinary-source":"reviewed-ir")+"/field";assert.ok(!occupied.has(key),"already counted: "+key);cases.push(key);
	}return cases;
}
/**
 * Admit only the two actually completed stock acceptance receipts.
 *
 * @param control - Canonical authenticated historical stock receipt bytes.
 * @param raw - Canonical repaired compiler and stock receipt bytes.
 * @param occupied - Already credited installed matrix cases.
 */
export function installedStockRustPairCases(control,raw,occupied)
{
	assert.equal(sha256(control),"a90702ca6e42487da4202be5881e8aaf8309ad6d03f77a0184a8d2fed413df8a");assert.equal(sha256(raw),"85bbd2f5da61421ce0a06214255d448514c54f4eff19249c20afb2c69365bae9");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return rustPairInstalledCases(c,r,occupied);
}
