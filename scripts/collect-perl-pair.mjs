/** @file Reauthenticate original/repaired origins, reopen actual full package metadata and requalify all stock executions before writing acceptance. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {authenticateOriginalPerlPair,originalPairReplayPin} from "./lib/perl-pair-original.mjs";
import {perlPairProducer as originalProducer,pairRoutes as routes,primaryPairRoutes as primary} from "./lib/candidate-perl-pair-replay.mjs";
import {perlPairAuthority,perlPairContractsHash,openStockPerlPair} from "./lib/stock-perl-pair.mjs";
import {checkPerlPairCapture,checkPerlPairRefusal} from "./lib/repaired-perl-pair.mjs";
import {fetchRepairedPerlPairOrigin,perlPairRepairedProvenance,repairedPerlPairProducer as p} from "./lib/repaired-perl-pair-origin.mjs";
import {checkPerlPairControl,checkPerlPairRepair,perlPairScope} from "./lib/perl-pair-evidence.mjs";
const [mode,root,destination,...extra]=process.argv.slice(2);assert.ok(["--control","--repair"].includes(mode)&&destination&&!extra.length);const repair=mode==="--repair",read=async file=>{const raw=await readFile(file),value=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(value));return value;},stage=join(root,repair?"repair":"control"),origin=await read(join(stage,"origin.json")),records={},stock={},roots=new Set();let sources,provenance;
if(repair)
{sources=origin.sources;provenance=perlPairRepairedProvenance(fetchRepairedPerlPairOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);}else
{
	const original=await authenticateOriginalPerlPair(),old=original.reference;sources={contracts: perlPairContractsHash};provenance={acceptance: perlPairAuthority,hosted: {run: originalProducer.run,job: originalProducer.job,verifier: originalProducer.verifier,attempt: 1},log: sha256(original.producer.log),comparison: old.comparison,uploads: original.producer.pins,verification: originalPairReplayPin};assert.deepEqual(origin.provenance,{hosted: provenance.hosted,log: provenance.log,comparison: provenance.comparison,uploads: provenance.uploads});assert.deepEqual(origin.verification,provenance.verification);assert.equal(origin.authority,perlPairAuthority);
}
for(const route of routes)
{
	const folder=join(stage,route),data=await read(join(folder,repair?"first/data.json":"data.json")),opened=await openStockPerlPair(join(folder,"handoff"),data,route);if(repair)
	{
		const r=origin.records[route];assert.deepEqual(r.opened,opened);assert.equal(r.trials.length,2);for(const [i,pass]of ["first","second"].entries())
		{
			const actual=await read(join(folder,pass,"data.json")),capture=await read(join(folder,pass,"capture.json"));assert.deepEqual(actual,data);assert.deepEqual(r.trials[i],{data: actual,capture});const {component,...base}=actual;assert.ok(component);assert.deepEqual(await read(join(folder,pass,"raw-data.json")),base);checkPerlPairCapture(capture,actual,opened,roots);
		}assert.deepEqual(await read(join(folder,"group.json")),r.group);let refusal;if(route==="reviewed-ir")
		{refusal=await read(join(folder,"refusal.json"));assert.deepEqual(refusal,r.refusal);checkPerlPairRefusal(refusal,roots);}records[route]={data,opened,group: r.group,captures: r.trials.map(t=>t.capture),...refusal?{refusal}:{}};
	}else
	{assert.deepEqual(data,origin.records[route].data);assert.deepEqual(opened.fact,origin.records[route].fact);records[route]={data,opened};}
}
for(const route of primary)stock[route]=await read(join(root,route+(repair?"-repair":"-control")+"-stock.json"));
const result={schemaVersion: 1,scope: perlPairScope,product: repair?product:corpusCandidate,...repair?{verifier: p.verifier}:{},sources,provenance,records,stock};if(repair)
{assert.equal(roots.size,14);checkPerlPairRepair(await read(join(root,"perl-pair-control.json")),result);}else checkPerlPairControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified independent full Perl host-field "+(repair?"repaired installs":"original controls")+" "+sha256(raw));
