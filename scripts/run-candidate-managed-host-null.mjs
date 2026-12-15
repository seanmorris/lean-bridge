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
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [group,directory,dest,...rest]=successor?args.slice(1):args;assert.ok(["jvm","dotnet"].includes(group) && directory && dest && !rest.length);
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
if(successor)for(const p of ["tests/helpers/fin-container-edge-"+group+"-closure.mjs","tests/helpers/copied-fixture-install.mjs",...group==="jvm"?["tests/helpers/type-corpus-jvm-tools.mjs"]:[]])
{const b=git("show",candidate+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));inputs[p]=sha256(b);}
const review=hostNullReviewedIr();assert.deepEqual(review.declarations.map(d=>d.source.declaration).sort(),["callHost","echo","echoPacket","makeClosure","nullableOption","optionalNullable"].map(n=>"HostNullDemo."+n));
const expectedTrees={jvm: ["bbaa297146622372b2f2b88e6f199b6c7de401c7185e42c3a24f2de7c4ef914c","f59ce3c6558a59c27f6a205b298ee28600dbeeb1d1e0ba9503cf4351f18b1667"],dotnet: ["795c65772130c5cfe0ffbf4d8efe4bcddab7ed8dedcd782780709d9d21b9ee20","166f9230b1a301950086c966a45e6b854f5ffaeffddb3cc0f93e0ff4a1f85fac"]};
if(repair)
{
	// Only the C-family pkg-config call in the shared helper changed. Preserve the old authors,
	// managed client sources and all other input identities without substituting that old helper at runtime.
	const helper="tests/helpers/copied-fixture-install.mjs";
	assert.equal(inputs[helper],"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707");
	assert.equal(sha256(canonicalJson({...inputs,[helper]: "625e746164ec27fab4cf42b95e82967a9fafabdc9623a3be30b28e540fcca83c"})),{jvm: "aee3d650bf575a4ef851b11c3868388023888859f35264acd532ce247adf39c8",dotnet: "317d2d68b593613dd28801c845f92dce2c147ad053f41cfa1462890c77e42c83"}[group]);
}
const title="installed "+(group==="jvm"?"Maven":"NuGet")+" HostNull preserves all absence states on both author routes";
assert.ok(git("show",candidate+":"+file).includes(Buffer.from('test("'+title+'"')));
if(dest==="--preflight")
{
	if(repair)
	{
		const {hostNullArities,hostNullProjection}=await load("tests/helpers/host-null-fixture.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
		const target=group==="jvm"?"maven":"nuget",name=group==="jvm"?"org.leanbridge:host-null-demo":"HostNullDemo.Api",scratch=await mkdtemp(join(tmpdir(),"lb-managed-null-inputs-"));
		try
		{
			for(const [i,route] of ["ordinary","reviewed"].entries())
			{
				const p=join(scratch,route);await cp(join(cwd,fixture),p,{recursive: true});
				const cfg={
					schemaVersion: 1
					, modules: ["HostNullDemo"]
					, hostProjections: [hostNullProjection]
					, targets: {[target]: {name,version: "1.0.0"}}
					,
					...i?{}:{exports: review.declarations.map(d=>d.source.declaration),arities: hostNullArities}};
				await writeFile(join(p,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});if(i)await writeFile(join(p,"reviewed.binding-ir.json"),canonicalJson(review),{flag: "wx"});
				assert.equal((await inspectLeanProject(p)).sourceTreeSha256,expectedTrees[group][i]);
			}
			const env={...process.env,LEAN_BRIDGE_MANAGED_NULL_BUILDS: scratch};delete env["LEAN_BRIDGE_"+group.toUpperCase()+"_HOST_NULL_TEST"];
			const tap=execFileSync(process.execPath,["--import",new URL("./observe-managed-null-build.mjs",import.meta.url).href,"--test","--test-reporter=tap","--test-name-pattern=^"+title+"$",file],{cwd,env,encoding: "utf8",timeout: 90000});
			assert.ok(tap.includes(" - "+title+" # SKIP"));assert.match(tap,/# pass 0\n# fail 0\n/u);
		}finally
		{await rm(scratch,{recursive: true});}
	}
	if(successor && group==="jvm")
	{
		const {verifyNullMavenInputs}=await import("./lib/successor-managed-null-maven.mjs");await verifyNullMavenInputs();
		const env={...process.env};delete env.LEAN_BRIDGE_JVM_HOST_NULL_TEST;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+title+"$",file],{cwd,env,encoding: "utf8",timeout: 90000});
		assert.ok(tap.includes(" - "+title+" # SKIP"));assert.match(tap,/# pass 0\n# fail 0\n/u);
		console.log("Original Maven acceptance registered without executing; locked prerequisites and both boundary probes verified");
	}
	console.log(group+": pinned author, review, installed consumer selection and verifier available");process.exit(0);
}
if(dest==="--frozen-control")
{
	assert.ok(successor&&!repair);
	const {withBoundedCandidateArchive}=await import("./lib/candidate-bounded-archive.mjs");
	const upload=group==="jvm"?{id: 16208052139,size_in_bytes: 51468538,digest: "sha256:ffeefb274506ce8af746781a22e814da52cdcd9a829766b9649d9b972956f8b6"}:{id: 16205749263,size_in_bytes: 51397155,digest: "sha256:7175c986995783c134f796a2a947e5a15e9fee6741a6511056edff98af88c37a"};
	await withBoundedCandidateArchive(upload,null,96,async root=>{
		const handoff=join(root,"first/handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const [pkg]=receipt.packages;
		if(group==="jvm")
		{
			const {runNamedNullMaven}=await import("./lib/successor-managed-null-maven.mjs");
			const r=await runNamedNullMaven({handoff,pkg,source: p=>git("show",candidate+":"+hostNullManagedFixturePaths[p])});
			for(const p of profiles)console.log(p+" "+r.profiles[p].relocated.boundary.trim()+"; zero successor evidence");
			return;
		}
		assert.deepEqual([pkg.name,pkg.version,pkg.runtimeDelivery,pkg.requires],["HostNullDemo.Api","1.0.0","embedded",[]]);
		const [a]=pkg.artifacts;assert.equal(pkg.artifacts.length,1);
		const r=await runNamedNullNuget({load,file: join(handoff,a.path),archive: a.sha256,caller: git("show",candidate+":"+hostNullManagedFixturePaths.dotnet),command: process.env.LEAN_BRIDGE_DOTNET});
		console.log("Historical NuGet named restore and isolated deployment:",r.resolved.resolved,r.relocated.trim(),"; zero successor evidence");
	});clean();process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const out=resolve(dest);await mkdir(out);const byRoute={ordinary: [],reviewed: []};
const fileDigest=async p=>sha256(await readFile(p));
const buildRoots=new Set();
for(const pass of ["first","second"])
{
	const parent=await mkdtemp(join(tmpdir(),"lb-host-null-managed-")),product=join(parent,"original");
	try
	{
		const env={...process.env,LEAN_BRIDGE_HOST_NULL_MANAGED_OUTPUT: product,["LEAN_BRIDGE_"+group.toUpperCase()+"_HOST_NULL_TEST"]: "1"};
		const observed=join(parent,"compiler-calls"),preload=[];
		if(repair)
		{await mkdir(observed);env.LEAN_BRIDGE_MANAGED_NULL_BUILDS=observed;preload.push("--import",new URL("./observe-managed-null-build.mjs",import.meta.url).href);}
		console.log(group+" "+pass+": execute original source and reviewed package installs");
		let tap;
		try
		{tap=execFileSync(process.execPath,[...preload,"--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+title+"$",file],{cwd,env,maxBuffer: 8<<20,timeout: 3600000});}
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
			if(repair)assert.equal(facts.tree,expectedTrees[group][route==="ordinary"?0:1]);
			if(pass==="first") await cp(handoff,join(retained,"handoff"),{recursive: true,errorOnExist: true,force: false});
			else assert.deepEqual(facts,byRoute[route][0].facts,route+" reproducibility");
			for(const n of await nativeArtifactPaths(dir)) if(!n.startsWith("handoff/"))
			{
				const target=join(retained,n);await mkdir(dirname(target),{recursive: true});await copyFile(join(dir,n),target);
			}
			await writeFile(join(retained,"run.tap"),tap,{flag: "wx"});await writeFile(join(retained,"verified.json"),verified,{flag: "wx"});
			const build={pass,facts,report: sha256(raw),tap: sha256(tap),originalCheck: sha256(verified)};
			if(repair)
			{
				const c=JSON.parse(await readFile(join(observed,route+".json")));
				assert.deepEqual([c.route,c.tree,c.binding,c.model,c.receipt,c.runtime,c.targets,c.cache,c.config,c.review],
					[route,facts.tree,facts.binding,facts.model,facts.receipt,receipt.profiles[0].runtimeIdentity,[group==="jvm"?"maven":"nuget"],{policy: "off",directory: null},await fileDigest(join(dir,"configuration.json")),route==="reviewed"?sha256(canonicalJson(review)):null]);
				for(const path of [c.author,c.output])
				{assert.match(path,/^[0-9a-f]{64}$/u);assert.ok(!buildRoots.has(path));buildRoots.add(path);}
				build.capture=c;console.log(route+" "+pass+" observed HostNull compiler call "+sha256(canonicalJson(c)));
			}
			if(successor)
			{
				assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
				let named;
				if(group==="jvm")
				{
					const {runNamedNullMaven}=await import("./lib/successor-managed-null-maven.mjs");
					named=await runNamedNullMaven({handoff,pkg,source: p=>git("show",candidate+":"+hostNullManagedFixturePaths[p])});
				}
				else
				{
					assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],["HostNullDemo.Api","1.0.0","component","embedded",[],1]);
					const [a]=pkg.artifacts;named=await runNamedNullNuget({load,file: join(handoff,a.path),archive: a.sha256,caller: git("show",candidate+":"+hostNullManagedFixturePaths.dotnet),command: process.env.LEAN_BRIDGE_DOTNET});
				}
				const bytes=canonicalJson(named);build.named=sha256(bytes);await writeFile(join(retained,group==="jvm"?"named-maven.json":"named-nuget.json"),bytes,{flag: "wx"});
				console.log(route+" "+pass+(group==="jvm"?" Maven":" NuGet")+" component-only deployment "+build.named);
			}
			byRoute[route].push(build);
		}
	}
	finally
	{await rm(parent,{recursive: true});}
	clean();
}
assert.notEqual(byRoute.ordinary[0].facts.receipt,byRoute.reviewed[0].facts.receipt);
if(repair)assert.equal(buildRoots.size,8);
assert.notEqual(byRoute.ordinary[0].facts.tree,byRoute.reviewed[0].facts.tree);
for(const [route,builds] of Object.entries(byRoute))
{
	const bytes=canonicalJson({schemaVersion: 1,candidate,verifier,group,route,profiles,inputs,builds});
	await writeFile(join(out,route,"comparison.json"),bytes,{flag: "wx"});console.log(route+" verified "+group+" HostNull "+sha256(bytes));
}
