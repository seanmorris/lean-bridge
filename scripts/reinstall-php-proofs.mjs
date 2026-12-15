/** @file Authenticate a proof producer, then independently execute its exact native and wasm32 public packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {writePackageSetReceipt,readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {phpProofInputs,phpProofRoutes,phpProofPins} from "./lib/repaired-php-proof-inputs.mjs";
import {checkPhpProofCapture} from "./lib/repaired-php-proof-capture.mjs";
import {installPhpProofRoute} from "./lib/php-proof-install.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {openProofChecker,verifyProofRoute} from "./lib/candidate-proof-checker.mjs";
import {directProofErasureHostedLanes} from "../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import {checkDirectProofErasurePhpComponentRecords} from "../tests/helpers/direct-proof-erasure-packages.mjs";
import {checkPhpProofControl,phpProofCases} from "./lib/php-proof-keys.mjs";
const [mode,checkout,enginePath,out,...args]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--control")&&out);assert.equal(args.length,repair?2:1);
const hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),cwd=await realpath(checkout),product=repair?workshopPackageProduct:corpusCandidate;
const inputs=await phpProofInputs(cwd,product),engine=await corpusPhpEngine(enginePath),verifier="48b97366c16c5b0e20bccc8d2321ff0361f086dc",roots=new Set(),records={},groups={};
const blob=path=>execFileSync("git",["show",product+":"+path],{cwd}),environment={CHROMIUM_PATH: process.env.CHROMIUM_PATH};
const original=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/direct-proof-php.json",import.meta.url)));
assert.equal(hash(original),"3c38e524eee50ec3fcf76443df6adbfac4e5083fc648f781d80eeabefce963cd");
const output=await realpath(dirname(out));assert.equal(output,dirname(out));let provenance;
/**
 * Bind the new independent installations to their retained compiler records.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param data - Producer outputs for the selected route.
 * @param components - Published component packages by profile.
 * @param phpVersion - PHP interpreter version for this trial.
 * @param inventory - Expected installed package members.
 */
