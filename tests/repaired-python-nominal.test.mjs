/** @file Python's remaining nominal input cases must preserve the full independent nineteen-base API. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {nominalPrimitiveSubtypeReview,nominalPrimitiveSubtypeFields} from "./helpers/nominal-primitive-subtype-fixture.mjs";
import {nominalPrimitiveSubtypePythonConfiguration} from "./helpers/nominal-primitive-subtype-python-fixture.mjs";
import {pythonNominalOriginal,pythonNominalOriginalHash} from "../scripts/lib/python-nominal-original.mjs";
import {pythonNominalPins,pythonNominalReview,pythonNominalReviewHash} from "../scripts/lib/python-nominal-contract.mjs";
test("the Python authority is the complete original two-author/two-mode nominal release, not a host-object fixture",()=>{
	const r=pythonNominalOriginal();assert.equal(r.hosted.runId,47818393102);assert.equal(r.hosted.job.id,146626324478);assert.equal(r.hosted.artifact.id,16059798258);assert.equal(sha256(canonicalJson(r)),pythonNominalOriginalHash);assert.equal(r.routes.length,4);for(const row of r.routes)
	{assert.deepEqual(row.minors,["3.11","3.12"]);assert.equal(row.executions,4);assert.equal(row.dispatchObserved,false);if(row.mode==="full")
		{assert.deepEqual(row.counts,{checks: 1225,rejections: 283,rounds: 256,snapshotControls: 9,wordBits: 64});assert.equal(row.receiptSha256,pythonNominalPins[row.route].receipt);assert.equal(row.handoff.archiveSha256,pythonNominalPins[row.route].archive.sha256);}else assert.equal(row.counts.rejections,0);}
});
test("the independently restored original review covers nineteen primitives and all fourteen full-API exports",()=>{
	const r=pythonNominalReview();assert.equal(sha256(canonicalJson(r)),pythonNominalReviewHash);assert.deepEqual(r,nominalPrimitiveSubtypeReview(false));assert.equal(r.declarations.length,14);assert.equal(nominalPrimitiveSubtypeFields.length,19);assert.equal(reviewedContractDifference(r,nominalPrimitiveSubtypeReview(false)),null);assert.notEqual(reviewedContractDifference(r,nominalPrimitiveSubtypeReview(true)),null);const packet=r.types.find(t=>t.name==="Packet");assert.deepEqual(packet.fields.map(f=>f.type.name),[...nominalPrimitiveSubtypeFields.map(f=>f.primitive),"nat"]);assert.deepEqual(packet.source.extensions["lean-lang.org/nominal-refinements"],{kind: "record",fields: [...nominalPrimitiveSubtypeFields.map(()=>null),{kind: "fin",bound: "3"}]});
});
test("ordinary and independent reviewed full APIs keep distinct original source trees and constructor choices",()=>{
	const review=pythonNominalReview();for(const route of ["ordinary","reviewed"])assert.equal(sha256(canonicalJson(nominalPrimitiveSubtypePythonConfiguration(route,"full"))),pythonNominalPins[route].config);assert.notEqual(pythonNominalPins.ordinary.tree,pythonNominalPins.reviewed.tree);assert.notEqual(pythonNominalPins.ordinary.model,pythonNominalPins.reviewed.model);const tree=name=>review.declarations.find(d=>d.name===name).source.extensions["lean-lang.org/refinements"].parameters[0];for(const suffix of ["A","B"])
	{assert.deepEqual(tree("echo"+suffix).fields.map(f=>f.refinement.kind),[...nominalPrimitiveSubtypeFields.map(()=>"subtype"),"fin"]);assert.deepEqual(tree("echo"+suffix).fields.slice(0,19).map(f=>f.refinement.constructor),nominalPrimitiveSubtypeFields.map(f=>"NominalPrimitiveSubtypes."+f.constructor+suffix));}
});
test("the nineteen-base independent contract refuses lost nominal identity, field order or per-use constructor selection",()=>{
	const good=pythonNominalReview(),mutations=[r=>{r.types.find(t=>t.name==="Packet").fields.reverse();},r=>{r.types.find(t=>t.name==="PacketAlias").target.id="lean:NominalPrimitiveSubtypes.RawPacket";},r=>{r.declarations.find(d=>d.name==="echoA").source.extensions["lean-lang.org/refinements"].parameters[0].fields[1].refinement.constructor="NominalPrimitiveSubtypes.boolB";},r=>{r.declarations=r.declarations.filter(d=>d.name!=="refuseUnit");}];for(const mutate of mutations)
	{const bad=structuredClone(good);mutate(bad);assert.notEqual(reviewedContractDifference(good,bad),null);}
});
test("the unchanged source-free public caller remains independently frozen",()=>{
	const raw=readFileSync(new URL("./fixtures/nominal-primitive-subtype-consumers/python.py",import.meta.url));assert.equal(sha256(raw),"70549c817badd62a4945676c0cc042112d63c5c2eb4f0c719e749e0515ff204b");assert.match(raw.toString(),/import lean_nominalprimitivesubtypes as installed/u);assert.doesNotMatch(raw.toString(),/\bctypes\b|\bsubprocess\b|\bCDLL\b/u);
});
