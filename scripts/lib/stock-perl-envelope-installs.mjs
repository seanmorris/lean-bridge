/** @file Requalify actual full Recursive public calls and both exact CPAN install chains, never compiler-only evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkStockPerlEnvelopeOutcomes} from "./stock-perl-envelope-program.mjs";
import {perlEnvelopeContracts} from "./stock-perl-envelope.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {checkStockPerlCheckedLoaded,stockPerlCheckedInterpreters} from "./stock-perl-checked-program.mjs";
import {checkStockPerlCheckedInventory} from "./stock-perl-checked-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),module="LeanBridge::Recursive";
export const perlEnvelopeObserver="9a51768208d806cd466ef5ad5c9e1d0f32e6a655066e27e978c005f8d44221e7";
/**
 * Pin actual unchanged public programs and their original shared setup.
 *
 * @param route - Ordinary source or original independently reviewed source.
 */
export function perlEnvelopeCallers(route)
{
	const source=readFileSync(new URL("../../tests/fixtures/structured-types/recursive-perl-package.pl",import.meta.url)),boundary=readFileSync(new URL("../../tests/fixtures/candidate-recursive-envelope/boundary.pl",import.meta.url)),contracts=perlEnvelopeContracts();assert.equal(sha256(source),contracts.sources["tests/fixtures/structured-types/recursive-perl-package.pl"]);assert.equal(sha256(boundary),contracts.sources["verifier:boundary.pl"]);assert.ok(Object.hasOwn(contracts.releases,route));const setup=readFileSync(new URL("../../tests/fixtures/structured-types/recursive-perl-fixture.pl",import.meta.url));assert.equal(sha256(setup),contracts.sources["tests/fixtures/structured-types/recursive-perl-fixture.pl"]);return {original: sha256(source),setup: sha256(setup),boundary: sha256(boundary),observer: perlEnvelopeObserver};
}
/**
 * Check all four actual interpreters, both delivery modes, every raw trace/inventory and both relocated public programs.
 *
 * @param receipt - Actual source-free stock installation receipt.
 * @param opened - Independently authenticated exact full package pair.
 * @param product - Original or repaired immutable compiler source.
 * @param route - Ordinary or original independently reviewed author.
 */
export function checkStockPerlEnvelopeReceipt(receipt,opened,product,route)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));const pin=perlEnvelopeContracts().releases[route],callers=perlEnvelopeCallers(route);assert.deepEqual({...receipt,executions: undefined},{schemaVersion: 1,product,route,scope: "independent-cpan-recursive-envelope-installations",image: perlOwnerAppImage,opened: hash(opened),receipt: pin.receipt,callers,executions: undefined});assert.deepEqual(receipt.executions.map(v=>v.abi),perlProofConfigs);const packages=Object.entries(opened.roles).map(([role,v])=>({target: "cpan",ecosystem: "cpan",profile: "native-library-v1",role,name: v.manifest.distribution,version: v.manifest.version,runtimeIdentity: pin.nativeRuntime,runtimeDelivery: role==="component"?"dependency":"provided",requires: role==="component"?[{ecosystem: "cpan",name: opened.roles.runtime.manifest.distribution,version: opened.roles.runtime.manifest.version}]:[],artifacts: [pin.archives[role]]}));for(const [i,e] of receipt.executions.entries())
	{
		const abi=perlProofConfigs[i];assert.deepEqual([e.route,e.abi,e.expected,e.tools],[route,abi,pin.receipt,cpanResolverToolPins]);assert.deepEqual([e.client.route,e.client.component,e.client.runtime,e.client.installs.map(r=>r.mode),e.resolutions.length,e.traces.length],[route,pin.archives.component.sha256,pin.archives.runtime.sha256,perlProofModes,2,2]);for(const [j,row] of e.client.installs.entries())
		{
			const mode=perlProofModes[j],trace=e.traces[j],files=trace["installed-files"];assert.deepEqual(Object.keys(trace).sort(),["component-install","component-trace","installed-files","runtime-install","runtime-trace"]);assert.deepEqual([row.configuration,row.mode,row.caller,row.setup,row.probe,row.observer,row.interpreter.configuration,row.interpreter.executableSha256],[abi,mode,callers.original,callers.setup,callers.boundary,callers.observer,abi,stockPerlCheckedInterpreters[i]]);assertCheckedRecordPerlIdentity(abi,row.interpreter.identity);assert.equal(row.files,hash(files));assert.equal(row.resolution,hash(e.resolutions[j]));checkCpanResolution(e.resolutions[j],packages,module,cpanResolverToolPins);for(const entry of Object.values(files))
			{assert.ok(Number.isSafeInteger(entry.bytes)&&entry.bytes>=0);assert.match(entry.sha256,/^[a-f0-9]{64}$/u);if(entry.bytes===0)assert.equal(entry.sha256,sha256(Buffer.alloc(0)));}assert.deepEqual(row.cold,row.relocated);assert.equal(row.checks,checkStockPerlEnvelopeOutcomes(row.cold,abi));assert.equal(row.providers,hash(row.cold.map(v=>v.loaded)));const command=row.cold[0].loaded.executable.path;assert.ok(command.endsWith("/"+abi+"/bin/perl"));for(const v of row.cold)checkStockPerlCheckedLoaded(v.loaded,{files,command,interpreter: row.interpreter,module});for(const [role,name]of [["api","LeanBridge/Recursive.pm"],["runtime","LeanBridge/Runtime.pm"]])assert.equal(row.cold[1].outcome[role],row.cold[1].loaded.modules[name].path.slice("lib/perl5/".length));for(const role of ["component","runtime"])
			{
				const installation=trace[role+"-install"],t=trace[role+"-trace"];checkProofPerlTrace({manifest: opened.roles[role].manifest,installation,trace: t,files,identity: row.interpreter.identity,mode});assert.deepEqual(row.traces[role],{archive: pin.archives[role].sha256,receipt: hash(installation),trace: hash(t),operation: mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only"});
			}assert.deepEqual(trace["component-install"].abi,trace["runtime-install"].abi);checkStockPerlCheckedInventory(files,trace,opened);
		}
	}return receipt;
}
