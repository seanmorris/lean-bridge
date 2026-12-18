/** @file Reopen an authenticated Perl checked release and exercise all four actual Perl ABIs in offline stock consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {openStockPerlChecked} from "./lib/stock-perl-checked.mjs";
import {perlCheckedContracts} from "./lib/perl-checked-contract.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
import {stockPerlCheckedSpecs,stockPerlCheckedInterpreters,stockPerlCheckedCallers} from "./lib/stock-perl-checked-program.mjs";
import {checkStockPerlCheckedReceipt} from "./lib/stock-perl-checked-installs.mjs";
const [mode,checkout,staged,binsPath,kind,route,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out&&!extra.length);assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,perlOwnerAppImage);
const cwd=await realpath(checkout),bins=await realpath(binsPath),product=repair?workshopPackageProduct:corpusCandidate,repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-perl-checked-client.mjs"),git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const data=JSON.parse(await readFile(join(staged,repair?"first/data.json":"data.json"))),handoff=join(staged,"handoff"),opened=await openStockPerlChecked(handoff,data,kind,route),spec=perlCheckedContracts()[kind],s=stockPerlCheckedSpecs[kind],caller=join(cwd,"tests/fixtures/callback-"+kind+"-consumers/perl.pl"),boundary=join(repo,"tests/fixtures/candidate-perl-checked/"+kind+"-boundary.pl"),observer=join(repo,"tests/fixtures/candidate-perl-checked/observe.pl");assert.equal(sha256(await readFile(caller)),spec.callers.perl);
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.deepEqual(receipt,data.receipt);assert.equal(result.receiptSha256,spec.releases[route].receipt);
const helpers=cpanConsumerModules(cwd,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]);for(const path of [...helpers,caller])assert.deepEqual(await readFile(path),git("show",product+":"+relative(cwd,path)));
const interpreterPins=stockPerlCheckedInterpreters;assert.equal(sha256(await readFile(boundary)),stockPerlCheckedCallers[kind]);assert.equal(sha256(await readFile(observer)),stockPerlCheckedCallers.observer);
const files=[...helpers,...cpanConsumerModules(repo,[worker]),caller,boundary,observer,"/usr/bin/cpanm","/usr/share/perl5",join(handoff,"package-set-receipt.json"),join(handoff,"package-set-receipt.json.sha256"),...receipt.packages.map(p=>join(handoff,p.artifacts[0].path))],executions=[];
// Retain each actual process result before aggregate validation, so a verifier error
// cannot erase successful expensive observations. Only the final receipt is accepted.
await mkdir(out+".parts");
for(const [i,abi] of perlProofConfigs.entries())
{
	const command=join(bins,abi,"bin/perl");assert.equal(sha256(await readFile(command)),interpreterPins[i]);const r=runOfflineCpanConsumer(worker,[cwd,handoff,bins,kind,abi,result.receiptSha256,caller,boundary,observer],[...files,join(bins,abi)],perlOwnerAppImage);assert.deepEqual([r.kind,r.abi,r.expected,r.tools],[kind,abi,result.receiptSha256,cpanResolverToolPins]);assert.deepEqual(r.client.installs.map(row=>row.mode),perlProofModes);assert.equal(r.resolutions.length,2);assert.equal(r.traces.length,2);
	for(const [j,row] of r.client.installs.entries())
	{
		assert.deepEqual([row.configuration,row.interpreter.executableSha256,row.caller,row.probe,row.observer],[abi,interpreterPins[i],spec.callers.perl,sha256(await readFile(boundary)),sha256(await readFile(observer))]);assert.deepEqual(row.cold,row.relocated);assert.deepEqual(row.cold.map(v=>v.outcome),[s.original,s.boundary]);assert.equal(row.resolution,sha256(canonicalJson(r.resolutions[j])));checkCpanResolution(r.resolutions[j],receipt.packages,s.module,r.tools);
	}await writeFile(join(out+".parts",abi+".json"),canonicalJson(r),{flag: "wx"});executions.push(r);console.log(kind+"/"+route+" "+abi+": both CPAN modes, actual loaded providers and relocated public callers passed");
}
const installed={schemaVersion: 1,product,kind,route,scope: "independent-cpan-checked-installations",image: perlOwnerAppImage,opened: sha256(canonicalJson(opened)),receipt: result.receiptSha256,callers: {original: spec.callers.perl,boundary: sha256(await readFile(boundary)),observer: sha256(await readFile(observer))},executions};checkStockPerlCheckedReceipt(installed,opened,product,kind,route);const resultBytes=canonicalJson(installed);await writeFile(out,resultBytes,{flag: "wx"});console.log("Verified stock Perl checked receipt "+sha256(resultBytes));
