/** @file Run the unchanged managed HostNull author/consumer tests twice and retain the original package bytes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";

const args=process.argv.slice(2),successor=args[0]==="--successor",candidate=successor?successorNpmProduct:corpusCandidate;
const [group,directory,dest,...rest]=successor?args.slice(1):args;assert.ok(["jvm","dotnet"].includes(group) && directory && dest && !rest.length);
if(successor)assert.equal(group,"dotnet");
const cwd=await realpath(directory),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),fixture="tests/fixtures/onboarding/host-null/";
const {hostNullManagedGroups,hostNullManagedFixturePaths}=await load("tests/helpers/host-null-managed-installed.mjs");
const {hostNullReviewedIr}=await load("tests/helpers/host-null-fixture.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const profiles=hostNullManagedGroups[group],file="tests/"+group+"-host-null-contract.test.mjs",checker="scripts/check-host-null-managed-ci.mjs",inputs={};
for(const p of [file,checker,"tests/helpers/host-null-managed-installed.mjs","tests/helpers/host-null-fixture.mjs",...profiles.map(x=>hostNullManagedFixturePaths[x]),...(await nativeArtifactPaths(join(cwd,fixture))).map(n=>fixture+n)])
{
	const b=git("show",candidate+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));inputs[p]=sha256(b);
}
if(successor)for(const p of ["tests/helpers/fin-container-edge-dotnet-closure.mjs","tests/helpers/copied-fixture-install.mjs"])
{const b=git("show",candidate+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));inputs[p]=sha256(b);}
const review=hostNullReviewedIr();assert.deepEqual(review.declarations.map(d=>d.source.declaration).sort(),["callHost","echo","echoPacket","makeClosure","nullableOption","optionalNullable"].map(n=>"HostNullDemo."+n));
const title="installed "+(group==="jvm"?"Maven":"NuGet")+" HostNull preserves all absence states on both author routes";
assert.ok(git("show",candidate+":"+file).includes(Buffer.from('test("'+title+'"')));
if(dest==="--preflight")
{console.log(group+": pinned author, review, installed consumer selection and verifier available");process.exit(0);}
if(dest==="--frozen-control")
{
	assert.ok(successor && group==="dotnet");
	const {withBoundedCandidateArchive}=await import("./lib/candidate-bounded-archive.mjs");
	const upload={id: 16205749263,size_in_bytes: 51397155,digest: "sha256:7175c986995783c134f796a2a947e5a15e9fee6741a6511056edff98af88c37a"};
	await withBoundedCandidateArchive(upload,null,96,async root=>{
		const handoff=join(root,"first/handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const [pkg]=receipt.packages;assert.deepEqual([pkg.name,pkg.version,pkg.runtimeDelivery,pkg.requires],["HostNullDemo.Api","1.0.0","embedded",[]]);
		const [a]=pkg.artifacts;assert.equal(pkg.artifacts.length,1);
		const r=await runNamedNullNuget({load,file: join(handoff,a.path),archive: a.sha256,caller: git("show",candidate+":"+hostNullManagedFixturePaths.dotnet),command: process.env.LEAN_BRIDGE_DOTNET});
		console.log("Historical NuGet named restore and isolated deployment:",r.resolved.resolved,r.relocated.trim(),"; zero successor evidence");
	});clean();process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const out=resolve(dest);await mkdir(out);const byRoute={ordinary: [],reviewed: []};
const fileDigest=async p=>sha256(await readFile(p));
for(const pass of ["first","second"])
{
	const parent=await mkdtemp(join(tmpdir(),"lb-host-null-managed-")),product=join(parent,"original");
	try
	{
		const env={...process.env,LEAN_BRIDGE_HOST_NULL_MANAGED_OUTPUT: product,["LEAN_BRIDGE_"+group.toUpperCase()+"_HOST_NULL_TEST"]: "1"};
		console.log(group+" "+pass+": execute original source and reviewed package installs");
		let tap;
		try
		{tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+title+"$",file],{cwd,env,maxBuffer: 8<<20,timeout: 3600000});}
		catch(error)
		{console.error(String(error.stdout??"").slice(-6000));throw error;}
		const lines=tap.toString().split(/\r?\n/u);for(const event of ["ok 1 - "+title,"1..1","# pass 1","# fail 0","# skipped 0"]) assert.equal(lines.filter(s=>s===event).length,1,event);
		const tapFile=join(product,"run.tap");await writeFile(tapFile,tap,{flag: "wx"});
		const verified=execFileSync(process.execPath,[checker,"--group",group,"--producer",candidate,"--directory",product,"--tap",tapFile],{cwd,env});
		const v=JSON.parse(verified);assert.deepEqual([v.profiles,v.executions,v.checks],[profiles,4*profiles.length,44*profiles.length]);
		for(const route of Object.keys(byRoute))
		{
			const dir=join(product,route),retained=join(out,route,pass);await mkdir(retained,{recursive: true});
			const handoff=join(dir,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			const raw=await readFile(join(dir,"report.json")),report=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(report));
			assert.deepEqual([report.route,report.group,report.sourceTreeSha256,report.receiptSha256,report.packages],[route,group,receipt.source.treeSha256,result.receiptSha256,receipt.packages]);
			const artifacts=Object.fromEntries(await Promise.all((await nativeArtifactPaths(handoff)).map(async n=>[n,await fileDigest(join(handoff,n))])));
			const facts={tree: report.sourceTreeSha256,binding: report.bindingIrSha256,model: report.modelSha256,receipt: result.receiptSha256,artifacts};
			if(pass==="first") await cp(handoff,join(retained,"handoff"),{recursive: true,errorOnExist: true,force: false});
			else assert.deepEqual(facts,byRoute[route][0].facts,route+" reproducibility");
			for(const n of await nativeArtifactPaths(dir)) if(!n.startsWith("handoff/"))
			{
				const target=join(retained,n);await mkdir(dirname(target),{recursive: true});await copyFile(join(dir,n),target);
			}
			await writeFile(join(retained,"run.tap"),tap,{flag: "wx"});await writeFile(join(retained,"verified.json"),verified,{flag: "wx"});
			const build={pass,facts,report: sha256(raw),tap: sha256(tap),originalCheck: sha256(verified)};
			if(successor)
			{
				assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
				assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],["HostNullDemo.Api","1.0.0","component","embedded",[],1]);
				const [a]=pkg.artifacts,named=await runNamedNullNuget({load,file: join(handoff,a.path),archive: a.sha256,caller: git("show",candidate+":"+hostNullManagedFixturePaths.dotnet),command: process.env.LEAN_BRIDGE_DOTNET});
				const bytes=canonicalJson(named);build.named=sha256(bytes);await writeFile(join(retained,"named-nuget.json"),bytes,{flag: "wx"});
				console.log(route+" "+pass+" NuGet component-only deployment "+build.named);
			}
			byRoute[route].push(build);
		}
	}
	finally
	{await rm(parent,{recursive: true});}
	clean();
}
assert.notEqual(byRoute.ordinary[0].facts.receipt,byRoute.reviewed[0].facts.receipt);
assert.notEqual(byRoute.ordinary[0].facts.tree,byRoute.reviewed[0].facts.tree);
for(const [route,builds] of Object.entries(byRoute))
{
	const bytes=canonicalJson({schemaVersion: 1,candidate,verifier,group,route,profiles,inputs,builds});
	await writeFile(join(out,route,"comparison.json"),bytes,{flag: "wx"});console.log(route+" verified "+group+" HostNull "+sha256(bytes));
}
