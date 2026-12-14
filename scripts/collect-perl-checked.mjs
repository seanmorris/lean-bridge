/** @file Reauthenticate hosted provenance and reopen actual full models and exact CPAN pairs before retaining installed acceptance. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {fetchPerlCheckedOriginal,perlCheckedKinds,perlCheckedRoutes} from "./lib/perl-checked-original.mjs";
import {perlCheckedContracts,perlCheckedContractsHash} from "./lib/perl-checked-contract.mjs";
import {fetchRepairedPerlCheckedOrigin,perlCheckedRepairedProvenance,repairedPerlCheckedProducer as p} from "./lib/repaired-perl-checked-origin.mjs";
import {checkPerlCheckedCapture} from "./lib/repaired-perl-checked.mjs";
import {openStockPerlChecked} from "./lib/stock-perl-checked.mjs";
import {checkPerlCheckedControl,checkPerlCheckedRepair,perlCheckedScope} from "./lib/perl-checked-evidence.mjs";
const [mode,root,destination,...extra]=process.argv.slice(2);assert.ok(["--control","--repair"].includes(mode)&&destination&&!extra.length);const repair=mode==="--repair",hash=v=>sha256(canonicalJson(v)),read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},records={},roots=new Set(),contracts=perlCheckedContracts();let sources,provenance,origin;
if(repair)
{origin=await read(join(root,"repaired/origin.json"));sources=origin.sources;provenance=perlCheckedRepairedProvenance(fetchRepairedPerlCheckedOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);}else
{sources={contracts: perlCheckedContractsHash};provenance={};}
for(const kind of perlCheckedKinds)
{
	let staged;if(!repair)
	{
		staged=await read(join(root,kind+"-control/origin.json"));const original=fetchPerlCheckedOriginal(kind);assert.deepEqual([staged.product,staged.acceptance,staged.hosted,staged.log],[corpusCandidate,contracts[kind].authority,original.old.hosted,sha256(original.log)]);for(const name of ["authors","callers","comparison","contract","coverage","inputs"])assert.deepEqual(staged[name],original.old[name]);provenance[kind]={acceptance: contracts[kind].authority,hosted: original.old.hosted,log: original.old.log,comparison: original.old.comparison};
	}for(const route of perlCheckedRoutes)
	{
		const key=kind+"-"+route,folder=join(root,repair?"repaired/"+key:kind+"-control/"+route),data=await read(join(folder,repair?"first/data.json":"data.json")),opened=await openStockPerlChecked(join(folder,"handoff"),data,kind,route),stock=await read(join(root,key+(repair?"-repair":"-control")+"-stock.json"));if(repair)
		{
			const v=origin.records[key];assert.deepEqual(v.opened,opened);assert.equal(v.trials.length,2);for(const [i,pass] of ["first","second"].entries())
			{const actual=await read(join(folder,pass,"data.json")),capture=await read(join(folder,pass,"capture.json"));assert.deepEqual(actual,data);assert.deepEqual(v.trials[i],{data: actual,capture});checkPerlCheckedCapture(capture,actual,opened,roots);}assert.deepEqual(await read(join(folder,"group.json")),v.group);records[key]={group: v.group,captures: v.trials.map(t=>t.capture),data: hash(data),opened,stock};
		}else
		{assert.deepEqual(staged.records[route].data,data);assert.deepEqual(staged.records[route].original,contracts[kind].releases[route].original);records[key]={data: hash(data),opened,stock};}
	}
}
const result={schemaVersion: 1,scope: perlCheckedScope,product: repair?product:corpusCandidate,...repair?{verifier: p.verifier}:{},sources,provenance,records};if(repair)
{assert.equal(roots.size,16);checkPerlCheckedRepair(await read(join(root,"perl-checked-control.json")),result);}else checkPerlCheckedControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified Perl checked "+(repair?"repaired installs":"original controls")+" "+sha256(raw));
