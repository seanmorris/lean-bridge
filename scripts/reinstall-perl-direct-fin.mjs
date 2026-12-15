/** @file Reopen both compiler passes and resolve each exact scalar-Fin CPAN pair in a source-free offline consumer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {perlDirectSpec,replayPerlDirectRoute,perlDirectFinTrial} from "./lib/candidate-perl-direct-fin-replay.mjs";
import {perlFinOriginal,perlFinBoundary,perlFinSettings} from "./lib/candidate-perl-direct-fin.mjs";
import {readDirectFinScript} from "./lib/candidate-direct-fin.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
import {stockPerlFinKeys,readStockPerlFinControl} from "./lib/stock-perl-direct-fin-keys.mjs";
const [mode,checkout,binsPath,out,...extra]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--control")&&out&&!extra.length);assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,perlOwnerAppImage);
const product=repair?workshopPackageProduct:corpusCandidate,verifier=repair?"2ed3d7461367d9a498684ac74d9abe1d595368b6":perlDirectSpec.verifier;
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-direct-fin.json",import.meta.url));
assert.equal(sha256(raw),"d5525ae10f401e3c0736909ebb6aff83643984d519d3e357aaa8109c5428fedb");const old=JSON.parse(raw);
const routes=Object.keys(perlDirectSpec.uploads),spec=repair?{...perlDirectSpec,verifier,tag: "ci/vo1224-repaired-perl-direct-fin/",uploads: Object.fromEntries(routes.map(r=>[r,["perl-direct-fin-"+r+"-"+product+"-",256]]))}:perlDirectSpec;
const origin=fetchCandidateTrialOrigin(spec,repair?{run: 49205956774,job: 151374252947}:{run: old.hosted.run,job: old.hosted.job});
const cwd=await realpath(checkout),bins=await realpath(binsPath),repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-perl-packet-client.mjs");
const git=(...a)=>execFileSync("git",a,{cwd}),blob=(rev,p)=>git("show",rev+":"+p),hash=v=>sha256(canonicalJson(v));
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const helpers=cpanConsumerModules(cwd,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]);
for(const path of helpers)assert.deepEqual(await readFile(path),blob(product,relative(cwd,path)));
const scratch=await mkdtemp(join(tmpdir(),"lb-direct-fin-stock-")),caller=join(scratch,"original.pl"),bounds=join(repo,"tests/fixtures/candidate-direct-fin/bounds.pl");
const source=readDirectFinScript("perl",blob(product,"tests/perl-fin.test.mjs").toString(),perlFinOriginal);
assert.equal(sha256(await readFile(bounds)),perlFinBoundary);await writeFile(caller,source,{flag: "wx"});
const files=[...helpers,...cpanConsumerModules(repo,[worker]),caller,bounds,"/usr/bin/cpanm","/usr/share/perl5"],roots=new Set(),groups={},records={},uploads={};
try
{
	for(const route of routes)
	{
		const a=origin.uploads[route];uploads[route]={id: a.id,bytes: a.size_in_bytes,zip: a.digest};
		await withBoundedCandidateArchive(a,null,256,async root=>{
			const v=await replayPerlDirectRoute(root,route,origin,blob,repair?{verifier,roots}:null);
			if(!repair)
{assert.deepEqual(v,old.routes[route]);assert.deepEqual(uploads[route],old.hosted.uploads[route]);}
			groups[route]=hash(v.group);const hand=join(root,"handoff"),path=join(hand,"package-set-receipt.json"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: path});assert.equal(result.receiptSha256,v.release.receipt);
			const archives=receipt.packages.map(p=>{const [a]=p.artifacts;assert.equal(p.artifacts.length,1);assert.match(a.path,/^archives\/[A-Za-z0-9.-]+\.tar\.gz$/u);return join(hand,a.path);});
			const executions=[],rows=[],interpreters={};
			for(const abi of perlProofConfigs)
{
				const r=runOfflineCpanConsumer(worker,[cwd,hand,bins,"direct-fin",abi,v.release.receipt,caller,bounds,"--signature"],
					[...files,path,path+".sha256",...archives,join(bins,abi)],perlOwnerAppImage);
				assert.deepEqual([r.suite,r.abi,r.expected,r.tools],["direct-fin",abi,v.release.receipt,cpanResolverToolPins]);
				assert.deepEqual(r.client.installs.map(x=>x.mode),perlProofModes);assert.equal(r.resolutions.length,2);
				for(const [i,row] of r.client.installs.entries())
{
					assert.equal(row.configuration,abi);assert.equal(row.resolution,hash(r.resolutions[i]));checkCpanResolution(r.resolutions[i],receipt.packages,perlFinSettings.cpan.module,r.tools);rows.push(row);
}
				interpreters[abi]=sha256(await readFile(join(bins,abi,"bin/perl")));executions.push(r);
				console.log(route+" "+abi+": both CPAN modes and both relocated Fin programs passed");
}
			const client={component: v.packages.component.archive,runtime: v.packages.runtime.archive,installs: rows};
			const proof=perlDirectFinTrial({route,pass: "stock",release: v.release,clients: {perl: client}},route,"stock",v.release,{...v.packages,interpreters});
			assert.equal(proof.semantic,v.group.trials[0].semantic);
			records[route]={...v,stock: {image: perlOwnerAppImage,entries: receipt.packages,interpreters,executions,client,proof}};
		});
	}
	assert.equal(hash(groups),origin.comparison);if(repair)assert.equal(roots.size,8);else assert.equal(origin.comparison,old.comparison);
	const result={product,verifier,scope: "independent-cpan-direct-fin-installations",parent: sha256(raw),records,uploads,hosted: origin.hosted,comparison: origin.comparison,log: origin.log},bytes=canonicalJson(result);
	if(repair)stockPerlFinKeys(old,result,new Set());else readStockPerlFinControl(old,Buffer.from(bytes));
	await writeFile(out,bytes,{flag: "wx"});console.log("Verified independent CPAN direct Fin receipt "+sha256(bytes));
}finally
{await rm(scratch,{recursive: true});}
