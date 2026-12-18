/** @file Preserve ten actual mathematical positions, eight cold compiler builds and complete independent CPAN installations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {perlCheckedOriginal,perlCheckedKinds,perlCheckedRoutes} from "./perl-checked-original.mjs";
import {perlCheckedContracts,perlCheckedContractsHash} from "./perl-checked-contract.mjs";
import {perlCheckedOpenedPins,perlCheckedCodeTree} from "./repaired-perl-checked.mjs";
import {repairedPerlCheckedProducer as p} from "./repaired-perl-checked-origin.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {checkStockPerlCheckedReceipt} from "./stock-perl-checked-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
export const perlCheckedScope="independent-installed-perl-checked-callbacks";
export const perlCheckedRepairedSources="531f5e83ac72872658f4f50563a7f63175f5d0a1982ddca7149d3d0b19aae3b8";
export const perlCheckedRepairData={
	"fin-ordinary": {data: "ca755f3745b4be89aabad69fef69e92a91b33dfc4c9ffa912575b893b11fabb1",manifest: "4367ab8f68aa641c994a0c94db0cef453224fdcf03d40f45601a9d3f2e365360"}
	, "fin-reviewed": {data: "1d15319e5834f5a45fcdef658938ffa15dc0415db88af62d1efb7bf96cef9101",manifest: "ac5857ae19baadaea9a4ddc42fb5b8fd8aa138ade3521c577bc347b81ad3cf26"}
	, "subtype-ordinary": {data: "e7835ce29eed3974636d706e9cc4d1ba1c6bcb751d149d464abe4470783f9571",manifest: "eb0bfbccbe6ae066459ffddd3d2c110c1e8ad84638b67b86bd03ab6e4368a1ad"}
	, "subtype-reviewed": {data: "1f35b63693dcbf8bea109c46455197521f33146674b27360496feb7a300cf039",manifest: "66f93e00c7e032687165facaba46d926cc21a5935e661e2fd29c21c402a895ce"}
};
export const perlCheckedHosted={
	hosted: {run: p.run,job: p.job,verifier: p.verifier,attempt: 1}
	, log: "afd8b20368d46bca10a0d4f1ef5380af9e228873512dc0363cdd3f632f7518e1"
	, comparison: "401a62946fb958f9952766d069fa29cbcc70af31b8db0726561d0e4e1e61bb71"
	, uploads: {
		"fin-ordinary": {bytes: 51725340,id: 16747447505,zip: "sha256:1f9ac35fd7cf41cd56eb29e473f9c9b52c7d14ef322eba60a302f93ca704c3ae"}
		, "fin-reviewed": {bytes: 51836018,id: 16747437527,zip: "sha256:4c6da81d92f60a8bfaef5310454043300b5498cda7af56c952dc60b128f182fc"}
		, "subtype-ordinary": {bytes: 51903363,id: 16748046427,zip: "sha256:d7b5aa99ba32531b9db30d775a2958aabc6425ae236036055a64ea77dbbdc421"}
		, "subtype-reviewed": {bytes: 51986616,id: 16748471443,zip: "sha256:db5d87b6400b6e6f74667912360a7a9df2bca9406f08d115aaa38a5a64a526bc"}
	}
};
/**
 * Recheck original hosted authorities, full archive inventories and all fresh original stock applications.
 *
 * @param control - Independently collected, canonical original acceptance.
 */
export function checkPerlCheckedControl(control)
{
	keys(control,["schemaVersion","scope","product","sources","provenance","records"]);assert.deepEqual([control.schemaVersion,control.scope,control.product,control.sources],[1,perlCheckedScope,corpusCandidate,{contracts: perlCheckedContractsHash}]);keys(control.provenance,perlCheckedKinds);const contracts=perlCheckedContracts(),groups=perlCheckedKinds.flatMap(k=>perlCheckedRoutes.map(r=>k+"-"+r));keys(control.records,groups);for(const kind of perlCheckedKinds)
	{
		const old=perlCheckedOriginal(kind),spec=contracts[kind];assert.deepEqual(control.provenance[kind],{acceptance: spec.authority,hosted: old.hosted,log: old.log,comparison: old.comparison});for(const route of perlCheckedRoutes)
		{
			const key=kind+"-"+route,row=control.records[key];keys(row,["data","opened","stock"]);assert.equal(row.data,spec.releases[route].data);assert.equal(hash(row.opened),perlCheckedOpenedPins[key]);checkStockPerlCheckedReceipt(row.stock,row.opened,corpusCandidate,kind,route);
		}
	}return control;
}
/**
 * Bind actual complete-model identities and every source/output capture to the terminal hosted comparison before admitting installs.
 *
 * @param control - Authenticated original stock acceptance.
 * @param repaired - Actual repaired cold captures, original archives and complete installed records.
 */
