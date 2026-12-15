/** @file Authenticate both CPAN proof compiler builds, then independently install exact archives on all four ABIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {repairedPerlProofInputs,repairedPerlProofPins,repairedPerlProofRoutes,checkPerlProofTools} from "./lib/repaired-perl-proof-inputs.mjs";
import {checkRepairedPerlProofCapture} from "./lib/repaired-perl-proof-capture.mjs";
import {openPerlProofPackages,installPerlProofPackages} from "./lib/perl-proof-install.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {cpanConsumerModules} from "./lib/repaired-perl-tariff-container.mjs";
import {openProofChecker,verifyProofRoute} from "./lib/candidate-proof-checker.mjs";
import {directProofErasureHostedLanes} from "../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import {checkDirectProofErasureNativeComponentRecords} from "../tests/helpers/direct-proof-erasure-packages.mjs";
import {checkPerlProofControl,perlProofCases} from "./lib/perl-proof-keys.mjs";
const [mode,checkout,binPath,out,...args]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out);assert.equal(args.length,repair?2:1);
const product=repair?workshopPackageProduct:corpusCandidate,cwd=await realpath(checkout),bins=await realpath(binPath),repo=fileURLToPath(new URL("../",import.meta.url)),verifier=repair?"4d5c84abfd7b29b01684b37a9cb5c13507976fae":"de600cdf37f34fe527fb2f5eeccf2cea2fcf6e71";
const hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),inputs=await repairedPerlProofInputs(cwd,product),roots=new Set(),records={},groups={};
const old=await read(new URL("../docs/evidence/candidate-226b7fe8/perl-proof-four-abi.json",import.meta.url));assert.equal(hash(old),"2dc142839a00e7ff7dd5c5a77c84f155a16a33261239557262af396b0e613d2b");
const worker=join(repo,"scripts/stock-perl-packet-client.mjs"),scratch=await mkdtemp(join(tmpdir(),"lb-stock-proof-")),caller=join(scratch,"original.pl"),bounds=join(repo,"tests/fixtures/candidate-perl-proof/boundary.pl");
const helpers=cpanConsumerModules(cwd,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]);
for(const p of helpers)assert.deepEqual(await readFile(p),execFileSync("git",["show",product+":"+relative(cwd,p)],{cwd}));
const files=[...helpers,...cpanConsumerModules(repo,[worker]),caller,bounds,"/usr/bin/cpanm","/usr/share/perl5"];await writeFile(caller,inputs.client,{flag: "wx"});
let provenance;
/**
 * Join a fresh source-free installed matrix to its archived source model and retained compiler facts.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param receipt - Authenticated package receipt.
 * @param data - Producer outputs for the selected route.
 * @param component - Published component package.
 */
async function install(route,root,receipt,data,component)
{
	const opened=await openPerlProofPackages(root,receipt,data.model,component,route),stock=await installPerlProofPackages({cwd,bins,handoff: root,receipt,receiptSha: hash(receipt),caller,bounds,worker,files,opened,source: inputs.client,boundary: inputs.bounds});
	records[route]={...data,component,receipt,opened,stock};
}
try
{
	if(!repair)
	{
		const auth=await realpath(args[0]);assert.deepEqual(await read(join(auth,"acceptance.json")),old);const metadata=await read(join(auth,"artifact.json"));
		assert.deepEqual([metadata.id,metadata.size_in_bytes,metadata.digest],[old.hosted.artifact.id,old.hosted.artifact.bytes,old.hosted.artifact.apiDigest]);
		provenance={kind: "authenticated-historical-control",receipt: hash(old),hosted: old.hosted,artifact: {id: metadata.id,bytes: metadata.size_in_bytes,digest: metadata.digest}};
		await withBoundedCandidateArchive(metadata,join(auth,"artifact.zip"),192,async root=>{
			const code=await openProofChecker(cwd,root),lane=directProofErasureHostedLanes.find(l=>l.key==="language-perl");
			for(const [i,route] of repairedPerlProofRoutes.entries())
{
				const legacy=["ordinary","reviewed"][i],v=await verifyProofRoute(cwd,root,code,lane,legacy);assert.equal(sha256(v.raw),old.routes[i].report);
				const model=await read(join(v.records,"build-0/model.json")),component=await checkDirectProofErasureNativeComponentRecords(p=>readFile(join(v.records,p)),"build-0/");
				await install(route,join(v.records,"handoff"),v.report.receipt,{model,original: {build: v.report.builds[0],report: sha256(v.raw),receipt: sha256(v.meta)}},component);
}
		});
	}else
	{
		const spec={
			verifier
			, groups: repairedPerlProofRoutes
			, workflow: "repaired-perl-proofs.yml"
			, tag: "ci/vo1224-repaired-perl-proofs/"
			, title: "Build both proof CPAN archives twice with all four Perl ABIs"
			, start: "clean four-ABI Perl proof build"
			, finish: "Verified four-ABI Perl proof builds: "
			, steps: ["Check out the verifier","Check out the immutable candidate","Check immutable proof inputs and install pinned Lean","Verify or build four version and threading combinations","Capture both cold proof builds for both author routes",...repairedPerlProofRoutes.map(r=>"Retain "+r+" CPAN proof archives and both compiler captures")]
			, uploads: Object.fromEntries(repairedPerlProofRoutes.map(r=>[r,["perl-proof-builds-"+r+"-"+product+"-",192]]))};
		const origin=fetchCandidateTrialOrigin(spec,{run: Number(args[0]),job: Number(args[1])});provenance={kind: "authenticated-repaired-producer",hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: {}};
		for(const route of repairedPerlProofRoutes)
		{
			const a=origin.uploads[route];provenance.uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
			await withBoundedCandidateArchive(a,null,192,async root=>{
				const group=await read(join(root,"group.json"));assert.deepEqual([group.product,group.verifier,group.route,group.sources],[product,verifier,route,inputs.sources]);assert.equal(hash(group.sources),repairedPerlProofPins.sources);
				checkPerlProofTools(group.tools);
				const trials=[];
				for(const pass of ["first","second"])
{
					const dir=join(root,pass),data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json"));checkRepairedPerlProofCapture(capture,data,roots);
					const component=await checkDirectProofErasureNativeComponentRecords(p=>readFile(join(dir,p)),"build-0/native/");assert.deepEqual(component,data.component);assert.deepEqual(await read(join(dir,"build-0/native/model.json")),data.model);trials.push({capture,data});
}
				assert.deepEqual(trials[0].data,trials[1].data);assert.deepEqual(group.trials,trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)})));assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[route]);
				const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});assert.deepEqual(receipt,trials[0].data.receipt);
				groups[route]=hash(group);await install(route,join(root,"handoff"),receipt,{group,trials,...trials[0].data},trials[0].data.component);
				for(const role of ["component","runtime"])assert.deepEqual(records[route].opened[role].manifest,trials[0].data.packages[role]);
			});
		}
		assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison);
	}
	const result={schemaVersion: 1,scope: "independent-installed-four-abi-perl-proof",product,verifier,sources: inputs.sources,provenance,records};
	if(repair)perlProofCases(await read(new URL("../docs/evidence/package-repair-f3376a0/perl-proof-control.json",import.meta.url)),result,new Set());else checkPerlProofControl(result);
	const raw=canonicalJson(result);
	await writeFile(out,raw,{flag: "wx"});console.log("Verified "+(repair?"repaired":"control")+" independent CPAN proof installations "+sha256(raw));
}finally
{await rm(scratch,{recursive: true});}
