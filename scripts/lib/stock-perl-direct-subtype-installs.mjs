/** @file Requalify actual full StructuralSubtypes public calls and both exact CPAN install chains, never callback or compiler-only evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {adaptSubtypeCaller,checkSubtypePair} from "./candidate-direct-subtype.mjs";
import {perlDirectSubtypeContracts} from "./stock-perl-direct-subtype.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {checkStockPerlCheckedLoaded,stockPerlCheckedInterpreters} from "./stock-perl-checked-program.mjs";
import {checkStockPerlCheckedInventory} from "./stock-perl-checked-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),module="LeanBridge::StructuralSubtypes";
export const perlDirectSubtypeObserver="9a51768208d806cd466ef5ad5c9e1d0f32e6a655066e27e978c005f8d44221e7";
/**
 * Pin actual unchanged public programs, preserving only the original reviewed parameter-label adaptation.
 *
 * @param route - Ordinary source or original independently reviewed source.
 */
export function perlDirectSubtypeCallers(route)
{
	const source=readFileSync(new URL("../../tests/fixtures/structural-subtype-consumers/perl.pl",import.meta.url)),boundary=readFileSync(new URL("../../tests/fixtures/candidate-direct-subtype/boundary.pl",import.meta.url)),contracts=perlDirectSubtypeContracts();assert.equal(sha256(source),contracts.sources["tests/fixtures/structural-subtype-consumers/perl.pl"]);assert.equal(sha256(boundary),contracts.sources["verifier:boundary.pl"]);return {original: sha256(adaptSubtypeCaller(source,route)),boundary: sha256(adaptSubtypeCaller(boundary,route)),observer: perlDirectSubtypeObserver};
}
/**
 * Check all four actual interpreters, both delivery modes, every raw trace/inventory and both relocated public programs.
 *
 * @param receipt - Actual source-free stock installation receipt.
 * @param opened - Independently authenticated exact full package pair.
 * @param product - Original or repaired immutable compiler source.
 * @param route - Ordinary or original independently reviewed author.
 */
export function checkStockPerlDirectSubtypeReceipt(receipt,opened,product,route)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));const pin=perlDirectSubtypeContracts().releases[route],callers=perlDirectSubtypeCallers(route);assert.deepEqual({...receipt,executions: undefined},{schemaVersion: 1,product,route,scope: "independent-cpan-direct-subtype-installations",image: perlOwnerAppImage,opened: hash(opened),receipt: pin.receipt,callers,executions: undefined});assert.deepEqual(receipt.executions.map(v=>v.abi),perlProofConfigs);const packages=Object.entries(opened.roles).map(([role,v])=>({target: "cpan",ecosystem: "cpan",profile: "native-library-v1",role,name: v.manifest.distribution,version: v.manifest.version,runtimeIdentity: pin.nativeRuntime,runtimeDelivery: role==="component"?"dependency":"provided",requires: role==="component"?[{ecosystem: "cpan",name: opened.roles.runtime.manifest.distribution,version: opened.roles.runtime.manifest.version}]:[],artifacts: [pin.archives[role]]}));for(const [i,e] of receipt.executions.entries())
	{
		const abi=perlProofConfigs[i];assert.deepEqual([e.route,e.abi,e.expected,e.tools],[route,abi,pin.receipt,cpanResolverToolPins]);assert.deepEqual([e.client.route,e.client.component,e.client.runtime,e.client.installs.map(r=>r.mode),e.resolutions.length,e.traces.length],[route,pin.archives.component.sha256,pin.archives.runtime.sha256,perlProofModes,2,2]);for(const [j,row] of e.client.installs.entries())
		{
			const mode=perlProofModes[j],trace=e.traces[j],files=trace["installed-files"];assert.deepEqual(Object.keys(trace).sort(),["component-install","component-trace","installed-files","runtime-install","runtime-trace"]);assert.deepEqual([row.configuration,row.mode,row.caller,row.probe,row.observer,row.interpreter.configuration,row.interpreter.executableSha256],[abi,mode,callers.original,callers.boundary,callers.observer,abi,stockPerlCheckedInterpreters[i]]);assertCheckedRecordPerlIdentity(abi,row.interpreter.identity);assert.equal(row.files,hash(files));assert.equal(row.resolution,hash(e.resolutions[j]));checkCpanResolution(e.resolutions[j],packages,module,cpanResolverToolPins);for(const entry of Object.values(files))
			{assert.ok(Number.isSafeInteger(entry.bytes)&&entry.bytes>=0);assert.match(entry.sha256,/^[a-f0-9]{64}$/u);if(entry.bytes===0)assert.equal(entry.sha256,sha256(Buffer.alloc(0)));}assert.deepEqual(row.cold,row.relocated);assert.equal(row.checks,checkSubtypePair(row.cold.map((v,k)=>[v.stdout,row.relocated[k].stdout])));assert.equal(row.providers,hash(row.cold.map(v=>v.loaded)));const command=row.cold[0].loaded.executable.path;assert.ok(command.endsWith("/"+abi+"/bin/perl"));for(const v of row.cold)checkStockPerlCheckedLoaded(v.loaded,{files,command,interpreter: row.interpreter,module});for(const role of ["component","runtime"])
			{
				const installation=trace[role+"-install"],t=trace[role+"-trace"];checkProofPerlTrace({manifest: opened.roles[role].manifest,installation,trace: t,files,identity: row.interpreter.identity,mode});assert.deepEqual(row.traces[role],{archive: pin.archives[role].sha256,receipt: hash(installation),trace: hash(t),operation: mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only"});
			}assert.deepEqual(trace["component-install"].abi,trace["runtime-install"].abi);checkStockPerlCheckedInventory(files,trace,opened);
		}
	}return receipt;
}
