/** @file Reopen complete native-perl-host-v1 Gauge/Inspector distributions and regenerate their actual public payload. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {inspectPerlPairHandoff,perlPairSites} from "./candidate-perl-pair-archives.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlPairAuthority="6f6016a6960ef4bce2ea079a125fa5aec91d6dba7c455bbb66533b3e47d7987a";
export const perlPairContractsHash="2dd793f86d734382c59f8c22ea797613a36ba742b384e28cf07414e87d6929f7";
/** Read complete original source, dependency, compiled-interface and archive identities derived from authenticated builds. */
export function perlPairContracts()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-pair/contracts.json",import.meta.url)),c=JSON.parse(raw);assert.equal(sha256(raw),perlPairContractsHash);assert.equal(raw.toString(),canonicalJson(c));assert.equal(c.authority,perlPairAuthority);return c;
}
/**
 * Read real compiled binding/elaboration/native contract metadata from the exact component archive.
 *
 * @param handoff - Actual complete package handoff.
 * @param receipt - Actual package-set receipt from the compiler or original authenticated handoff.
 * @param route - Original Gauge author or Inspector peer.
 */
export async function readStockPerlPairComponent(handoff,receipt,route)
{
	const c=perlPairContracts(),fact=c.facts[route];assert.ok(fact);let component;for(const p of receipt.packages)if(p.role==="component")await verifiedPerlDistribution(handoff,p,fact.packs.component.module,files=>{
		component={binding: JSON.parse(files.get("binding-manifest.json")),api: JSON.parse(files.get("binding-ir.json")),evidence: JSON.parse(files.get("elaboration.json")),hostImports: JSON.parse(files.get("host-imports.json")),review: files.has("reviewed-api.json")?JSON.parse(files.get("reviewed-api.json")):null};
	});assert.ok(component);return component;
}
/**
 * Check full actual compiler files against the independently authenticated original, not an inferred scalar model.
 *
 * @param data - Actual configuration, receipt, public API, compiler evidence and archived native binding metadata.
 * @param route - Original Gauge author or separate Inspector.
 */
export function checkStockPerlPairData(data,route)
{
	const c=perlPairContracts(),pin=c.metadata[route],fact=c.facts[route];assert.ok(pin&&fact);const {configuration,receipt,api,evidence,component}=data;assert.equal(hash({configuration,receipt,api,evidence,component}),pin.data);for(const [key,value]of Object.entries({configuration,receipt,api,evidence,component}))assert.equal(hash(value),pin[key]);assert.deepEqual([component.api,component.evidence],[api,evidence]);assert.deepEqual(perlPairSites(api,route==="peer"),fact.sites);assert.equal(hostPublicHash(api),fact.binding);assert.deepEqual([evidence.sourceTreeSha256,evidence.configurationSha256,evidence.hostImportsSourceSha256,evidence.reviewedSourceSha256,evidence.lake.snapshotSha256,evidence.lake.resolutionSha256,evidence.lake.resolution.snapshotSha256],[fact.tree,pin.configuration,c.sourceFiles["tests/fixtures/perl-host-project/lean-bridge.hosts.json"],route==="reviewed-ir"?c.sourceFiles["verifier:Gauge.binding-ir.json"]:null,pin.snapshot,pin.resolution,pin.snapshot]);assert.equal(hash(evidence.lake.resolution),pin.resolution);assert.deepEqual([component.binding.profile,component.binding.component,component.binding.bindingIrSha256,component.binding.elaborationSha256],["native-perl-host-v1",api.component,fact.binding,pin.evidence]);return pin;
}
/**
 * Authenticate the complete namespace, native ELF payloads, sealed-loader template and every original prebuilt Perl ABI.
 *
 * @param handoff - Actual exact archives and public compiler metadata.
 * @param data - Complete actual compiler/archive metadata.
 * @param route - Original Gauge author or separate Inspector.
 */
export async function openStockPerlPair(handoff,data,route)
{
	checkStockPerlPairData(data,route);const c=perlPairContracts(),get=path=>{assert.equal(path,"src/backends/perl/Build.pm");const raw=readFileSync(new URL("../../"+path,import.meta.url));assert.equal(sha256(raw),c.sourceFiles[path]);return raw;},load=path=>import(new URL("../../"+path,import.meta.url)),pack=await inspectPerlPairHandoff(handoff,route,load,get);assert.deepEqual(pack.fact,c.facts[route]);const read=async file=>{const raw=await readFile(join(handoff,file)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};assert.deepEqual(await read("package-set-receipt.json"),data.receipt);assert.deepEqual(await read("binding-ir.json"),data.api);assert.deepEqual(await read("host-export-evidence.json"),data.evidence);const roles={};for(const p of data.receipt.packages)
	{
		const opened=await verifiedPerlDistribution(handoff,p,c.facts[route].packs.component.module,files=>{
			for(const [name,bytes]of files)if(name.endsWith(".so"))validateNativeElf(bytes);
			roles[p.role]={manifest: pack.manifests[p.role],files: Object.fromEntries([...files].map(([name,b])=>[name,{bytes: b.length,sha256: sha256(b)}]))};
		});assert.deepEqual(opened.manifest,roles[p.role].manifest);
	}assert.deepEqual(await readStockPerlPairComponent(handoff,data.receipt,route),data.component);return {fact: pack.fact,roles};
}
