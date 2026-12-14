/** @file Stock offline CPAN iterator worker receives only exact packages, authenticated SDK observation helpers and unchanged public callers. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {runStockPerlCursor} from "./lib/stock-perl-cursor-program.mjs";
const [kit,handoff,bins,route,abi,expected,callers,...extra]=process.argv.slice(2);assert.ok(callers&&!extra.length);const load=path=>import(pathToFileURL(join(kit,path))),p=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(p.result.receiptSha256,expected);const packages=p.receipt.packages,components={},clients={},tools=[];for(const pkg of packages)
{
	const role=pkg.role==="runtime"?"Runtime":"Dials",opened=await verifiedPerlDistribution(handoff,pkg,"LeanBridge::Dials",files=>{
		components[role]={archive: join(handoff,pkg.artifacts[0].path),sha: pkg.artifacts[0].sha256,...role==="Dials"?{loader: files.get("lib/LeanBridge/Dials.pm")}:{}};assert.ok(role==="Runtime"||Buffer.isBuffer(components[role].loader));
	});components[role].manifest=opened.manifest;
}for(const name of ["consumer.pl","observations.pl","ObserveCursor.pm"])clients[name]=await readFile(join(callers,name));for(const path of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])tools.push(sha256(await readFile(path))+"  "+path);const records=await mkdtemp(join(tmpdir(),"stock-cursor-records-"));try
{
	const runs=await runStockPerlCursor({load,configuration: abi,command: join(bins,abi,"bin/perl"),packages,handoff,components,clients,records,tools});for(const run of runs)for(const name of ["installed","resolution","traces","files"])
	{const raw=await readFile(join(records,abi,run.row.mode,name+".json"));assert.equal(raw.toString(),canonicalJson(name==="installed"?run.row:run[name]));}console.log(canonicalJson({route,abi,receipt: expected,tools,callers: Object.fromEntries(Object.entries(clients).map(([name,b])=>[name,sha256(b)])),template: components.Dials.loader.toString(),runs}));
}finally
{await rm(records,{recursive: true});}
