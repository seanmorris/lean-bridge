/** @file Stock offline cpanm requests Gauge and Inspector only, with original sealed-loader and provider verification. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {runStockPerlPair} from "./lib/stock-perl-pair-program.mjs";
import {stockPerlPairPackages} from "./lib/stock-perl-pair-installs.mjs";
const [kit,primary,peer,bins,route,abi,expected,expectedPeer,callers,...extra]=process.argv.slice(2);assert.ok(callers&&!extra.length);const load=path=>import(pathToFileURL(join(kit,path))),p=await readVerifiedPackageSetReceipt({receiptPath: join(primary,"package-set-receipt.json")}),q=await readVerifiedPackageSetReceipt({receiptPath: join(peer,"package-set-receipt.json")});assert.deepEqual([p.result.receiptSha256,q.result.receiptSha256],[expected,expectedPeer]);const packages=stockPerlPairPackages(p.receipt,q.receipt),components={},clients={},tools=[];for(const pkg of packages)
{
	const role=pkg.name.slice("LeanBridge-".length),hand=role==="Inspector"?peer:primary,opened=await verifiedPerlDistribution(hand,pkg,role==="Runtime"?"LeanBridge::Gauge":"LeanBridge::"+role,files=>{
		components[role]={archive: join(hand,pkg.artifacts[0].path),sha: pkg.artifacts[0].sha256,...role!=="Runtime"?{loader: files.get("lib/LeanBridge/"+role+".pm")}:{}};assert.ok(role==="Runtime"||Buffer.isBuffer(components[role].loader));
	});components[role].manifest=opened.manifest;
}for(const name of ["installed.pl","failures.pl","installed-origin.pl","ObservePackages.pm"])clients[name]=await readFile(join(callers,name));for(const path of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])tools.push(sha256(await readFile(path))+"  "+path);const records=await mkdtemp(join(tmpdir(),"stock-pair-records-"));try
{
	const runs=await runStockPerlPair({load,configuration: abi,command: join(bins,abi,"bin/perl"),packages,components,clients,records,tools});for(const run of runs)for(const name of ["installed","resolution","traces","files"])
	{const raw=await readFile(join(records,abi,run.row.mode,name+".json"));assert.equal(raw.toString(),canonicalJson(name==="installed"?run.row:run[name]));}console.log(canonicalJson({route,abi,receipts: {primary: expected,peer: expectedPeer},tools,callers: Object.fromEntries(Object.entries(clients).map(([name,b])=>[name,sha256(b)])),templates: Object.fromEntries(["Gauge","Inspector"].map(role=>[role,components[role].loader.toString()])),runs}));
}finally
{await rm(records,{recursive: true});}
