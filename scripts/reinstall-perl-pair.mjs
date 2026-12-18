/** @file Run exact Gauge/Inspector/runtime archives on every real Perl ABI in source-free stock consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,relative} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {openStockPerlPair} from "./lib/stock-perl-pair.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {stockPerlCheckedInterpreters} from "./lib/stock-perl-checked-program.mjs";
import {stockPerlPairCallers,checkStockPerlPairReceipt} from "./lib/stock-perl-pair-installs.mjs";
const [mode,checkout,staged,binsPath,route,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out&&!extra.length);assert.ok(["ordinary-source","reviewed-ir"].includes(route));assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,perlOwnerAppImage);const cwd=await realpath(checkout),bins=await realpath(binsPath),product=repair?workshopPackageProduct:corpusCandidate,repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-perl-pair-client.mjs"),git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const read=async path=>JSON.parse(await readFile(path)),suffix=repair?"first/data.json":"data.json",primaryData=await read(join(staged,route,suffix)),peerData=await read(join(staged,"peer",suffix)),primary=join(staged,route,"handoff"),peer=join(staged,"peer/handoff"),opened={primary: await openStockPerlPair(primary,primaryData,route),peer: await openStockPerlPair(peer,peerData,"peer")},receipts={primary: opened.primary.fact.receipt,peer: opened.peer.fact.receipt},callers=stockPerlPairCallers(),helpers=cpanConsumerModules(cwd,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install-trace.mjs","src/build/native-artifacts.mjs"]);for(const path of helpers)assert.deepEqual(await readFile(path),git("show",product+":"+relative(cwd,path)));const scratch=await mkdtemp(join(tmpdir(),"lb-stock-pair-callers-"));try
{
	for(const name of Object.keys(callers))
	{
		const folder=name==="installed.pl"||name==="failures.pl"?"perl-host-record":"candidate-perl-pair",path=join(repo,"tests/fixtures",folder,name),raw=await readFile(path);assert.equal(sha256(raw),callers[name]);if(folder==="perl-host-record")assert.deepEqual(raw,git("show",product+":tests/fixtures/"+folder+"/"+name));await writeFile(join(scratch,name),raw,{flag: "wx"});
	}const files=[...helpers,...cpanConsumerModules(repo,[worker]),...Object.keys(callers).map(name=>join(scratch,name)),"/usr/bin/cpanm","/usr/share/perl5",...[[primary,primaryData],[peer,peerData]].flatMap(([hand,data])=>[join(hand,"package-set-receipt.json"),join(hand,"package-set-receipt.json.sha256"),...data.receipt.packages.map(p=>join(hand,p.artifacts[0].path))])],executions=[];await mkdir(out+".parts");let templates;for(const [i,abi]of perlProofConfigs.entries())
	{
		assert.equal(sha256(await readFile(join(bins,abi,"bin/perl"))),stockPerlCheckedInterpreters[i]);const r=runOfflineCpanConsumer(worker,[cwd,primary,peer,bins,route,abi,receipts.primary,receipts.peer,scratch],[...files,join(bins,abi)],perlOwnerAppImage);await writeFile(join(out+".parts",abi+".json"),canonicalJson(r),{flag: "wx"});assert.deepEqual([r.route,r.abi,r.receipts,r.tools,r.callers],[route,abi,receipts,cpanResolverToolPins,callers]);assert.deepEqual(r.runs.map(v=>v.row.mode),perlProofModes);if(templates)assert.deepEqual(r.templates,templates);else templates=r.templates;const {templates: ignored,...execution}=r;assert.deepEqual(ignored,templates);executions.push(execution);console.log(route+" "+abi+": two stock component requests, shared runtime, sealed XS modes, original owners/import orders and relocation passed");
	}const installed={schemaVersion: 1,product,route,scope: "independent-cpan-host-field-installations",image: perlOwnerAppImage,opened: {primary: sha256(canonicalJson(opened.primary)),peer: sha256(canonicalJson(opened.peer))},receipts,callers,templates,executions};checkStockPerlPairReceipt(installed,opened.primary,opened.peer,product,route);const raw=canonicalJson(installed);await writeFile(out,raw,{flag: "wx"});console.log("Verified independent full Perl host-field stock receipt "+sha256(raw));
}finally
{await rm(scratch,{recursive: true});}
