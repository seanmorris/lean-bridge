/** @file Retain the reproducible native specialization packages and exercise their original C and C++ callers. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {observeSpecializationBuild,checkSpecializationBuilds} from "./lib/repaired-specialization-builds.mjs";
import {observeCFamilyConsumer} from "./lib/candidate-c-family-relocation.mjs";
import {nativeSpecializationProbes} from "./lib/candidate-native-specialization-probes.mjs";
import {checkInstalledRustSpecializations,portableSignatureCounts,portableSignatureOutput,portableSignatureTrees,portableSignatureSourceSet} from "./lib/candidate-specialization-portable.mjs";
import {specializedApplications} from "./lib/candidate-specialization.mjs";
import {finLanguages} from "./lib/candidate-language-fin.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {managedSignatureExt,managedSignatureSources,managedSignatureTrees,runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,dest,...rest]=args,product=repair?workshopPackageProduct:corpusCandidate;assert.ok(checkout && dest && !rest.length);
const cwd=await realpath(checkout),verifier=process.env.GITHUB_SHA;assert.equal(await realpath(process.cwd()),cwd);assert.match(verifier,/^[a-f0-9]{40}$/u);
const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {reviewedNativeSpecializationIr}=await load("tests/helpers/reviewed-native-specialization-fixture.mjs");
const {installSpecializationConsumer,nativeSpecializationEnvironment,nativeSpecializationTargets,nativeSpecializationSignatures,nativeSpecializations}=await load("tests/helpers/native-specialization-install.mjs");
const cohort=process.env.LEAN_BRIDGE_SPECIALIZATION_COHORT??"c-family";assert.ok(["c-family","portable","managed"].includes(cohort));const portable=cohort==="portable",managed=cohort==="managed",split=portable || managed;
const hosts=managed?Object.keys(managedSignatureExt):portable?Object.keys(finLanguages):["c","cpp"],counts=portable?portableSignatureCounts:{c: 2016,cpp: 2011},targets=Object.fromEntries(hosts.map(p=>nativeSpecializationTargets[p]));
const fixture="tests/fixtures/onboarding/native-specializations",expected=reviewedNativeSpecializationIr();
if(repair)assert.ok(split);
const sources={},files=git("ls-tree","-r","--name-only",product,"--",fixture).toString().trim().split("\n");
assert.ok(files.includes(fixture+"/Specialized.lean"));
const extension=h=>managed?managedSignatureExt[h]:portable?finLanguages[h].ext:h;
const client=h=>"tests/fixtures/specialization-consumers/"+h+"."+extension(h);
const boundary=h=>"scripts/fixtures/candidate-specializations/"+cohort+"."+extension(h);
for(const p of [...files,...hosts.map(client)])
{
	const b=git("show",product+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);
}
const extras={};if(split)for(const h of hosts)
{
	const p=boundary(h);extras[h]=await readFile(new URL("../"+p,import.meta.url));sources[p]=sha256(extras[h]);
}
const save=(dir,file,item)=>writeFile(join(dir,file),canonicalJson(item),{flag: "wx"});
if(portable)assert.equal(sha256(canonicalJson(sources)),portableSignatureSourceSet);
if(managed)assert.equal(sha256(canonicalJson(sources)),managedSignatureSources);
const configure=async(project,reviewed)=>{
	await mkdir(project);for(const p of files) await cp(join(cwd,p),join(project,p.slice(fixture.length+1)));
	const cfg={schemaVersion: 1,modules: ["Specialized"],...reviewed?{}:{exports: Object.keys(nativeSpecializationSignatures),specializations: nativeSpecializations},targets};
	await save(project,"lean-bridge.exports.json",cfg);if(reviewed) await save(project,"api.binding-ir.json",expected);
	return cfg;
};
const routes=["ordinary-source","reviewed-ir"],environment=nativeSpecializationEnvironment(hosts);
if(dest==="--preflight")
{
	const t=await mkdtemp(join(tmpdir(),"lb-native-specialization-preflight-"));
	try
	{
		const trees=[];
		for(const route of routes)
		{const p=join(t,route);await configure(p,route==="reviewed-ir");trees.push((await inspectLeanProject(p)).sourceTreeSha256);}
		if(portable)assert.deepEqual(trees,routes.map(r=>portableSignatureTrees[r]));
		if(managed)assert.deepEqual(trees,routes.map(r=>managedSignatureTrees[r]));
		assert.notEqual(trees[0],trees[1]);console.log("Verified native specialization inputs, route separation and executable caller sources",cohort,trees,sha256(canonicalJson(sources)));
	}
	finally
	{await rm(t,{recursive: true});}
	process.exit(0);
}
const selected=process.env.LEAN_BRIDGE_SPECIALIZATION_ROUTE;if(selected)assert.ok(split && routes.includes(selected));
const output=resolve(dest);await mkdir(output,{recursive: Boolean(selected)});const all=[];
const kotlinVersion=()=>{const p=spawnSync(environment.LEAN_BRIDGE_KOTLINC,["-version"],{encoding: "utf8",timeout: 60000});if(p.error)throw p.error;assert.equal(p.status,0,p.stderr);const version=/kotlinc-jvm (\S+)/u.exec(p.stdout+"\n"+p.stderr);assert.ok(version);return version[1];};
const tools=managed?{
	java: execFileSync(environment.LEAN_BRIDGE_JAVA,["--version"],{encoding: "utf8"}).trim()
	, javac: execFileSync(environment.LEAN_BRIDGE_JAVAC,["--version"],{encoding: "utf8"}).trim()
	, kotlin: kotlinVersion()
	, dotnet: execFileSync(environment.LEAN_BRIDGE_DOTNET,["--list-sdks"],{encoding: "utf8"}).trim().split(/\r?\n/u).map(s=>s.split(" ")[0])
}:portable?Object.fromEntries(Object.entries({ruby: environment.LEAN_BRIDGE_RUBY,rustc: environment.LEAN_BRIDGE_RUSTC,cargo: environment.LEAN_BRIDGE_CARGO}).map(([k,bin])=>[k,execFileSync(bin,["--version"],{encoding: "utf8"}).trim()])):null;
if(managed)
{assert.match(tools.java,/22\.0\.2/u);assert.match(tools.javac,/22\.0\.2/u);assert.equal(tools.kotlin,"2.2.0");assert.ok(tools.dotnet.includes("8.0.424"));}
if(portable)
{
	assert.match(tools.ruby,/^ruby 3\.3\.12 /u);assert.match(tools.rustc,/^rustc 1\.90\.0 /u);assert.match(tools.cargo,/^cargo 1\.90\.0 /u);
}
for(const route of selected?[selected]:routes)
{
	const dir=join(output,route);await mkdir(dir);const reviewed=route==="reviewed-ir",handoff=join(dir,"handoff"),builds=[];
	let deps;const captures=[];
	for(const pass of ["first","second"])
	{
		const author=await mkdtemp(join(tmpdir(),"lb-specialized-native-")),project=join(author,"project"),release=join(author,"release");
		try
		{
			console.log(route,pass,"building native packages");const cfg=await configure(project,reviewed);
			const {sourceTreeSha256,configurationRecord}=await inspectLeanProject(project);
			if(portable)assert.equal(sourceTreeSha256,portableSignatureTrees[route]);
			if(managed)assert.equal(sourceTreeSha256,managedSignatureTrees[route]);
			const options={projectRoot: project,outputRoot: release,targets: Object.keys(targets),environment,cache: {policy: "off",directory: null}};
			const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			const bytes=await readFile(join(release,"native/component/model.json")),model=JSON.parse(bytes);
			assert.equal(model.sourceIdentity.sourceTreeSha256,sourceTreeSha256);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),reviewed);
			assert.equal(reviewedContractDifference(expected,model.bindingIr),null);assert.equal(model.bindingIrSha256,built.bindingIrSha256);
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(targets).sort());assert.ok(receipt.packages.every(p=>p.role==="component" && p.artifacts.length===(p.target==="maven"?2:1)));
			assert.equal(receipt.source.treeSha256,sourceTreeSha256);
			const identity={receipt: result.receiptSha256,sourceTree: sourceTreeSha256,binding: built.bindingIrSha256,model: sha256(bytes),archives: receipt.packages.flatMap(p=>p.artifacts)};
			if(repair)
			{
				captures.push(await observeSpecializationBuild({options,built,config: configurationRecord,route,pass,cohort,receipt,identity,model}));
				if(pass==="second")checkSpecializationBuilds(cohort,route,captures,identity,{config: sha256(canonicalJson(cfg)),configuration: configurationRecord.sha256,runtime: receipt.profiles[0].runtimeIdentity,review: reviewed?sha256(canonicalJson(expected)):null});
			}
			if(!builds.length)
			{
				const retained=await retainPackageSetEvidence(release,handoff);assert.equal(retained.receiptSha256,identity.receipt);
				await writeFile(join(dir,"model.json"),bytes,{flag: "wx"});await save(dir,"lean-bridge.exports.json",cfg);if(reviewed) await save(dir,"api.binding-ir.json",expected);
				if(portable)
				{
					const {prepareRustCorpusDependencies}=await load("tests/helpers/type-corpus-rust.mjs"),vendor=join(dir,"vendor");
					const record=await prepareRustCorpusDependencies({rustRoot: join(release,"native/rust"),directory: author,handoff: vendor,environment});
					deps={record,path: join(vendor,record.archive)};await save(vendor,"dependencies.json",record);
				}
			} else assert.deepEqual(identity,builds[0],"Independent native builds must match before one archive copy can stand for both");
			builds.push(identity);console.log(route,pass,"verified native handoff",identity.receipt);
		}
		finally
		{await rm(author,{recursive: true});}
		await assert.rejects(stat(author),{code: "ENOENT"});
	}
	const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),runs={},unavailable=[];
	for(const profile of hosts)
	{
		if(managed)
		{
			try
			{
				const pkg=receipt.packages.find(p=>p.target===nativeSpecializationTargets[profile][0]),source=await readFile(join(cwd,client(profile)));
				runs[profile]=await runManagedSignatureClient({load,profile,pkg,handoff,environment,source,bounds: extras[profile]});
				console.log(route,profile,"managed specialization clients",sha256(canonicalJson(runs[profile])));
			}
			catch(error)
			{unavailable.push(profile);console.error(route,profile,error);}
			continue;
		}
		if(portable)
		{
			const source=await readFile(join(cwd,client(profile))),pkg=receipt.packages.find(p=>p.target===finLanguages[profile].target);
			const policy={module: "lean_specialized",success: "specialization-ok",checks: counts[profile],boundary: portableSignatureOutput,resolvePython: true,checkInstalledRust: checkInstalledRustSpecializations};
			const invoke=python=>runLanguageFinClient({profile,load,handoff,pkg,source,bounds: extras[profile],env: environment,python,deps,policy});
			try
			{
				if(profile==="python")
				{
					const floors=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(floors.length,2);const rows=[];
					for(const python of floors)rows.push(await invoke(python));
					assert.deepEqual(rows.map(x=>x.version),["3.11.18","3.12.16"]);assert.deepEqual(rows[0].requires,rows[1].requires);assert.equal(rows[1].dependency,null);
					if(rows[0].dependency)
					{
						const d=rows[0].dependency,b=await readFile(join(process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS,d.version,d.archive));
						assert.equal(sha256(b),d.sha256);assert.equal(b.length,d.bytes);await writeFile(join(dir,d.archive),b,{flag: "wx"});
					}
					runs.python=rows;
				}
				else runs[profile]=await invoke();
				console.log(route,profile,"portable specialization clients",sha256(canonicalJson(runs[profile])));
			}
			catch(error)
			{unavailable.push(profile);delete runs[profile];console.error(route,profile,error);}
			continue;
		}
		const consumer=await mkdtemp(join(tmpdir(),"lb-specialized-installed-"));
		try
		{
			const opts={profile,consumer,handoff,packages: receipt.packages.filter(p=>p.target===profile),environment};
			const obs=await installSpecializationConsumer(opts);assert.equal(obs.checks,counts[profile]);
			assert.equal(obs.consumerSha256,sources["tests/fixtures/specialization-consumers/"+profile+"."+profile]);
			await observeCFamilyConsumer({...opts,fixture: {success: "specialization-ok"}},obs,output);
			const probes=await nativeSpecializationProbes(profile,join(consumer,profile,"specialized-1.0.0-"+profile,"include"));
			const {command,...portable}=obs;assert.equal(command,join(consumer,profile,"consumer"));runs[profile]={...portable,probes};
			console.log(route,profile,"source-free and relocated checks",obs.checks);
		}
		finally
		{await rm(consumer,{recursive: true});}
	}
	if(repair)console.log(route,"observed specialization author builds",sha256(canonicalJson(captures)));
	const comparison={candidate: product,verifier,route,sources,builds,runs,...repair?{captures}:{},...split?{tools,unavailable,cohort,contract: specializedApplications(JSON.parse(await readFile(join(dir,"model.json"))).bindingIr)}:{}};
	await save(dir,"comparison.json",comparison);console.log(route,"candidate native specialization receipt",sha256(canonicalJson(comparison)));all.push(builds[0]);
	if(unavailable.length)process.exitCode=1;
}
if(!selected)
{assert.notEqual(all[0].sourceTree,all[1].sourceTree);assert.notEqual(all[0].receipt,all[1].receipt);}clean();
