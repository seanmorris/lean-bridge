/** @file Reauthenticate original/repaired hosted evidence and reopen full actual compiler data and archives before retaining stock acceptance. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {perlDirectSubtypeSpec as originalSpec,perlDirectSubtypeOrigin} from "./lib/candidate-perl-subtype-replay.mjs";
import {perlDirectSubtypeContractHash,openStockPerlDirectSubtype} from "./lib/stock-perl-direct-subtype.mjs";
import {checkPerlDirectSubtypeCapture,perlDirectSubtypeRoutes as routes} from "./lib/repaired-perl-direct-subtype.mjs";
import {fetchRepairedPerlDirectSubtypeOrigin,perlDirectSubtypeRepairedProvenance,repairedPerlDirectSubtypeProducer as p} from "./lib/repaired-perl-direct-subtype-origin.mjs";
import {originalPerlDirectSubtype,checkPerlDirectSubtypeControl,checkPerlDirectSubtypeRepair,perlDirectSubtypeScope} from "./lib/perl-direct-subtype-evidence.mjs";
const [mode,root,destination,...extra]=process.argv.slice(2);assert.ok(["--control","--repair"].includes(mode)&&destination&&!extra.length);const repair=mode==="--repair",read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},stage=join(root,repair?"repair":"control"),origin=await read(join(stage,"origin.json")),old=originalPerlDirectSubtype(),records={},roots=new Set();let sources,provenance;if(repair)
{sources=origin.sources;provenance=perlDirectSubtypeRepairedProvenance(fetchRepairedPerlDirectSubtypeOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);}else
{
	const original=fetchCandidateTrialOrigin(originalSpec,perlDirectSubtypeOrigin);assert.deepEqual([origin.provenance.hosted,origin.provenance.log,origin.provenance.comparison],[old.hosted,old.log,old.comparison]);assert.deepEqual([original.hosted,original.log,original.comparison],[old.hosted,old.log,old.comparison]);const temporary=await mkdtemp(join(tmpdir(),"lb-subtype-receipt-auth-"));try
	{
		const receipt=join(temporary,"receipt.json"),output=execFileSync(process.execPath,[join(dirname(fileURLToPath(import.meta.url)),"accept-candidate-direct-subtype.mjs"),"perl",receipt],{encoding: "utf8"}),accepted=JSON.parse(output);assert.deepEqual(await read(receipt),old);sources={contracts: perlDirectSubtypeContractHash};provenance={acceptance: accepted.sha256,hosted: old.hosted,log: original.log,comparison: original.comparison,uploads: Object.fromEntries(routes.map(r=>{const a=original.uploads[r];assert.deepEqual({id: a.id,bytes: a.size_in_bytes,digest: a.digest},old.records[r].upload);return [r,old.records[r].upload];})),verification: {...accepted.verification,zip: accepted.zip,bytes: accepted.bytes,log: accepted.verificationLog}};
	}finally
	{await rm(temporary,{recursive: true});}
}
for(const route of routes)
{
	const folder=join(stage,route),data=await read(join(folder,repair?"first/data.json":"data.json")),opened=await openStockPerlDirectSubtype(join(folder,"handoff"),data,route),stock=await read(join(root,route+(repair?"-repair":"-control")+"-stock.json"));if(repair)
	{
		const v=origin.records[route];assert.deepEqual(opened,v.opened);assert.equal(v.trials.length,2);for(const [i,pass] of ["first","second"].entries())
		{const actual=await read(join(folder,pass,"data.json")),capture=await read(join(folder,pass,"capture.json"));assert.deepEqual(actual,data);assert.deepEqual(v.trials[i],{data: actual,capture});checkPerlDirectSubtypeCapture(capture,actual,opened,roots);}assert.deepEqual(await read(join(folder,"group.json")),v.group);records[route]={data,group: v.group,captures: v.trials.map(t=>t.capture),opened,stock};
	}else
	{assert.deepEqual(origin.records[route].original,old.records[route]);assert.deepEqual(origin.records[route].data,data);records[route]={data,opened,stock};}
}
const result={schemaVersion: 1,scope: perlDirectSubtypeScope,product: repair?product:corpusCandidate,...repair?{verifier: p.verifier}:{},sources,provenance,records};if(repair)
{assert.equal(roots.size,8);checkPerlDirectSubtypeRepair(await read(join(root,"perl-direct-subtype-control.json")),result);}else checkPerlDirectSubtypeControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified independent full direct Subtype "+(repair?"repaired installs":"original controls")+" "+sha256(raw));
