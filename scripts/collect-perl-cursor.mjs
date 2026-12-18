/** @file Reauthenticate original/repaired producer records, reopen complete actual packages and verify every stock iterator execution before writing acceptance. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {dialsRoutes as routes} from "./lib/candidate-dials.mjs";
import {authenticateOriginalPerlCursor,originalCursorReplayPin,originalCursorProducer,perlCursorAuthority} from "./lib/perl-cursor-original.mjs";
import {perlCursorContractsHash,openStockPerlCursor} from "./lib/stock-perl-cursor.mjs";
import {checkPerlCursorCapture} from "./lib/repaired-perl-cursor.mjs";
import {fetchRepairedPerlCursorOrigin,perlCursorRepairedProvenance,repairedPerlCursorProducer as p} from "./lib/repaired-perl-cursor-origin.mjs";
import {checkPerlCursorControl,checkPerlCursorRepair,perlCursorScope} from "./lib/perl-cursor-evidence.mjs";
const [mode,root,destination,...extra]=process.argv.slice(2);assert.ok(["--control","--repair"].includes(mode)&&destination&&!extra.length);const repair=mode==="--repair",read=async file=>{const raw=await readFile(file),value=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(value));return value;},stage=join(root,repair?"repair":"control"),origin=await read(join(stage,"origin.json")),records={},stock={},roots=new Set(),hash=v=>sha256(canonicalJson(v));let sources,provenance;
if(repair)
{sources=origin.sources;provenance=perlCursorRepairedProvenance(fetchRepairedPerlCursorOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);}else
{
	const original=await authenticateOriginalPerlCursor(),old=original.reference;sources={contracts: perlCursorContractsHash};provenance={acceptance: perlCursorAuthority,hosted: {run: originalCursorProducer.run,job: originalCursorProducer.job,verifier: originalCursorProducer.verifier,attempt: 1},log: sha256(original.producer.log),comparison: old.comparison,uploads: original.producer.pins,verification: originalCursorReplayPin};assert.deepEqual(origin.provenance,{hosted: provenance.hosted,log: provenance.log,comparison: provenance.comparison,uploads: provenance.uploads});assert.deepEqual(origin.verification,provenance.verification);assert.equal(origin.authority,perlCursorAuthority);assert.deepEqual(origin.sourceFiles,old.sourceFiles);
}
for(const route of routes)
{
	const folder=join(stage,route),data=await read(join(folder,repair?"first/data.json":"data.json")),opened=await openStockPerlCursor(join(folder,"handoff"),data,route);if(repair)
	{
		const r=origin.records[route];assert.deepEqual(r.opened,opened);assert.equal(r.trials.length,2);for(const [i,pass]of ["first","second"].entries())
		{
			const actual=await read(join(folder,pass,"data.json")),capture=await read(join(folder,pass,"capture.json"));assert.deepEqual(actual,data);assert.deepEqual(r.trials[i],{data: actual,capture});const {component,...base}=actual;assert.ok(component);assert.deepEqual(await read(join(folder,pass,"raw-data.json")),base);checkPerlCursorCapture(capture,actual,opened,roots);
		}assert.deepEqual(await read(join(folder,"group.json")),r.group);records[route]={data,opened,group: r.group,captures: r.trials.map(t=>t.capture)};
	}else
	{assert.deepEqual({data,opened},origin.records[route]);records[route]={data,opened};}stock[route]=await read(join(root,route+(repair?"-repair":"-control")+"-stock.json"));
}
if(!repair)assert.deepEqual(origin.captures,["first","second"].map(pass=>({pass,metadata: hash(records),checked: 16})));const result={schemaVersion: 1,scope: perlCursorScope,product: repair?product:corpusCandidate,...repair?{verifier: p.verifier}:{},sources,provenance,records,stock};if(repair)
{assert.equal(roots.size,8);checkPerlCursorRepair(await read(join(root,"perl-cursor-control.json")),result);}else checkPerlCursorControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified independent full Perl iterator "+(repair?"repaired installs":"original controls")+" "+sha256(raw));
