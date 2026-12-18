/** @file Run original caller and observer from each wheel/gem/crate handoff, plus a Rust Ticket client. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,profile,dest,...rest]=successor||args[0]==="--frozen"?args.slice(1):args,targets={python: "pypi",ruby: "rubygems",rust: "cargo"};
assert.ok(checkout && !rest.length && (profile==="--preflight"?!dest:dest && Object.hasOwn(targets,profile)));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),helper=n=>load("tests/helpers/"+n+".mjs");
const {runIncomingConsumer}=await helper("native-incoming-consumers"),{copiedCleanEnvironment}=await helper("copied-fixture-install");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{leasedClosureFieldReviewedIr}=await helper("owned-aggregate-fixture");
const srcPath=new URL("./fixtures/candidate-ticket-exchange.rs",import.meta.url),program=await readFile(srcPath),opts={staged: true,hostFunctions: true,ticketExchange: true};
const {generateOwnedRustPackage}=await load("src/backends/rust/owned-package.mjs");
const generated=generateOwnedRustPackage(leasedClosureFieldReviewedIr(opts)).files["src/lib.rs"];
for(const s of ["pub fn new_ticket(a0: u32) -> Result<Ticket, Error>","pub fn ticket_serial(a0: &Ticket) -> Result<u32, Error>","pub fn exchange_ticket<F1: OwnedCallback1>(a0: &Ticket, a1: F1) -> Result<u32, Error>","for WithRecovery<F, Ticket>"]) assert.ok(generated.includes(s),s);
if(profile==="--preflight")
{console.log("Original pip, RubyGems and Cargo callers and Rust's public Ticket signature available");process.exit(0);}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
const dir=resolve(dest),out=join(dir,profile);await mkdir(out);assert.equal(await realpath("."),cwd);
const target=targets[profile],base=JSON.parse(await readFile(join(dir,"metadata/comparison.json"))),hash=o=>sha256(canonicalJson(o));
assert.deepEqual([base.schemaVersion,base.candidate,base.verifier],[1,candidate,verifier]);
const paths=profile==="python"?JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS):[profile==="ruby"?process.env.LEAN_BRIDGE_RUBY:process.env.LEAN_BRIDGE_RUSTC];
assert.equal(paths.length,profile==="python"?2:1);assert.equal(new Set(paths).size,paths.length);
const tool=p=>sha256(git("show",candidate+":"+p)),exec=(bin,args,where,env)=>execFileSync(bin,args,{cwd: where,env,maxBuffer: 2<<20,encoding: "utf8",timeout: 1800000});
const clients={};for(const route of ["ordinary","reviewed"])
{
	const [row,repeat]=base.observed[route];assert.deepEqual(row,repeat);
	const handoff=join(dir,"packages",route),depRoot=join(dir,"vendor",route),dependencies=JSON.parse(await readFile(join(depRoot,"dependencies.json")));
	assert.deepEqual(row.vendor,{lock: dependencies.lockSha256,archive: dependencies.sha256,metadata: hash(dependencies)});
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	const pkg=receipt.packages.find(p=>p.target===target),abi=receipt.profiles.find(p=>p.id===pkg.profile);assert.equal(result.receiptSha256,row.receiptSha256);assert.deepEqual(receipt.packages,row.packages);
	assert.deepEqual([pkg.name,pkg.version,pkg.artifacts.length],["tariff-quotes","1.0.0",1]);
	const all=[];
	for(const [i,bin] of paths.entries())
	{
		const scratch=await mkdtemp(join(tmpdir(),"portable-exchange-"+profile+"-")),env={...process.env,...profile==="python"?{LEAN_BRIDGE_PYTHON: bin}:{}};
		try
		{
			console.log(route+"/"+profile+"/"+i+": original offline caller");
			const version=exec(bin,[profile==="ruby"?"-v":"--version"],scratch,env).trim();
			if(profile==="python") assert.equal(version,"Python "+["3.11.18","3.12.16"][i]);
			else if(profile==="ruby") assert.match(version,/^ruby 3\.3\.12 /u);else assert.equal(version,"rustc 1.90.0 (1159e78c4 2025-09-14)");
			const app=join(scratch,"application"),original=await runIncomingConsumer({app,handoff,depRoot,dependencies,env,sourceSha256: row.src,route,pkg,profile: abi,application: true,tickets: true});
			const ext={python: "py",ruby: "rb",rust: "rs"}[profile],fixture="tests/fixtures/structured-types/tariff-";
			assert.deepEqual([original.clientSha256,original.observerSha256],[tool(fixture+"application-function."+ext),tool(fixture+"incoming-observer."+ext)]);
			assert.equal(original.bindingIrSha256,row.binding);assert.match(original.componentSha256,/^[0-9a-f]{64}$/u);
			let rustTicket=null;
			if(profile!=="rust")
			{assert.equal(original.ticketClientSha256,tool(fixture+"ticket-application."+ext));assert.deepEqual(original.ticketObserved,[1,1,1,1,1,1,0]);}
			else
			{
				const build=join(scratch,"cargo"),a=pkg.artifacts[0];await mkdir(build);await mkdir(join(build,".cargo"));await mkdir(join(build,"src"));
				const archive=join(handoff,a.path);assert.equal(sha256(await readFile(archive)),a.sha256);
				exec("/usr/bin/tar",["-xzf",archive],build,env);exec("/usr/bin/tar",["-xzf",join(depRoot,dependencies.archive)],build,env);
				const write=(p,s)=>writeFile(join(build,p),s,{flag: "wx"});
				await write(".cargo/config.toml",'[source.crates-io]\nreplace-with="prepared"\n[source.prepared]\ndirectory="dependencies"\n');
				await write("Cargo.toml",'[package]\nname="ticket-exchange-downstream"\nversion="0.0.0"\nedition="2021"\n[dependencies]\ntariff-quotes={path="tariff-quotes-1.0.0"}\n[profile.dev]\ndebug=0\nincremental=false\n');
				await copyFile(srcPath,join(build,"src/main.rs"));
				const isolated={...copiedCleanEnvironment,PATH: "/usr/bin:/bin",RUSTC: bin,CARGO_HOME: join(build,"cargo-home"),CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1"};
				exec(env.LEAN_BRIDGE_CARGO,["generate-lockfile","--offline"],build,isolated);exec(env.LEAN_BRIDGE_CARGO,["build","--offline","--locked"],build,isolated);
				const lock=sha256(await readFile(join(build,"Cargo.lock"))),deployed=join(scratch,"release");await mkdir(deployed);
				const file=join(deployed,"exchange");await rename(join(build,"target/debug/ticket-exchange-downstream"),file);
				const executable=sha256(await readFile(file));await rm(build,{recursive: true});await rm(app,{recursive: true});
				const once=where=>exec(join(where,"exchange"),[],where,{...copiedCleanEnvironment,TMPDIR: where,LEAN_NUM_THREADS: "1"});
				const first=once(deployed),moved=join(scratch,"relocated");await rename(deployed,moved);const second=once(moved);assert.equal(second,first);
				assert.equal(first,"transferred=[1, 43, 72, 4294967294]; rejected=4; recovered=4\n");rustTicket={program: sha256(program),executable,lock,first,second};
			}
			all.push({version,tool: sha256(await readFile(bin)),archive: pkg.artifacts[0].sha256,original,rustTicket});
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	clients[route]={receipt: result.receiptSha256,all};console.log(route+"/"+profile+" installed exchange "+hash(clients[route]));
}
const record={schemaVersion: 1,candidate,verifier,profile,comparison: hash(base),clients};
clean();await writeFile(join(out,"report.json"),canonicalJson(record),{flag: "wx"});console.log(profile+" exchange report "+hash(record));