async function install(route,root,data,components,phpVersion,inventory)
{
	const handoffs={native: join(root,"handoff-native"),zend: join(root,"handoff-zend")};
	const installed=await installPhpProofRoute({route,inputs,handoffs,models: {native: data.native.model,zend: data.zend.model},components,packageSet: inventory,phpVersion,engine,blob,environment});
	records[route]={...data,components,installed};
}
if(!repair)
{
	const authRoot=await realpath(args[0]),auth=await read(join(authRoot,"acceptance.json")),{supplement,...originalAcceptance}=original;
	assert.deepEqual(auth,originalAcceptance);assert.equal(hash(auth),supplement.receipt);
	const metadata=await read(join(authRoot,"artifact.json"));assert.deepEqual([metadata.id,metadata.digest,metadata.size_in_bytes],[original.artifact.id,original.artifact.digest,original.artifact.bytes]);
	provenance={kind: "authenticated-historical-control",acceptance: hash(auth),artifact: {id: metadata.id,bytes: metadata.size_in_bytes,digest: metadata.digest},hosted: original.hosted};
	await withBoundedCandidateArchive(metadata,join(authRoot,"artifact.zip"),192,async root=>{
		const code=await openProofChecker(cwd,root),lane=directProofErasureHostedLanes.find(x=>x.key==="php");
		for(const [i,route] of phpProofRoutes.entries())
{
			const v=await verifyProofRoute(cwd,root,code,lane,["ordinary","reviewed"][i]);
			assert.equal(sha256(v.raw),original.routes[i].report);const handoff=join(v.records,"handoff"),parts={};
			for(const [name,profile,id,prefix] of [["native","php-native","native-library-v1","profiles/native/"],["zend","php-wasm","php-wasm-copied-v1","profiles/php-wasm/"]])
{
				const target=join(v.records,"handoff-"+name);await mkdir(target);const packages=v.report.receipt.packages.filter(p=>p.target===profile).map(p=>({...p,artifacts: p.artifacts.map(a=>{assert.ok(a.path.startsWith(prefix));return {...a,path: a.path.slice(prefix.length)};})}));
				for(const pkg of packages)for(const a of pkg.artifacts)
{const path=join(target,a.path);await mkdir(dirname(path),{recursive: true});await copyFile(join(handoff,prefix+a.path),path);}
				await writePackageSetReceipt({root: target,component: v.report.receipt.component,source: v.report.receipt.source,profiles: v.report.receipt.profiles.filter(p=>p.id===id),packages});
				await readVerifiedPackageSetReceipt({receiptPath: join(target,"package-set-receipt.json")});parts[name]={model: await read(join(v.records,"build-0",name==="native"?"native":"php-wasm","model.json"))};
}
			const components=await checkDirectProofErasurePhpComponentRecords(p=>readFile(join(v.records,p)),"build-0/");
			await install(route,v.records,{...parts,original: {report: sha256(v.raw),receipt: sha256(v.meta),build: v.report.builds[0],derivedSubreceipts: true}},components,"8.3.6");
}
	});
}else
{
	const spec={groups: phpProofRoutes
		, verifier
		, workflow: "repaired-php-proofs.yml"
		, tag: "ci/vo1224-repaired-php-proofs/"
		, title: "Reproduce both PHP proof releases from ordinary and reviewed sources"
		, start: "clean mixed PHP proof build"
		, finish: "Verified mixed PHP proof builds: "
		, steps: ["Check out verifier","Check out the immutable candidate","Check immutable proof inputs and prepare the native tools","Install the locked PHP-Wasm SDK","Restore the authenticated shared runtime if its upload is available","Reproduce all four mixed PHP proof builds with compiler capture",...phpProofRoutes.map(r=>"Retain "+r+" PHP proof packages and both compiler captures")]
		, uploads: Object.fromEntries(phpProofRoutes.map(r=>[r,["php-proof-builds-"+r+"-"+product+"-",192]]))};
	const origin=fetchCandidateTrialOrigin(spec,{run: Number(args[0]),job: Number(args[1])});provenance={kind: "authenticated-repaired-producer",hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: {}};
	for(const route of phpProofRoutes)
	{
		const a=origin.uploads[route];provenance.uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
		await withBoundedCandidateArchive(a,null,192,async root=>{
			const group=await read(join(root,"group.json"));assert.deepEqual([group.product,group.verifier,group.route,hash(group.sources)],[product,verifier,route,phpProofPins.sources]);
			assert.deepEqual(group.sources,inputs.sources);assert.match(group.tools.node,/^v22\./u);assert.match(group.tools.php.version,/^8\.3\.\d+$/u);
			const trials=[],stable=[];
			for(const pass of ["first","second"])
{
				const dir=join(root,pass),data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json"));checkPhpProofCapture(capture,data,roots);
				const components=await checkDirectProofErasurePhpComponentRecords(p=>readFile(join(dir,p)),"build-0/");assert.deepEqual(components,data.components);
				assert.deepEqual(await read(join(dir,"build-0/native/model.json")),data.native.model);assert.deepEqual(await read(join(dir,"build-0/php-wasm/model.json")),data.zend.model);
				trials.push({capture: hash(capture),semantic: hash(data)});stable.push({capture,data});
}
			assert.deepEqual(stable[0].data,stable[1].data);assert.deepEqual(group.trials,trials);assert.deepEqual(trials.map(t=>t.semantic),origin.builds[route]);
			for(const name of ["native","zend"])
{const v=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff-"+name,"package-set-receipt.json")});assert.deepEqual(v.receipt,stable[0].data[name].receipt);}
			groups[route]=hash(group);await install(route,root,{group,trials: stable,...stable[0].data},stable[0].data.components,group.tools.php.version,stable[0].data.zend.packageSet);
		});
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison);
}
const result={schemaVersion: 1,scope: "independent-installed-php-proof-parameter-and-signature",product,verifier,provenance,sources: inputs.sources,records};
if(repair)phpProofCases(await read(new URL("../docs/evidence/package-repair-f3376a0/php-proof-control.json",import.meta.url)),result,new Set());
else checkPhpProofControl(result);
const raw=canonicalJson(result);
await writeFile(out,raw,{flag: "wx"});console.log("Verified "+(repair?"repaired":"control")+" PHP proof installations "+sha256(raw));
