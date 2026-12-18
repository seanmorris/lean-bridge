/** @file Request only the Recursive component from stock cpanm, and independently requalify every install trace. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {runStockPerlEnvelope} from "./lib/stock-perl-envelope-program.mjs";
import {qualifyPerlTracePair,verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
const [kit,handoff,bins,route,abi,expected,caller,probe,fixture,observe,...extra]=process.argv.slice(2);assert.ok(observe&&!extra.length);assert.ok(["ordinary-source","reviewed-ir"].includes(route));const module="LeanBridge::Recursive",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(result.receiptSha256,expected);const source=await readFile(caller),bounds=await readFile(probe),setup=await readFile(fixture),observer=await readFile(observe),load=f=>import(pathToFileURL(join(kit,f))),files={},tools=[],root=await mkdtemp(join(tmpdir(),"stock-recursive-envelope-"));try
{
	for(const p of receipt.packages)files[p.role]=await verifiedPerlDistribution(handoff,p,module);for(const p of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])tools.push(sha256(await readFile(p))+"  "+p);const client=await runStockPerlEnvelope({route,configuration: abi,command: join(bins,abi,"bin/perl"),records: root,load,packages: receipt.packages,handoff,source,setup,bounds,observer,resolveComponent: resolveCpanComponent}),resolutions=[],traces=[];for(const row of client.installs)
	{
		const dir=join(root,abi,row.mode),verified=await qualifyPerlTracePair({dir,configuration: abi,mode: row.mode,caller: sha256(source),packages: files});assert.deepEqual(verified.abis[0],verified.abis[1]);assert.deepEqual(verified.row,row);const raw=await readFile(join(dir,"component-only.json")),resolution=JSON.parse(raw);assert.equal(sha256(raw),row.resolution);checkCpanResolution(resolution,receipt.packages,module,tools);resolutions.push(resolution);const record={};for(const key of ["installed-files","runtime-install","runtime-trace","component-install","component-trace"])record[key]=JSON.parse(await readFile(join(dir,key+".json")));traces.push(record);
	}console.log(canonicalJson({route,abi,expected,tools,client,resolutions,traces}));
}finally
{await rm(root,{recursive: true});}
