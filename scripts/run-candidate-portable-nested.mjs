/** @file Produce two clean builds per author and run installed nested-record clients outside those builds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nestedPortableHosts,nestedPortableModes,nestedPortablePaths,nestedPortableReviews,nestedPortableSources,nestedPortableTrees,portableNestedAuthor,portableNestedContract} from "./lib/candidate-portable-nested.mjs";
import {runNestedPortableClient} from "./lib/candidate-portable-nested-clients.mjs";

const [checkout,route,mode,dest,flag,...extra]=process.argv.slice(2),repair=flag==="--repair",candidate=repair?workshopPackageProduct:corpusCandidate;
assert.ok(checkout && dest && (flag===undefined||repair) && !extra.length && nestedPortableModes.includes(mode) && nestedPortablePaths.includes(route));
const cwd=await realpath(checkout),load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
assert.equal(await realpath("."),cwd);
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
const fixture="tests/fixtures/onboarding/nested-checked-records",module="NestedCheckedRecords.lean",files=["LICENSE",module,"lakefile.toml","lean-toolchain","package.json"];
const sources={},clients={},author={};const source=async p=>{const b=git("show",candidate+":"+p);assert.deepEqual(await readFile(join(cwd,p)),b);sources[p]=sha256(b);return b;};
for(const n of files)author[n]=await source(fixture+"/"+n);
const {config,review}=portableNestedAuthor(route,mode),expected=portableNestedContract(review,mode,author[module]);
for(const [host,[ext,target]] of Object.entries(nestedPortableHosts))
{
	const p="scripts/fixtures/candidate-nested-values/values."+ext,b=await readFile(new URL("../"+p,import.meta.url));
	clients[host]={source: await source("tests/fixtures/nested-checked-record-consumers/"+host+"."+ext),bounds: b};sources[p]=sha256(b);
	const label=host[0].toUpperCase()+host.slice(1),api=await load("tests/helpers/nested-checked-record-"+host+"-fixture.mjs");
	assert.deepEqual(api["nestedCheckedRecord"+label+"Review"](mode),review);assert.deepEqual(api["nestedCheckedRecord"+label+"Configuration"](route,mode),{...config,targets: {[target]: config.targets[target]}});
}
const save=(d,n,v)=>writeFile(join(d,n),canonicalJson(v),{flag: "wx"}),make=async d=>{
	await mkdir(d);for(const n of files)await writeFile(join(d,n),author[n],{flag: "wx"});
	await save(d,"lean-bridge.exports.json",config);if(route==="reviewed")await save(d,"api.binding-ir.json",review);
};
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),sourceSet=sha256(canonicalJson(sources)),reviewSha=sha256(canonicalJson(review));
assert.deepEqual([sourceSet,reviewSha],[nestedPortableSources,nestedPortableReviews[mode]]);
if(dest==="--preflight")
{
	const dir=await mkdtemp(join(tmpdir(),"nested-preflight-"));try
	{const project=join(dir,"project");await make(project);const tree=(await inspectLeanProject(project)).sourceTreeSha256;assert.equal(tree,nestedPortableTrees[route][mode]);console.log(JSON.stringify({route,mode,sourceSet,reviewSha,tree,positions: expected.positions}));}
	finally
	{await rm(dir,{recursive: true});}process.exit(0);
}
const dir=resolve(dest),handoff=join(dir,"handoff");await mkdir(dir);
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {prepareRustCorpusDependencies}=await load("tests/helpers/type-corpus-rust.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs"),{nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const env=nativeFixtureEnvironment(Object.keys(nestedPortableHosts)),floors=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(floors.length,2);
const version=bin=>execFileSync(bin,["--version"],{encoding: "utf8",env}).trim();
const tools={python: floors.map(version),ruby: version(env.LEAN_BRIDGE_RUBY),cargo: version(env.LEAN_BRIDGE_CARGO),rustc: version(env.LEAN_BRIDGE_RUSTC)};
assert.deepEqual(tools.python,["Python 3.11.18","Python 3.12.16"]);assert.match(tools.ruby,/^ruby 3\.3\.12 /u);assert.match(tools.cargo,/^cargo 1\.90\.0 /u);assert.match(tools.rustc,/^rustc 1\.90\.0 /u);
const builds=[],runs={},unavailable=[];let deps,receipt,model;
for(const pass of ["first","second"])
{
	const work=await mkdtemp(join(tmpdir(),"nested-package-")),project=join(work,"project"),release=join(work,"release");try
	{
		await make(project);const {sourceTreeSha256: tree}=await inspectLeanProject(project);assert.equal(tree,nestedPortableTrees[route][mode]);
		const product=await buildCanonicalProject({projectRoot: project,outputRoot: release,targets: Object.keys(config.targets),environment: env,cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
		const raw=await readFile(join(release,"native/component/model.json"));model=JSON.parse(raw);assert.deepEqual(portableNestedContract(model.bindingIr,mode,author[module]),expected);
		assert.deepEqual([model.bindingIrSha256,model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[product.bindingIrSha256,tree,route==="reviewed"?reviewSha:null]);
		const checked=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});receipt=checked.receipt;
		assert.equal(receipt.source.treeSha256,tree);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(config.targets).sort());
		const identity={tree,model: sha256(raw),binding: product.bindingIrSha256,receipt: checked.result.receiptSha256,archives: receipt.packages.map(p=>p.artifacts)};
		if(pass==="first")
		{
			assert.equal((await retainPackageSetEvidence(release,handoff)).receiptSha256,identity.receipt);await writeFile(join(dir,"model.json"),raw,{flag: "wx"});
			await save(dir,"lean-bridge.exports.json",config);if(route==="reviewed")await save(dir,"api.binding-ir.json",review);
			const vendor=join(dir,"vendor"),record=await prepareRustCorpusDependencies({rustRoot: join(release,"native/rust"),directory: work,handoff: vendor,environment: env});
			await save(vendor,"dependencies.json",record);deps={record,path: join(vendor,record.archive)};
		}
		else assert.deepEqual(identity,builds[0]);builds.push(identity);console.log(route,mode,pass,"nested package set",identity.receipt);
	}
	finally
	{await rm(work,{recursive: true});}await assert.rejects(stat(work),{code: "ENOENT"});
}
for(const [profile,[,target]] of Object.entries(nestedPortableHosts))try
{
	const pkg=receipt.packages.find(p=>p.target===target),run=python=>runNestedPortableClient({load,profile,env,pkg,handoff,deps,mode,route,dir,python,model,repair,...clients[profile]});
	if(profile==="python")
	{
		const rows=[];for(const bin of floors)rows.push(await run(bin));assert.deepEqual(rows.map(r=>r.version),["3.11.18","3.12.16"]);assert.deepEqual(rows[0].requires,rows[1].requires);
		assert.equal(rows[1].dependency,null);if(rows[0].dependency)
		{
			const d=rows[0].dependency,b=await readFile(join(process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS,d.version,d.archive));
			assert.equal(sha256(b),d.sha256);assert.equal(b.length,d.bytes);await writeFile(join(dir,d.archive),b,{flag: "wx"});
		}
		runs.python=rows;
	}
	else runs[profile]=await run();console.log(route,mode,profile,"installed nested observations",sha256(canonicalJson(runs[profile])));
}
catch(error)
{unavailable.push(profile);delete runs[profile];console.error(route,mode,profile,error);}
const comparison={schemaVersion: 1,candidate,verifier,route,mode,sourceSet,sources,reviewSha,expected,builds,tools,runs,unavailable};
await save(dir,"comparison.json",comparison);console.log(route,mode,"nested installed receipt",sha256(canonicalJson(comparison)));clean();
if(unavailable.length)process.exitCode=1;
