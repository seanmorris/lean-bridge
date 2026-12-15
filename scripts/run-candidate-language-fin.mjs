/** @file Build one canonical callback Fin package set for Python, Ruby and Rust, twice per author route. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {finBoundaryOutput,finLanguages,finLanguageRoutes,finLanguageTrees,languageFinContract} from "./lib/candidate-language-fin.mjs";
import {finReplayLane} from "./lib/candidate-fin-replay-lanes.mjs";
import {checkNamedPortableFin,stockPortableFinReview} from "./lib/stock-portable-fin-reviews.mjs";
import {managedSignatureColdBuild} from "./lib/managed-signature-cold-build.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {optionRepliesFixture,optionRepliesReview,optionRepliesConfig,optionReplyContract,optionReplyTrees,optionReplyClient} from "./lib/candidate-fin-option-replies.mjs";
import {portableChecked,portableCheckedClient,portableCheckedContract,readPortableCheckedReview} from "./lib/candidate-portable-checked.mjs";
import {checkedCallbackCases} from "./lib/candidate-npm-checked-positions.mjs";

const args=process.argv.slice(2),flag=args[0]==="--successor",repairFin=args[0]==="--repair-fin",mode=process.env.LEAN_BRIDGE_CHECKED_MODE;
if(repairFin)assert.equal(mode,undefined);
assert.ok(mode===undefined || ["successor","historical"].includes(mode));assert.ok(!(flag && mode==="historical"));
const successor=flag || mode==="successor",candidate=successor||repairFin?workshopPackageProduct:corpusCandidate;
const [checkout,dest,...rest]=flag||repairFin?args.slice(1):args;assert.ok(checkout && dest && !rest.length);
const cwd=await realpath(checkout),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);assert.equal(await realpath(process.cwd()),cwd);
const load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const suite=process.env.LEAN_BRIDGE_FIN_SUITE??"language-fin",checked=Object.hasOwn(portableChecked,suite)?portableChecked[suite]:null;
if(successor)assert.ok(checked,"Fixed-product stock installs currently cover the two reviewed callback suites");
if(repairFin)assert.ok(["option-fin","language-fin"].includes(suite));
assert.ok(checked || ["language-fin","option-fin"].includes(suite));const optional=suite==="option-fin",packageName=checked?.name??(optional?"finreplies":"reviewedcallbacks");
const {callbackFinConfiguration,callbackFinFixture,callbackFinReviewedIr}=await load("tests/helpers/callback-fin-fixture.mjs");
const helper=checked?await load("tests/helpers/"+suite+"-fixture.mjs"):null;
const fixture=checked?helper[checked.helper+"Fixture"]:optional?optionRepliesFixture:callbackFinFixture,treesByRoute=checked?.trees??(optional?optionReplyTrees:finLanguageTrees);
const expectedContract=checked?ir=>portableCheckedContract(suite,ir):optional?optionReplyContract:languageFinContract,configuration=checked?helper[checked.helper+"Configuration"]:optional?optionRepliesConfig:callbackFinConfiguration;
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs"),{prepareRustCorpusDependencies}=await load("tests/helpers/type-corpus-rust.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const review=repairFin?await stockPortableFinReview(suite):checked?await readPortableCheckedReview(suite,process.env.LEAN_BRIDGE_CALLBACK_REVIEW):optional?optionRepliesReview():callbackFinReviewedIr(),contract=expectedContract(review),sources={},clients={};
const files=git("ls-tree","-r","--name-only",candidate,"--",fixture).toString().trim().split("\n");
assert.deepEqual(files.map(p=>basename(p)).sort(),["LICENSE",checked?checkedCallbackCases[suite].module+".lean":optional?"FinReplies.lean":"ReviewedCallbacks.lean","lakefile.toml","lean-toolchain","package.json"].sort());
const blob=async p=>{const b=git("show",candidate+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
for(const p of files) await blob(p);
const profiles=Object.keys(finLanguages),targets=Object.fromEntries(profiles.map(p=>[finLanguages[p].target,{name: packageName,version: "1.0.0"}]));
const clientBlob=async p=>{const b=await readFile(fileURLToPath(new URL("../"+p,import.meta.url)));sources[p]=sha256(b);return b;};
for(const [profile,{ext}] of Object.entries(finLanguages))
{
	if(checked)
	{
		clients[profile]={source: await blob("tests/fixtures/"+suite+"-consumers/"+profile+"."+ext),bounds: await clientBlob("scripts/fixtures/candidate-checked-callbacks/"+checked.file+"."+ext)};continue;
	}
	const base=optional?"tests/fixtures/candidate-option-fin-consumers/":"tests/fixtures/candidate-fin-consumers/";
	const source=optional?await clientBlob(base+"valid."+ext):await blob("tests/fixtures/callback-fin-consumers/"+profile+"."+ext);
	clients[profile]={source,bounds: await clientBlob(base+"bounds."+ext)};
}
const save=(dir,name,obj)=>writeFile(join(dir,name),canonicalJson(obj),{flag: "wx"});
if(repairFin)assert.equal(sha256(canonicalJson(sources)),finReplayLane(suite).sourceSet);
const configure=async(dir,route)=>{
	await mkdir(dir);for(const path of files) await copyFile(join(cwd,path),join(dir,basename(path)));
	const cfg={...configuration(route),targets};await save(dir,"lean-bridge.exports.json",cfg);
	if(route==="reviewed") await save(dir,"api.binding-ir.json",review);return cfg;
};
if(dest==="--preflight")
{
	const root=await mkdtemp(join(tmpdir(),"lb-fin-projects-"));
	try
	{
		const trees=[];for(const r of finLanguageRoutes)
		{const dir=join(root,r);await configure(dir,r);const {sourceTreeSha256}=await inspectLeanProject(dir);assert.equal(sourceTreeSha256,treesByRoute[r]);trees.push(sourceTreeSha256);}
		assert.notEqual(...trees);console.log("Prepared both Fin source trees",...trees,"review",sha256(canonicalJson(review)),"client set",sha256(canonicalJson(sources)));
	}
	finally
	{await rm(root,{recursive: true});}
	process.exit(0);
}
const env=nativeFixtureEnvironment(profiles),floors=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);
assert.ok(Array.isArray(floors) && floors.length===2);
const version=(command,args)=>execFileSync(command,args,{encoding: "utf8",env}).trim(),tools={
	python: floors.map(p=>version(p,["--version"]))
	, ruby: version(env.LEAN_BRIDGE_RUBY,["--version"])
	, cargo: version(env.LEAN_BRIDGE_CARGO,["--version"])
	, rustc: version(env.LEAN_BRIDGE_RUSTC,["--version"])
};
assert.deepEqual(tools.python,["Python 3.11.18","Python 3.12.16"]);assert.match(tools.ruby,/^ruby 3\.3\.12 /u);
assert.match(tools.cargo,/^cargo 1\.90\.0 /u);assert.match(tools.rustc,/^rustc 1\.90\.0 /u);
const selected=process.env.LEAN_BRIDGE_CALLBACK_ROUTE;if(selected)assert.ok(checked && finLanguageRoutes.includes(selected));
if(dest==="--frozen-control")
{
	assert.ok(successor && selected);
	const {runFrozenCheckedInstall}=await import("./lib/successor-portable-checked-control.mjs");
	await runFrozenCheckedInstall({suite,route: selected,env,load,clients,floors,review});clean();process.exit(0);
}
const output=resolve(dest);await mkdir(output,{recursive: Boolean(selected)});const all=[],roots=new Set();
for(const route of selected?[selected]:finLanguageRoutes)
{
	const dir=join(output,route);await mkdir(dir);const builds=[],captures=[],handoff=join(dir,"handoff");
	let deps,receipt;
	for(const pass of ["first","second"])
	{
		const author=await mkdtemp(join(tmpdir(),"lb-fresh-fin-")),project=join(author,"project"),release=join(author,"release");
		try
		{
			const cfg=await configure(project,route),{sourceTreeSha256: tree}=await inspectLeanProject(project);
			assert.equal(tree,treesByRoute[route]);
			const selection=Object.keys(targets);if(repairFin)selection.sort();
			const options={projectRoot: project,outputRoot: release,targets: selection,environment: env,cache: {policy: "off",directory: null}};
			const compiled=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			const raw=await readFile(join(release,"native/component/model.json")),model=JSON.parse(raw);
			assert.equal(model.sourceIdentity.sourceTreeSha256,tree);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed");
			if(route==="reviewed") assert.equal(model.sourceIdentity.reviewedBindingIr.sourceSha256,sha256(canonicalJson(review)));
			assert.equal(reviewedContractDifference(review,model.bindingIr),null);assert.deepEqual(expectedContract(model.bindingIr),contract);
			assert.equal(model.bindingIrSha256,compiled.bindingIrSha256);
			if(repairFin)
			{
				const c=await managedSignatureColdBuild(options,compiled,candidate,route,pass,raw,tree,["cargo","pypi","rubygems"]);
				for(const id of [c.author,c.output])
				{assert.ok(!roots.has(id));roots.add(id);}captures.push(c);
			}
			const checked=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});receipt=checked.receipt;
			assert.equal(receipt.source.treeSha256,tree);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(targets).sort());
			for(const p of receipt.packages) assert.deepEqual([p.name,p.version,p.role,p.runtimeDelivery,p.requires,p.artifacts.length],[packageName,"1.0.0","component","embedded",[],1]);
			const identity={sourceTree: tree,receipt: checked.result.receiptSha256,model: sha256(raw),binding: model.bindingIrSha256,archives: receipt.packages.map(p=>p.artifacts[0])};
			if(pass==="first")
			{
				assert.equal((await retainPackageSetEvidence(release,handoff)).receiptSha256,identity.receipt);
				await writeFile(join(dir,"model.json"),raw,{flag: "wx"});await save(dir,"lean-bridge.exports.json",cfg);
				if(route==="reviewed") await save(dir,"api.binding-ir.json",review);
				const vendor=join(dir,"vendor"),record=await prepareRustCorpusDependencies({rustRoot: join(release,"native/rust"),directory: author,handoff: vendor,environment: env});
				deps={record,path: join(vendor,record.archive)};await save(vendor,"dependencies.json",record);
			}
			else assert.deepEqual(identity,builds[0]);
			builds.push(identity);console.log(route,pass,"verified canonical Fin packages",identity.receipt);
		}
		finally
		{await rm(author,{recursive: true});}
		await assert.rejects(stat(author),{code: "ENOENT"});
	}
	const runs={},unavailable=[];for(const profile of profiles)
	{
		const pkg=receipt.packages.find(p=>p.target===finLanguages[profile].target);
		const run=async python=>{
			const policy=repairFin?{...optional?optionReplyClient:{success: "callback-fin-language-ok",checks: finLanguages[profile].checks,boundary: finBoundaryOutput,module: "lean_reviewedcallbacks"},resolvePython: true}:checked?portableCheckedClient(suite,profile):optional?optionReplyClient:undefined;
			const trace=await runLanguageFinClient({profile,load,handoff,pkg,...clients[profile],env,python,deps,requestName: successor||repairFin?packageName:undefined,policy});
			if(repairFin)checkNamedPortableFin(suite,{profile,trace,pkg,vendor: deps.record,version: ["3.11.18","3.12.16"][floors.indexOf(python)],requires: trace.requires,client: sha256(clients[profile].source),bounds: sha256(clients[profile].bounds)});
			if(successor)
			{
				const {checkNamedPortableTrace}=await import("./lib/successor-portable-checked-resolution.mjs");
				checkNamedPortableTrace({suite,profile,trace,pkg,vendor: deps.record,version: ["3.11.18","3.12.16"][floors.indexOf(python)],requires: trace.requires,client: sha256(clients[profile].source),bounds: sha256(clients[profile].bounds)});
			}
			return trace;
		};
		try
		{
			if(profile==="python")
			{
				const observations=[];for(const bin of floors)observations.push(await run(bin));runs.python=observations;
				if((checked||repairFin) && observations[0].dependency)
				{
					const d=observations[0].dependency,b=await readFile(join(process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS,d.version,d.archive));
					assert.equal(sha256(b),d.sha256);assert.equal(b.length,d.bytes);await writeFile(join(dir,d.archive),b,{flag: "wx"});
				}
			}
			else runs[profile]=await run();
			console.log(route,profile,checked?"installed and relocated "+suite+" callers":"installed and relocated Fin callers",sha256(canonicalJson(runs[profile])));
		}
		catch(error)
		{
			if(!checked)throw error;delete runs[profile];unavailable.push(profile);console.error(route+" "+profile+" "+suite,error);
		}
	}
	const comparison={schemaVersion: 1,candidate,verifier,route,sources,contract,tools,builds,runs,...optional||checked||repairFin?{suite}:{},...checked?{reviewSha256: checked.review,unavailable}:{},...repairFin?{reviewSha256: finReplayLane(suite).reviewSha,captures}:{}};
	await save(dir,"comparison.json",comparison);console.log(route,checked?suite+" installed receipt":"candidate language Fin receipt",sha256(canonicalJson(comparison)));all.push(builds[0]);
	if(unavailable.length)process.exitCode=1;
}
if(!selected)
{assert.notEqual(all[0].sourceTree,all[1].sourceTree);assert.notEqual(all[0].receipt,all[1].receipt);}clean();
if(repairFin)assert.equal(roots.size,8);
