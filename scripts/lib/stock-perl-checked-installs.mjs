/** @file Requalify every actual CPAN resolver transcript, XS trace, installed byte and in-process provider in the retained replay. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {perlCheckedContracts} from "./perl-checked-contract.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {checkStockPerlCheckedLoaded,stockPerlCheckedSpecs,stockPerlCheckedCallers,stockPerlCheckedInterpreters} from "./stock-perl-checked-program.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Permit only both traced payloads, their receipts and stock cpanm bookkeeping, never an additional adapter.
 *
 * @param files - Complete actual installed-file inventory.
 * @param trace - Both original install receipts and traces.
 * @param opened - Independently opened exact distributions.
 */
export function checkStockPerlCheckedInventory(files,trace,opened)
{
	const expected=new Set(),bases=new Set();for(const role of ["component","runtime"])
	{
		const m=opened.roles[role].manifest,name=m.module.replaceAll("::","/"),suffix=name+"/install-receipt.json",receipts=Object.keys(files).filter(p=>p.endsWith("/"+suffix));assert.equal(receipts.length,1);const base=receipts[0].slice(0,-suffix.length);assert.ok(base.startsWith("lib/perl5/"));bases.add(base);expected.add(receipts[0]);for(const f of trace[role+"-trace"].files)expected.add(base+f.path);expected.add(base+"auto/"+name+"/.packlist");for(const file of ["MYMETA.json","install.json"])expected.add(base+".meta/"+m.distribution+"-"+m.version+"/"+file);
	}assert.equal(bases.size,1);for(const base of bases)expected.add(base+"perllocal.pod");assert.deepEqual(Object.keys(files).sort(),[...expected].sort());
}
/**
 * Authenticate one complete source-free replay; repetitions of ABI/mode/build never increase the mathematical site count.
 *
 * @param receipt - Actual four-ABI, two-mode stock consumer evidence.
 * @param opened - Independently authenticated complete component/runtime archive manifests and inventories.
 * @param product - Original or repaired immutable compiler source.
 * @param kind - Fin or Subtype callback suite.
 * @param route - Ordinary or independently reviewed author.
 */
export function checkStockPerlCheckedReceipt(receipt,opened,product,kind,route)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));const spec=perlCheckedContracts()[kind],pin=spec.releases[route],s=stockPerlCheckedSpecs[kind],callers={original: spec.callers.perl,boundary: stockPerlCheckedCallers[kind],observer: stockPerlCheckedCallers.observer};assert.deepEqual({...receipt,executions: undefined},{schemaVersion: 1,product,kind,route,scope: "independent-cpan-checked-installations",image: perlOwnerAppImage,opened: hash(opened),receipt: pin.receipt,callers,executions: undefined});assert.deepEqual(receipt.executions.map(v=>v.abi),perlProofConfigs);const packages=Object.entries(pin.original.packages).map(([role,p])=>({target: "cpan",ecosystem: "cpan",profile: "native-library-v1",role,name: p.name,version: p.version,runtimeIdentity: p.runtime,runtimeDelivery: role==="component"?"dependency":"provided",requires: p.requires,artifacts: [p.archive]}));
	for(const [i,e] of receipt.executions.entries())
	{
		const abi=perlProofConfigs[i];assert.deepEqual([e.kind,e.abi,e.expected,e.tools],[kind,abi,pin.receipt,cpanResolverToolPins]);assert.deepEqual([e.client.component,e.client.runtime,e.client.installs.map(r=>r.mode),e.resolutions.length,e.traces.length],[pin.original.packages.component.archive.sha256,pin.original.packages.runtime.archive.sha256,perlProofModes,2,2]);for(const [j,row] of e.client.installs.entries())
		{
			const mode=perlProofModes[j],trace=e.traces[j],files=trace["installed-files"];assert.deepEqual(Object.keys(trace).sort(),["component-install","component-trace","installed-files","runtime-install","runtime-trace"]);assert.deepEqual([row.configuration,row.mode,row.caller,row.probe,row.observer,row.interpreter.configuration,row.interpreter.executableSha256],[abi,mode,callers.original,callers.boundary,callers.observer,abi,stockPerlCheckedInterpreters[i]]);assertCheckedRecordPerlIdentity(abi,row.interpreter.identity);assert.equal(row.files,hash(files));assert.equal(row.resolution,hash(e.resolutions[j]));checkCpanResolution(e.resolutions[j],packages,s.module,cpanResolverToolPins);for(const entry of Object.values(files))
			{assert.ok(Number.isSafeInteger(entry.bytes)&&entry.bytes>=0);assert.match(entry.sha256,/^[a-f0-9]{64}$/u);if(entry.bytes===0)assert.equal(entry.sha256,sha256(Buffer.alloc(0)));}assert.deepEqual(row.cold,row.relocated);assert.deepEqual(row.cold.map(v=>v.outcome),[s.original,s.boundary]);assert.equal(row.providers,hash(row.cold.map(v=>v.loaded)));const command=row.cold[0].loaded.executable.path;assert.ok(command.endsWith("/"+abi+"/bin/perl"));for(const v of row.cold)checkStockPerlCheckedLoaded(v.loaded,{files,command,interpreter: row.interpreter,module: s.module});for(const role of ["component","runtime"])
			{
				const installation=trace[role+"-install"],t=trace[role+"-trace"],p=pin.original.packages[role];checkProofPerlTrace({manifest: opened.roles[role].manifest,installation,trace: t,files,identity: row.interpreter.identity,mode});assert.deepEqual(row.traces[role],{archive: p.archive.sha256,receipt: hash(installation),trace: hash(t),operation: mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only"});
			}assert.deepEqual(trace["component-install"].abi,trace["runtime-install"].abi);checkStockPerlCheckedInventory(files,trace,opened);
		}
	}return receipt;
}
