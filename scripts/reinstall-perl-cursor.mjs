/** @file Execute full original synchronous iterator programs on every real Perl ABI in clean offline stock CPAN consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,relative} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {openStockPerlCursor} from "./lib/stock-perl-cursor.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {stockPerlCheckedInterpreters} from "./lib/stock-perl-checked-program.mjs";
import {stockPerlCursorCallers,checkStockPerlCursorReceipt} from "./lib/stock-perl-cursor-installs.mjs";
const [mode,checkout,staged,binsPath,route,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out&&!extra.length);assert.ok(["ordinary-source","reviewed-ir"].includes(route));assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,perlOwnerAppImage);const cwd=await realpath(checkout),bins=await realpath(binsPath),product=repair?workshopPackageProduct:corpusCandidate,repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-perl-cursor-client.mjs"),git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const data=JSON.parse(await readFile(join(staged,route,repair?"first/data.json":"data.json"))),handoff=join(staged,route,"handoff"),opened=await openStockPerlCursor(handoff,data,route),receipt=opened.fact.receipt,callers=stockPerlCursorCallers(),helpers=cpanConsumerModules(cwd,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install-trace.mjs","src/build/native-artifacts.mjs"]);for(const path of helpers)assert.deepEqual(await readFile(path),git("show",product+":"+relative(cwd,path)));const scratch=await mkdtemp(join(tmpdir(),"lb-stock-cursor-callers-"));try
{
	for(const name of Object.keys(callers))
	{
		const folder=name==="consumer.pl"?"native-immediate-cursor":"candidate-perl-immediate",path=join(repo,"tests/fixtures",folder,name),raw=await readFile(path);assert.equal(sha256(raw),callers[name]);if(name==="consumer.pl")assert.deepEqual(raw,git("show",product+":tests/fixtures/"+folder+"/"+name));await writeFile(join(scratch,name),raw,{flag: "wx"});
	}const files=[...helpers,...cpanConsumerModules(repo,[worker]),...Object.keys(callers).map(name=>join(scratch,name)),"/usr/bin/cpanm","/usr/share/perl5",join(handoff,"package-set-receipt.json"),join(handoff,"package-set-receipt.json.sha256"),...data.receipt.packages.map(p=>join(handoff,p.artifacts[0].path))],executions=[];await mkdir(out+".parts");let template;for(const [i,abi]of perlProofConfigs.entries())
	{
		assert.equal(sha256(await readFile(join(bins,abi,"bin/perl"))),stockPerlCheckedInterpreters[i]);const r=runOfflineCpanConsumer(worker,[cwd,handoff,bins,route,abi,receipt,scratch],[...files,join(bins,abi)],perlOwnerAppImage);await writeFile(join(out+".parts",abi+".json"),canonicalJson(r),{flag: "wx"});assert.deepEqual([r.route,r.abi,r.receipt,r.tools,r.callers],[route,abi,receipt,cpanResolverToolPins,callers]);assert.deepEqual(r.runs.map(v=>v.row.mode),perlProofModes);if(template)assert.equal(r.template,template);else template=r.template;const {template: ignored,...execution}=r;assert.equal(ignored,template);executions.push(execution);console.log(route+" "+abi+": stock component resolution, both XS modes, unchanged leased-iterator programs, providers and relocation passed");
	}const installed={schemaVersion: 1,product,route,scope: "independent-cpan-synchronous-iterator-installations",image: perlOwnerAppImage,opened: sha256(canonicalJson(opened)),receipt,callers,template,executions};checkStockPerlCursorReceipt(installed,opened,product,route);const raw=canonicalJson(installed);await writeFile(out,raw,{flag: "wx"});console.log("Verified independent full Perl iterator stock receipt "+sha256(raw));
}finally
{await rm(scratch,{recursive: true});}
