/** @file Run exact StructuralSubtypes CPAN archives on four actual Perl ABIs in offline source-free stock consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,relative} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {adaptSubtypeCaller} from "./lib/candidate-direct-subtype.mjs";
import {openStockPerlDirectSubtype} from "./lib/stock-perl-direct-subtype.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {stockPerlCheckedInterpreters} from "./lib/stock-perl-checked-program.mjs";
import {checkStockPerlDirectSubtypeReceipt,perlDirectSubtypeCallers} from "./lib/stock-perl-direct-subtype-installs.mjs";
const [mode,checkout,staged,binsPath,route,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out&&!extra.length);assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,perlOwnerAppImage);const cwd=await realpath(checkout),bins=await realpath(binsPath),product=repair?workshopPackageProduct:corpusCandidate,repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-perl-direct-subtype-client.mjs"),git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const data=JSON.parse(await readFile(join(staged,repair?"first/data.json":"data.json"))),handoff=join(staged,"handoff"),opened=await openStockPerlDirectSubtype(handoff,data,route),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.deepEqual(receipt,data.receipt);assert.equal(result.receiptSha256,opened.facts.receipt);const helpers=cpanConsumerModules(cwd,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]),original="tests/fixtures/structural-subtype-consumers/perl.pl";for(const path of [...helpers,join(cwd,original)])assert.deepEqual(await readFile(path),git("show",product+":"+relative(cwd,path)));const source=adaptSubtypeCaller(await readFile(join(cwd,original)),route),bounds=adaptSubtypeCaller(await readFile(join(repo,"tests/fixtures/candidate-direct-subtype/boundary.pl")),route),observer=join(repo,"tests/fixtures/candidate-perl-direct-subtype/ObserveProviders.pm"),callers=perlDirectSubtypeCallers(route),scratch=await mkdtemp(join(tmpdir(),"lb-direct-subtype-stock-"));try
{
	const caller=join(scratch,"consumer.pl"),boundary=join(scratch,"boundary.pl");assert.deepEqual([sha256(source),sha256(bounds),sha256(await readFile(observer))],[callers.original,callers.boundary,callers.observer]);await writeFile(caller,source,{flag: "wx"});await writeFile(boundary,bounds,{flag: "wx"});const files=[...helpers,...cpanConsumerModules(repo,[worker]),caller,boundary,observer,"/usr/bin/cpanm","/usr/share/perl5",join(handoff,"package-set-receipt.json"),join(handoff,"package-set-receipt.json.sha256"),...receipt.packages.map(p=>join(handoff,p.artifacts[0].path))],executions=[];await mkdir(out+".parts");for(const [i,abi] of perlProofConfigs.entries())
	{
		const command=join(bins,abi,"bin/perl");assert.equal(sha256(await readFile(command)),stockPerlCheckedInterpreters[i]);const r=runOfflineCpanConsumer(worker,[cwd,handoff,bins,route,abi,result.receiptSha256,caller,boundary,observer],[...files,join(bins,abi)],perlOwnerAppImage);assert.deepEqual([r.route,r.abi,r.expected,r.tools],[route,abi,result.receiptSha256,cpanResolverToolPins]);assert.deepEqual(r.client.installs.map(row=>row.mode),perlProofModes);await writeFile(join(out+".parts",abi+".json"),canonicalJson(r),{flag: "wx"});executions.push(r);console.log(route+" "+abi+": full direct Subtype programs, both CPAN modes, actual providers and relocation passed");
	}const installed={schemaVersion: 1,product,route,scope: "independent-cpan-direct-subtype-installations",image: perlOwnerAppImage,opened: sha256(canonicalJson(opened)),receipt: result.receiptSha256,callers,executions};checkStockPerlDirectSubtypeReceipt(installed,opened,product,route);const raw=canonicalJson(installed);await writeFile(out,raw,{flag: "wx"});console.log("Verified independent full direct Subtype stock receipt "+sha256(raw));
}finally
{await rm(scratch,{recursive: true});}