export function checkPerlCheckedRepair(control,repaired)
{
	checkPerlCheckedControl(control);keys(repaired,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([repaired.schemaVersion,repaired.scope,repaired.product,repaired.verifier],[1,perlCheckedScope,product,p.verifier]);assert.deepEqual(repaired.provenance,perlCheckedHosted);assert.equal(hash(repaired.sources),perlCheckedRepairedSources);assert.deepEqual([repaired.sources.product,repaired.sources.codeTree,repaired.sources.contracts],[product,perlCheckedCodeTree,perlCheckedContractsHash]);keys(repaired.records,Object.keys(control.records));const roots=new Set(),groups={},contracts=perlCheckedContracts();for(const kind of perlCheckedKinds)for(const route of perlCheckedRoutes)
	{
		const key=kind+"-"+route,row=repaired.records[key],spec=contracts[kind],pin=spec.releases[route],g=row.group;keys(row,["data","opened","stock","captures","group"]);assert.equal(row.data,perlCheckedRepairData[key].data);assert.deepEqual(row.opened,control.records[key].opened);assert.equal(row.captures.length,2);assert.deepEqual(g.perls.map(v=>v.configuration),perlProofConfigs);for(const v of g.perls)
		{
			keys(v,["configuration","command","sha256","identity"]);assertCheckedRecordPerlIdentity(v.configuration,v.identity);for(const h of [v.command,v.sha256])assert.match(h,/^[a-f0-9]{64}$/u);for(const role of ["component","runtime"])
			{
				const variants=row.opened.roles[role].manifest.prebuilt.filter(w=>w.abi.api_version===v.identity.version.split(".")[1]&&w.abi.useithreads===(v.identity.useithreads??""));assert.equal(variants.length,1);for(const name of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"])assert.equal(variants[0].abi[name],v.identity[name]??"");
			}
		}assert.equal(new Set(g.perls.map(v=>v.command)).size,4);assert.equal(new Set(g.perls.map(v=>v.sha256)).size,4);for(const [i,c] of row.captures.entries())
		{
			assert.deepEqual(c,{product,kind,route,pass: ["first","second"][i],author: c.author,output: c.output,targets: ["cpan"],cache: {policy: "off",directory: null},lakeMode: "original-lock-absent",perls: g.perls,tree: spec.authors[route].tree,config: pin.configuration,review: route==="reviewed"?pin.review:null,model: pin.model,component: pin.component,manifest: perlCheckedRepairData[key].manifest,receipt: pin.receipt,opened: hash(row.opened),archives: Object.fromEntries(Object.entries(pin.original.packages).map(([role,v])=>[role,v.archive]))});for(const root of [c.author,c.output])
			{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused Perl checked compiler source/output");roots.add(root);}
		}assert.deepEqual(g,{product,verifier: p.verifier,kind,route,sources: repaired.sources,perls: g.perls,trials: row.captures.map(c=>({capture: hash(c),semantic: row.data,opened: hash(row.opened)}))});groups[key]=hash(g);checkStockPerlCheckedReceipt(row.stock,row.opened,product,kind,route);for(const [i,e] of row.stock.executions.entries())for(const [j,t] of e.traces.entries())
		{assert.deepEqual(Object.keys(t["installed-files"]).sort(),Object.keys(control.records[key].stock.executions[i].traces[j]["installed-files"]).sort());}
	}assert.equal(roots.size,16);assert.equal(hash(groups),perlCheckedHosted.comparison);return repaired;
}
/**
 * Count only the original directional contracts, never callback replies produced by Lean, ABI repetitions or direct Subtype inputs.
 *
 * @param control - Independently accepted original installations.
 * @param repaired - Independently accepted repaired captures and installations.
 * @param occupied - Matrix positions already credited to other receipts.
 */
export function perlCheckedCases(control,repaired,occupied)
{
	checkPerlCheckedRepair(control,repaired);const cases=[];for(const kind of perlCheckedKinds)for(const route of perlCheckedRoutes)
	{
		const author=route==="ordinary"?"ordinary-source":"reviewed-ir",sites=kind==="fin"?["callback-parameter","field"]:["callback-parameter","callback-result","result"];assert.deepEqual(Object.keys(perlCheckedContracts()[kind].coverage.sites).sort(),[...sites].sort());for(const site of sites)
		{const key=["perl",kind,author,site].join("/");assert.ok(!occupied.has(key),"already counted: "+key);cases.push(key);}
	}assert.equal(new Set(cases).size,10);return cases;
}
