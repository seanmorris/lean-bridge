/** @file Build two exact native package sets; install them offline and run actual recursive and nested alias calls. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {checkPortableRecursiveResult,portableRecursiveContract,recursiveBoundary,recursivePortableHosts as hosts,recursivePortableReview,recursivePortableSources,recursivePortableTrees} from "./lib/candidate-portable-recursive.mjs";

const [checkout,route,dest,mode,...extra]=process.argv.slice(2);assert.ok(checkout && ["ordinary","reviewed"].includes(route) && dest && (!mode||mode==="--repair") && !extra.length);
const repair=mode==="--repair",candidate=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();assert.equal(await realpath("."),cwd);
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const review=nativeRecursiveCallableReviewedIr(),reviewSha=sha256(canonicalJson(review)),contract=portableRecursiveContract(review);
const targets=Object.fromEntries(Object.values(hosts).map(([,h])=>[h,{name: "structured-api",version: "1.0.0"}]));
const config={schemaVersion: 1,modules: ["Structured"],targets,...route==="ordinary"?{exports,arities}:{}};
const sources={},clients={},author={},fixture="tests/fixtures/onboarding/structured-callables/",consumers="tests/fixtures/structured-callable-consumers/";
const blob=async p=>{const b=git("show",candidate+":"+p);assert.deepEqual(await readFile(p),b);sources[p]=sha256(b);return b;};
for(const n of ["Structured.lean","lean-toolchain","lakefile.toml","package.json"])author[n]=await blob(fixture+n);
const text=author["Structured.lean"].toString();assert.equal(text.split("end Structured").length,2);
author["Structured.lean"]=text.replace("end Structured",(await blob(consumers+"wit-aliases.lean")).toString()+"\nend Structured");
for(const [host,[ext]] of Object.entries(hosts))
{
	const p="scripts/fixtures/candidate-portable-recursive/bounds."+ext,bounds=await readFile(new URL("../"+p,import.meta.url));sources[p]=sha256(bounds);
	const support=host==="rust"?{}:{[host+"-values."+ext]: await blob(consumers+host+"-values."+ext)};
	clients[host]={source: await blob(consumers+host+"-recursive."+ext),bounds,support};
}
const sourceSet=sha256(canonicalJson(sources)),save=(dir,file,obj)=>writeFile(join(dir,file),canonicalJson(obj),{flag: "wx"});
assert.deepEqual([sourceSet,reviewSha],[recursivePortableSources,recursivePortableReview]);
const make=async dir=>{
	await mkdir(dir);for(const [n,b] of Object.entries(author))await writeFile(join(dir,n),b,{flag: "wx"});await save(dir,"lean-bridge.exports.json",config);
	if(route==="reviewed")await save(dir,"structured.binding-ir.json",review);
	const tree=(await inspectLeanProject(dir)).sourceTreeSha256;assert.equal(tree,recursivePortableTrees[route]);return tree;
};
if(dest==="--preflight")
{
	const root=await mkdtemp(join(tmpdir(),"recursive-preflight-"));try
	{console.log(JSON.stringify({route,tree: await make(join(root,"author")),sourceSet,reviewSha,contract}));}
	finally
	{await rm(root,{recursive: true});}process.exit(0);
}
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{prepareRustCorpusDependencies}=await load("tests/helpers/type-corpus-rust.mjs");
const dir=resolve(dest),handoff=join(dir,"handoff");await mkdir(dir);const env=nativeFixtureEnvironment(Object.keys(hosts)),floors=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);
const version=bin=>execFileSync(bin,["--version"],{encoding: "utf8",env}).trim(),tools={python: floors.map(version),ruby: version(env.LEAN_BRIDGE_RUBY),rustc: version(env.LEAN_BRIDGE_RUSTC),cargo: version(env.LEAN_BRIDGE_CARGO)};
assert.deepEqual(tools.python,["Python 3.11.18","Python 3.12.16"]);assert.match(tools.ruby,/^ruby 3\.3\.12 /u);assert.match(tools.rustc,/^rustc 1\.90\.0 /u);assert.match(tools.cargo,/^cargo 1\.90\.0 /u);
const builds=[],runs={},unavailable=[];let deps,receipt;
for(const pass of ["first","second"])
{
	const work=await mkdtemp(join(tmpdir(),"portable-recursive-build-")),project=join(work,"author"),release=join(work,"release");try
	{
		const tree=await make(project),product=await buildCanonicalProject({projectRoot: project,outputRoot: release,targets: Object.keys(targets),environment: env,cache: {policy: "off",directory: null}});
		const raw=await readFile(join(release,"native/component/model.json")),model=JSON.parse(raw);assert.deepEqual(portableRecursiveContract(model.bindingIr),contract);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
		assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[tree,route==="reviewed"?reviewSha:null]);
		const verified=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});receipt=verified.receipt;
		assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(targets).sort());assert.equal(receipt.source.treeSha256,tree);
		const identity={tree,model: sha256(raw),binding: product.bindingIrSha256,receipt: verified.result.receiptSha256,archives: receipt.packages.map(p=>p.artifacts)};
		if(pass==="first")
		{
			assert.equal((await retainPackageSetEvidence(release,handoff)).receiptSha256,identity.receipt);await writeFile(join(dir,"model.json"),raw,{flag: "wx"});
			await save(dir,"lean-bridge.exports.json",config);if(route==="reviewed")await save(dir,"structured.binding-ir.json",review);
			const vendor=join(dir,"vendor"),record=await prepareRustCorpusDependencies({rustRoot: join(release,"native/rust"),directory: work,handoff: vendor,environment: env});
			await save(vendor,"dependencies.json",record);deps={record,path: join(vendor,record.archive)};
		}
		else assert.deepEqual(identity,builds[0]);builds.push(identity);console.log(route,pass,"portable recursive package set",identity.receipt);
	}
	finally
	{await rm(work,{recursive: true});}
}
for(const [profile,[,target]] of Object.entries(hosts))try
{
	const {source,bounds,support}=clients[profile],pkg=receipt.packages.find(p=>p.target===target);
	const policy={module: "lean_structured",resolvePython: true,parseResult: out=>checkPortableRecursiveResult(profile,out),support,boundary: recursiveBoundary,success: "recursive-rust-ok",checks: 2349};
	const run=python=>runLanguageFinClient({load,profile,pkg,source,bounds,deps,env,handoff,python,policy,...repair?{requestName: "structured-api"}:{}});
	if(profile==="python")
	{
		const rows=[];for(const python of floors)rows.push(await run(python));assert.deepEqual(rows.map(r=>r.version),["3.11.18","3.12.16"]);assert.equal(rows[1].dependency,null);
		const d=rows[0].dependency;if(d)
		{const b=await readFile(join(process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS,d.version,d.archive));assert.deepEqual([sha256(b),b.length],[d.sha256,d.bytes]);await writeFile(join(dir,d.archive),b,{flag: "wx"});}
		runs.python=rows;
	}
	else runs[profile]=await run();console.log(route,profile,"installed recursive clients",sha256(canonicalJson(runs[profile])));
}
catch(error)
{delete runs[profile];unavailable.push(profile);console.error(route,profile,error);}
const comparison={schemaVersion: 1,candidate,verifier,route,reviewSha,sourceSet,sources,contract,builds,tools,runs,unavailable};
await save(dir,"comparison.json",comparison);console.log(route,"portable recursive comparison",sha256(canonicalJson(comparison)));clean();if(unavailable.length)process.exitCode=1;
