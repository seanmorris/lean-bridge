/** @file Reopen each release, run real stock CPAN installs by module name, and save each finished route separately. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {perlPacketInputs,perlPacketPins,perlPacketSites,perlPacketSpec} from "./lib/candidate-perl-packet-fields.mjs";
import {checkPacketRecords,checkPacketTrial,openOriginalPerlHandoff,openPacketOriginals,packetOrigin,packetSpec} from "./lib/candidate-perl-packet-replay.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {checkRepairedPacketPair,earlierPerlPackets} from "./lib/repaired-perl-packet-builds.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
import {checkStockPacketApplication} from "./lib/stock-perl-packet-evidence.mjs";
import {repairedStockPacketOrigin,repairedStockPacketVerifier} from "./lib/stock-perl-packet-batch.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [kitPath,binsPath,outPath,mode,...filter]=process.argv.slice(2),repair=mode==="--repair";
assert.ok(outPath&&(repair||mode==="--control")&&(!filter.length||filter.length===2),"Expected product checkout, four Perl prefixes, existing output directory, --control|--repair [SUITE ROUTE]");
const kit=await realpath(kitPath),bins=await realpath(binsPath),out=await realpath(outPath),repo=fileURLToPath(new URL("../",import.meta.url));
const product=repair?workshopPackageProduct:corpusCandidate,verifier=repair?repairedStockPacketVerifier:packetSpec.verifier;
const git=(...args)=>execFileSync("git",args,{cwd: kit});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const hash=v=>sha256(canonicalJson(v)),old=await earlierPerlPackets(),spec=repair?{...packetSpec
	, verifier,tag: "ci/vo1224-repaired-perl-packet-fields/"
	, uploads: Object.fromEntries(Object.keys(packetSpec.uploads).map(k=>[k,["perl-packet-fields-"+k+"-"+product+"-",128]]))}:packetSpec;
const ids=repair?repairedStockPacketOrigin:packetOrigin,origin=fetchCandidateTrialOrigin(spec,ids);
const roots=new Set(),worker=join(repo,"scripts/stock-perl-packet-client.mjs"),image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
assert.equal(image,perlOwnerAppImage);if(filter.length)
{assert.ok(Object.hasOwn(perlPacketPins,filter[0]));assert.ok(spec.groups.includes(filter[1]));}
if(!repair)assert.deepEqual([origin.hosted,origin.log,origin.comparison],[old.hosted,old.log,old.comparison]);
const helpers=cpanConsumerModules(kit,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]);
for(const p of helpers)assert.deepEqual(await readFile(p),git("show","HEAD:"+relative(kit,p)));
const files=[...helpers,...cpanConsumerModules(repo,[worker]),"/usr/bin/cpanm","/usr/share/perl5"];
const name="package-set-receipt.json",short={compounds: "compound",aliases: "alias",variants: "variant"};
for(const suite of Object.keys(perlPacketPins))
{
	if(filter.length&&filter[0]!==suite)continue;
	const inputs=await perlPacketInputs(kit,suite,product),pins=perlPacketPins[suite],groups={};
	const caller=join(kit,"tests/fixtures/"+short[suite]+"-consumers/perl.pl"),probe=join(repo,"tests/fixtures/candidate-perl-packet-fields",suite+".pl");
	assert.deepEqual(await readFile(caller),inputs.client.perl);assert.deepEqual(await readFile(probe),inputs.bounds.perl);
	for(const route of spec.groups)
	{
		if(filter.length&&filter[1]!==route)continue;
		const target=join(out,suite+"-"+route+".json");await assert.rejects(lstat(target),{code: "ENOENT"});
		const scratch=await mkdtemp(join(tmpdir(),"lb-packet-author-")),ref=old.records[suite][route];
		try
		{
			const author=join(scratch,"project"),cfg=await inputs.configure(author,route),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");
			assert.equal((await inspectLeanProject(author)).sourceTreeSha256,pins.trees[route]);await rm(author,{recursive: true});await assert.rejects(lstat(author),{code: "ENOENT"});
			const a=origin.uploads[suite+"-"+route],upload={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
			if(!repair)assert.deepEqual(upload,ref.upload);
			const r=await withBoundedCandidateArchive(a,null,repair?128:256,async root=>{
				let pack,captures=[];const hand=join(root,repair?"handoff":"second-handoff");
				if(!repair)
{
					pack=await openPacketOriginals(suite,route,root,origin,inputs,cfg);
					assert.deepEqual([pack.group,pack.release,pack.packages,pack.originals],[ref.group,ref.release,ref.packages,ref.originals]);
}else
{
					const group=await readTrialJson(join(root,"group.json")),trials=[];
					await assertTrialNames(root,["group.json","handoff","first","second"]);
					for(const pass of ["first","second"])
{
						const dir=join(root,pass);await assertTrialNames(dir,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json","records",...route==="reviewed-ir"?["api.binding-ir.json"]:[]]);
						assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),cfg);
						if(route==="reviewed-ir")assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),inputs.review);
						const p=await openOriginalPerlHandoff(hand,dir,route,inputs,group.tools,pins,inputs.settings.cpan,m=>{
							const sites=perlPacketSites(suite,m.bindingIr);assert.deepEqual(sites,inputs.sites);return sites;
						});
						if(pack)assert.deepEqual(pack,p);else pack=p;
						const t=await readTrialJson(join(dir,"trial.json"));await checkPacketRecords(suite,t,dir,p.opened,inputs,p.packages);trials.push(t);
}
					captures=checkRepairedPacketPair(suite,route,ref,group,trials,inputs,cfg,roots,verifier);
					assert.deepEqual(pack.release,ref.release);assert.deepEqual(pack.packages,{...ref.packages,interpreters: group.tools.executables});
					pack.group=group;pack.originals=Object.fromEntries(trials.map(t=>[t.pass,t.clients.perl]));
}
				assert.deepEqual(pack.group.trials.map(t=>t.semantic),origin.builds[suite][route]);groups[route]=hash(pack.group);
				const pkgs=pack.receipt.packages,requested="LeanBridge::"+perlPacketSpec(suite).module,stock=[],interpreters={},rows=[];
				const archives=pkgs.map(p=>{assert.match(p.artifacts[0].path,/^archives\/[A-Za-z0-9.-]+\.tar\.gz$/u);return join(hand,p.artifacts[0].path);});
				for(const abi of perlProofConfigs)
{
					const result=runOfflineCpanConsumer(worker,[kit,hand,bins,suite,abi,pack.release.receipt,caller,probe],
						[...files,caller,probe,join(hand,name),join(hand,name+".sha256"),...archives,join(bins,abi)],image);
					assert.deepEqual([result.suite,result.abi,result.tools,result.expected],[suite,abi,cpanResolverToolPins,pack.release.receipt]);
					const c=result.client;assert.deepEqual(c.installs.map(row=>row.mode),perlProofModes);assert.equal(result.resolutions.length,2);
					assert.deepEqual([c.component,c.runtime],[ref.packages.component.archive,ref.packages.runtime.archive]);
					for(const [i,row] of c.installs.entries())
{
						const resolution=result.resolutions[i];assert.equal(row.resolution,hash(resolution));assert.equal(row.configuration,abi);
						checkCpanResolution(resolution,pkgs,requested,result.tools);rows.push(row);
}
					interpreters[abi]=sha256(await readFile(join(bins,abi,"bin/perl")));stock.push({abi,tools: result.tools,resolutions: result.resolutions});
					console.log("Stock CPAN installed and moved:",suite,route,abi,"both XS modes");
}
				const client={component: ref.packages.component.archive,runtime: ref.packages.runtime.archive,installs: rows};
				const trial=checkPacketTrial(suite,{route,pass: "stock",release: pack.release,clients: {perl: client}},route,"stock",pack.release,{...pack.packages,interpreters},inputs);
				assert.equal(trial.semantic,ref.group.trials[0].semantic);
				return {
					product
					, verifier
					, scope: "stock-cpan-packet-fields"
					, suite
					, route
					, upload
					, hosted: origin.hosted
					, log: origin.log
					, comparison: origin.comparison[suite]
					, group: pack.group,captures
					, ...repair?{cfg}:{}
					, release: pack.release
					, packages: pack.packages
					, originals: pack.originals
					, entries: pkgs
					, image
					, interpreters
					, stock
					, client
					, trial};
			});
			checkStockPacketApplication(r,ref,inputs);await writeFile(target,canonicalJson(r),{flag: "wx"});
		}finally
		{await rm(scratch,{recursive: true});}
	}if(!filter.length)assert.equal(hash(groups),origin.comparison[suite]);
}
if(repair)assert.equal(roots.size,filter.length?4:24);
