/** @file Exercise already verified wheel/gem/crate releases before and after moving each installation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {exchangeBindingHash,managedExchangeContract} from "./lib/candidate-exchange-placements.mjs";
import {portableFieldSites} from "./lib/candidate-portable-fields.mjs";

import {portableResumeInput} from "./lib/successor-portable-resume.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPortableTicketPrograms} from "./lib/repaired-portable-ticket-inputs.mjs";

const args=process.argv.slice(2),resumed=args[0]==="--resumed",repair=args[0]==="--repair",successor=repair||resumed||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,host,inbox,dest,...rest]=successor?args.slice(1):args;
const descriptors={python: ["pypi","py"],ruby: ["rubygems","rb"],rust: ["cargo","rs"]};
assert.ok(checkout && !rest.length && (host==="--preflight"?!inbox && !dest:inbox && dest && Object.hasOwn(descriptors,host)));
const cwd=await realpath(checkout),load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{verifyNativeFiles}=await load("src/build/native-artifacts.mjs");
const {installPythonWheel}=await load("tests/helpers/python-wheel-install.mjs"),{copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const ir=(await load("tests/helpers/owned-aggregate-fixture.mjs")).leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true});
const base=new URL("./fixtures/candidate-portable-fields/",import.meta.url),sources={};
for(const [h,[,ext]] of Object.entries(descriptors))
{const text=await readFile(new URL("fields."+ext,base),"utf8");portableFieldSites(h,text);sources[h]=sha256(text);}
if(repair)checkPortableTicketPrograms(sources,await readFile(new URL("./fixtures/candidate-ticket-exchange.rs",import.meta.url)));
if(successor&&host==="--preflight")
{managedExchangeContract(ir);console.log("Verified successor field contract, all three public programs and installed-consumer helpers");process.exit(0);}
const donorRaw=await readFile(successor?join(inbox,"field-input.json"):new URL("../docs/evidence/candidate-226b7fe8/portable-exchange.json",import.meta.url)),donor=JSON.parse(donorRaw),original=sha256(donorRaw);
if(resumed)
{
	const parent=JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/portable-exchange-base-hosted.json",import.meta.url)));
	assert.deepEqual(donor,portableResumeInput(parent,process.env.GITHUB_SHA));
}
else if(successor)assert.deepEqual([donor.scope,donor.candidate,donor.verifier],["same-job-portable-exchange",candidate,process.env.GITHUB_SHA]);
else
{
	assert.equal(original,"488bef48665b43f547efa3835191e8d989058b831ae82772b9f16d5e4f122192");
	assert.deepEqual([donor.candidate,donor.run,donor.job,donor.conclusion],[candidate,48163093146,147820575542,"success"]);
}
for(const p of Object.values(donor.packed)) assert.deepEqual(managedExchangeContract(ir),p.contract);
if(host==="--preflight")
{console.log("Verified the original portable releases, independent review and three public client sources");process.exit(0);}
const [target,ext]=descriptors[host],name="fields."+ext,program=sources[host],fixture=new URL(name,base),env=process.env,verifier=env.GITHUB_SHA;
assert.match(verifier,/^[a-f0-9]{40}$/u);
const tools=host==="python"?JSON.parse(env.LEAN_BRIDGE_COLLECTION_PYTHONS):[host==="ruby"?env.LEAN_BRIDGE_RUBY:env.LEAN_BRIDGE_RUSTC];
const expected="0,43,44,2,2,3,4\n40,43,44,2,42,43,44\n4294967294,43,44,2,0,1,2\n",rows={};
const digest=async p=>sha256(await readFile(p)),safe={...copiedCleanEnvironment,LANG: "C.UTF-8",LEAN_NUM_THREADS: "1"};
const exec=(bin,args,where,e)=>execFileSync(bin,args,{cwd: where,env: e,encoding: "utf8",timeout: 1200000,maxBuffer: 4<<20});
for(const route of ["ordinary","reviewed"])
{
	const handoff=join(resolve(inbox),successor?"packages":"",route),p=donor.packed[route],{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	const pkg=receipt.packages.find(x=>x.target===target),entry=p.packages[target],[a]=pkg.artifacts,archive=join(handoff,a.path);
	assert.equal(result.receiptSha256,p.receipt);assert.equal(receipt.source.treeSha256,p.tree);assert.deepEqual(pkg.artifacts,entry.artifacts);
	const floors=[];assert.equal(tools.length,host==="python"?2:1);assert.equal(new Set(tools).size,tools.length);
	const verify=async(root,meta)=>{
		const manifest=await readFile(join(root,meta,"package-receipt.json")),m=JSON.parse(manifest),modelBytes=await readFile(join(root,meta,"component/model.json")),model=JSON.parse(modelBytes);
		assert.equal(sha256(manifest),entry.manifest);assert.equal(sha256(modelBytes),p.model);assert.equal(exchangeBindingHash(model.bindingIr),p.binding);
		assert.deepEqual(managedExchangeContract(model.bindingIr),p.contract);assert.equal(m.sourceIdentity.sourceTreeSha256,p.tree);await verifyNativeFiles(root,m.files);
		for(const [path,hash] of Object.entries(entry.api)) assert.equal(await digest(join(root,path)),hash);
	};
	console.log(route+"/"+host+" original receipt "+p.receipt);
	for(const [i,bin] of tools.entries())
	{
		const root=await mkdtemp(join(tmpdir(),"portable-fields-")),deployment=join(root,"installed"),moved=join(root,"moved"),build=join(root,"build");
		const version=exec(bin,[host==="ruby"?"-v":"--version"],root,env).trim(),tool=await digest(bin);
		if(!successor)
		{const prior=donor.callers[host].facts[route][host].floors[i];assert.deepEqual([version,tool],[prior.version,prior.tool]);}
		if(host==="python")assert.equal(version,"Python "+["3.11.18","3.12.16"][i]);
		else if(host==="ruby")assert.match(version,/^ruby 3\.3\.12 /u);
		else assert.equal(version,"rustc 1.90.0 (1159e78c4 2025-09-14)");
		console.log(route+"/"+host+"/"+i+" install "+version);
		try
		{
			let once,details;
			if(host==="python")
			{
				const installed=await installPythonWheel({root: build,archive,python: bin});
				assert.equal(installed.resolvedOffline,true);assert.deepEqual(installed.requires,entry.requires);
				if(!successor||i||!entry.requires.length)assert.equal(installed.dependency,null);
				else assert.deepEqual([installed.dependency.name,installed.dependency.version,installed.dependency.sha256],["typing_extensions","4.16.0","481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8"]);
				await rename(join(build,"venv"),deployment);await rm(build,{recursive: true});await copyFile(fixture,join(deployment,name));
				const module=exec(join(deployment,"bin/python"),["-I","-B","-c","import lean_tariff_quotes; print(lean_tariff_quotes.__file__)"],deployment,safe).trim();
				assert.ok(module.startsWith(deployment+"/lib/"));await verify(dirname(dirname(module)),"lean_tariff_quotes/lean_bridge");
				details={python: installed.python,dependency: installed.dependency};
				once=where=>exec(join(where,"bin/python"),["-I","-B",name],where,safe);
			}
			else if(host==="ruby")
			{
				await mkdir(build);const gemenv=where=>({...safe,GEM_HOME: where,GEM_PATH: where});
				exec(bin,[join(dirname(bin),"gem"),"install","--norc","--local","--no-document","--install-dir",build,archive],root,{...env,GEM_HOME: build,GEM_PATH: build});
				await rename(build,deployment);await copyFile(fixture,join(deployment,name));
				const selected=exec(bin,["-e",'gem "tariff-quotes","=1.0.0";require "lean_bridge/tariff_quotes";print Gem.loaded_specs.fetch("tariff-quotes").full_gem_path'],deployment,gemenv(deployment));
				assert.ok(selected.startsWith(deployment+"/gems/"));await verify(selected,"lean-bridge");
				const cached=await digest(join(deployment,"cache",basename(archive)));assert.equal(cached,entry.archive);details={cache: cached};
				once=where=>exec(bin,[name],where,gemenv(where));
			}
			else
			{
				const depRoot=join(resolve(inbox),"vendor",route),description=JSON.parse(await readFile(join(depRoot,"dependencies.json"))),vendor=donor.vendor[route];
				assert.equal(description.archive,"rust-dependencies.tar.gz");assert.equal(description.lockSha256,vendor.lock);assert.equal(await digest(join(depRoot,description.archive)),vendor.archive);
				await mkdir(build);await mkdir(join(build,"src"));await mkdir(join(build,".cargo"));const packageRoot=join(build,"tariff-quotes-1.0.0");
				exec("/usr/bin/tar",["-xzf",archive],build,env);await verify(packageRoot,"lean-bridge");assert.equal(await digest(join(packageRoot,"Cargo.lock")),vendor.lock);
				exec("/usr/bin/tar",["-xzf",join(depRoot,description.archive)],build,env);
				await writeFile(join(build,".cargo/config.toml"),'[source.crates-io]\nreplace-with="prepared"\n[source.prepared]\ndirectory="dependencies"\n',{flag: "wx"});
				await writeFile(join(build,"Cargo.toml"),'[package]\nname="portable-field-client"\nversion="0.0.0"\nedition="2021"\n[dependencies]\ntariff-quotes={path="tariff-quotes-1.0.0"}\n[profile.dev]\ndebug=0\nincremental=false\n',{flag: "wx"});
				await copyFile(fixture,join(build,"src/main.rs"));const isolated={...safe,PATH: "/usr/bin:/bin",RUSTC: bin,CARGO_HOME: join(build,"cargo-home"),CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1"};
				exec(env.LEAN_BRIDGE_CARGO,["generate-lockfile","--offline"],build,isolated);exec(env.LEAN_BRIDGE_CARGO,["build","--offline","--locked"],build,isolated);
				await mkdir(deployment);await rename(join(build,"target/debug/portable-field-client"),join(deployment,"fields"));
				details={compiled: await digest(join(deployment,"fields")),lock: await digest(join(build,"Cargo.lock")),vendor: vendor.archive,releaseLock: vendor.lock};await rm(build,{recursive: true});
				once=where=>exec(join(where,"fields"),[],where,{...safe,TMPDIR: where});
			}
			const first=once(deployment);assert.equal(first,expected);await rename(deployment,moved);const second=once(moved);assert.equal(second,first);
			floors.push({version,tool,program,details,runs: [first,second]});
		}
		finally
		{await rm(root,{recursive: true});}
	}
	rows[route]={tree: p.tree,receipt: p.receipt,archive: entry.archive,component: p.component,floors};console.log(route+"/"+host+" relocated fields "+sha256(canonicalJson(rows[route])));
}
clean();const raw=canonicalJson({schemaVersion: 1,candidate,verifier,host,original,sources,rows});await mkdir(resolve(dest));await writeFile(join(resolve(dest),"report.json"),raw,{flag: "wx"});console.log(host+" fields report "+sha256(raw));
