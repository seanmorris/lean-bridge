/** @file Reopen complete synchronous Perl Dials archives, native bindings and independently reviewed leased-iterator APIs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {dialsSites,checkDialsTicket,perlDialsReviewSha} from "./candidate-dials.mjs";
import {inspectPerlCursorHandoff} from "./candidate-perl-cursor-archives.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {perlCursorAuthority} from "./perl-cursor-original.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlCursorContractsHash="c662fb69dc0d28266e177c25cfe978e3d5f3e387b8cdc3e10c33078cdb1f0903";
/** Read full original source, compiled interface, dependency and archive identities extracted from authenticated build sets. */
export function perlCursorContracts()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-immediate/contracts.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),perlCursorContractsHash);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.authority,perlCursorAuthority);return v;
}
/**
 * Read actual archived native binding and full compiler metadata without inventing a copied-value model.
 *
 * @param handoff - Actual complete component/runtime package handoff.
 * @param receipt - Verified actual package-set receipt.
 */
export async function readStockPerlCursorComponent(handoff,receipt)
{
	let component;for(const p of receipt.packages)if(p.role==="component")await verifiedPerlDistribution(handoff,p,"LeanBridge::Dials",files=>{
		component={binding: JSON.parse(files.get("binding-manifest.json")),api: JSON.parse(files.get("binding-ir.json")),evidence: JSON.parse(files.get("elaboration.json"))};
	});assert.ok(component);return component;
}
/**
 * Compare every complete compiler file with the original independently accepted author contract.
 *
 * @param data - Actual configuration, package receipt, public API, elaboration and native binding metadata.
 * @param route - Ordinary source or independently reviewed author.
 */
export function checkStockPerlCursorData(data,route)
{
	const c=perlCursorContracts(),pin=c.metadata[route],fact=c.facts[route];assert.ok(pin&&fact);const {configuration,receipt,api,evidence,component}=data;assert.equal(hash({configuration,receipt,api,evidence,component}),pin.data);for(const [key,value]of Object.entries({configuration,receipt,api,evidence,component}))assert.equal(hash(value),pin[key]);assert.deepEqual([component.api,component.evidence],[api,evidence]);assert.deepEqual(dialsSites(api,"cpan"),fact.sites);checkDialsTicket(api);assert.equal(hashBindingIr(api),fact.binding);assert.equal(hash(api),perlDialsReviewSha);assert.deepEqual([evidence.sourceTreeSha256,evidence.configurationSha256,evidence.reviewedSourceSha256,evidence.lake.snapshotSha256,evidence.lake.resolution.snapshotSha256,evidence.lake.resolutionSha256],[fact.tree,pin.configuration,route==="reviewed-ir"?perlDialsReviewSha:null,pin.snapshot,pin.snapshot,pin.resolution]);assert.equal(hash(evidence.lake.resolution),pin.resolution);assert.deepEqual([component.binding.profile,component.binding.component,component.binding.bindingIrSha256,component.binding.elaborationSha256],["native-perl-io-v1",api.component,fact.binding,pin.evidence]);assert.ok(component.binding.resourceLedger);return pin;
}
/**
 * Authenticate all closed tar members, actual native libraries, original Perl ABI variants and generated PM/XS payloads.
 *
 * @param handoff - Actual exact package archives and their complete public compiler files.
 * @param data - Actual full compiler/archive metadata.
 * @param route - Original ordinary or independently reviewed author.
 */
export async function openStockPerlCursor(handoff,data,route)
{
	const pin=checkStockPerlCursorData(data,route),c=perlCursorContracts(),load=path=>import(new URL("../../"+path,import.meta.url)),templates={};for(const [key,path,wanted]of [["build","Build.pm","f918100b124156391555ee3d1011fc1ff5c6550b250039255845ef29bde0cf3c"],["header","sync-wire.h","44f48af69b652488d93141699025d83a649828a60b5375e19ac5c8774290493f"]])
	{templates[key]=readFileSync(new URL("../../src/backends/perl/"+path,import.meta.url));assert.equal(sha256(templates[key]),wanted);}const inputs={load,independentReview: data.api,configs: {[route]: data.configuration}},pack=await inspectPerlCursorHandoff(handoff,route,inputs,templates);assert.deepEqual(pack.fact,c.facts[route]);const read=async name=>{const raw=await readFile(join(handoff,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};for(const [name,value]of [["package-set-receipt.json",data.receipt],["binding-ir.json",data.api],["host-export-evidence.json",data.evidence],["lean-bridge.exports.json",data.configuration]])assert.deepEqual(await read(name),value);const roles={};for(const p of data.receipt.packages)await verifiedPerlDistribution(handoff,p,"LeanBridge::Dials",(files,manifest)=>{
		for(const [name,b]of files)if(name.endsWith(".so"))validateNativeElf(b);roles[p.role]={manifest,files: Object.fromEntries([...files].map(([name,b])=>[name,{bytes: b.length,sha256: sha256(b)}]))};if(p.role==="component")assert.deepEqual(manifest.syncIO,data.component.binding);
	});assert.deepEqual(await readStockPerlCursorComponent(handoff,data.receipt),data.component);const opened={fact: pack.fact,roles};assert.equal(hash(opened),pin.opened);return opened;
}
