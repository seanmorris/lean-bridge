/** @file Build the exact Gauge and Inspector Cargo archives in two disjoint roots; run the unmodified public caller. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,readdir,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {rustPairInputs} from "./lib/candidate-rust-pair-inputs.mjs";
import {pairHash} from "./lib/candidate-rust-pair-archives.mjs";
import {readRustPairTrial} from "./lib/candidate-rust-pair-trial.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),get=p=>git("show","HEAD:"+p),preflight=dest==="--preflight";
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();const inputs=rustPairInputs(get);
for(const [p,d] of Object.entries(inputs.sources))assert.equal(sha256(await readFile(join(cwd,p))),d,p);
/**
 * Stage the Rust pair trial and its test dependencies.
 *
 * @param root - Root of the isolated build or deployment.
 * @param trial - Recorded application trial.
 * @param temporary - Temporary directory for the isolated application.
 */
async function stage(root,trial,temporary)
{
	const entry=join(root,inputs.test),helpers=dirname(entry);await mkdir(helpers,{recursive: true});await symlink(join(cwd,"src"),join(root,"src"));
	for(const name of ["offline-author-cli","native-host-import-check"])await symlink(join(cwd,"tests/helpers/"+name+".mjs"),join(helpers,name+".mjs"));
	await writeFile(entry,get(inputs.test),{flag: "wx"});const url=p=>JSON.stringify(pathToFileURL(join(cwd,"tests/helpers/"+p+".mjs")).href);
	const observer=JSON.stringify(new URL("./lib/candidate-rust-pair-observer.mjs",import.meta.url).href),hooks=join(helpers,"hooks.mjs");
	await writeFile(hooks,[
		"import {runNativeTool as run} from "+url("native-effect-consumers")+";"
		, "import {installRustHostApp as install} from "+url("rust-host-installed-app")+";"

		, "import {observeRustPair} from "+observer+";"
		, "export const {invoke,installed}=observeRustPair({run,install,..."+JSON.stringify({inputs,trial,temporary})+"});"].join("\n"),{flag: "wx"});
	await writeFile(join(helpers,"native-effect-consumers.mjs"),'export {invoke as runNativeTool} from "./hooks.mjs";',{flag: "wx"});
	await writeFile(join(helpers,"rust-host-installed-app.mjs"),'export {installed as installRustHostApp} from "./hooks.mjs";',{flag: "wx"});
	for(const v of Object.values(await import(pathToFileURL(hooks))))assert.equal(typeof v,"function");
	return entry;
}
const scratch=await mkdtemp(join(tmpdir(),"lb-installed-rust-pair-"));
try
{
	if(preflight)
	{await stage(join(scratch,"test"),"/unused/trial","/unused/temporary");console.log("Verified Rust pair inputs, inspector and real downstream installer: "+pairHash(inputs));}
	else
	{
		const output=resolve(dest),verifier=process.env.GITHUB_SHA;assert.equal(process.env.GITHUB_ACTIONS,"true");assert.match(verifier,/^[a-f0-9]{40}$/u);
		assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));assert.equal(output,join(process.env.GITHUB_WORKSPACE,"rust-pair"));await mkdir(output);
		const tools={};for(const [name,key] of [["cargo","LEAN_BRIDGE_CARGO"],["rustc","LEAN_BRIDGE_RUSTC"]])
		{
			const bin=await realpath(process.env[key]),version=execFileSync(bin,["--version"],{encoding: "utf8"}).trim();assert.ok(version.startsWith(name+" 1.90.0 "));
			tools[name]={version,sha256: sha256(await readFile(bin))};
		}
		const trials=[];
		for(const pass of ["first","second"])
		{
			const trial=join(output,pass),temporary=join(scratch,pass),home=join(scratch,pass+"-home"),reports=join(trial,"original");
			for(const d of [trial,join(trial,"crates"),temporary,home,reports])await mkdir(d);
			const entry=await stage(join(scratch,pass+"-test"),trial,temporary),env={...process.env
				, HOME: home,XDG_CACHE_HOME: join(home,"cache"),TMPDIR: temporary
				, LEAN_BRIDGE_CACHE: "off"
				, CARGO_NET_OFFLINE: "true"
				, LEAN_BRIDGE_RUST_HOST_RECORD_OUTPUT: reports};delete env.RUSTC_WRAPPER;delete env.RUSTC_WORKSPACE_WRAPPER;
			console.log("Rust pair "+pass+" clean build started");
			let tap;try
			{tap=execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",entry],{cwd,env,timeout: 65*60_000,maxBuffer: 8<<20});}
			catch(e)
			{console.error(String(e.stdout??"").slice(-14000));throw e;}
			assert.ok(!(await readdir(temporary)).some(n=>n.startsWith("cargo-host-record-")));await writeFile(join(trial,"run.tap"),tap,{flag: "wx"});
			const t=await readRustPairTrial(trial,inputs);for(const [r,h] of Object.entries(t.routeHashes))console.log("Rust pair "+pass+"/"+r+" verified "+h);
			trials.push({pass,semantic: pairHash(t.semantic),original: t.original,routes: t.routeHashes});clean();
		}
		assert.deepEqual(trials[0].routes,trials[1].routes);assert.equal(trials[0].semantic,trials[1].semantic);
		const comparison={candidate,verifier,inputs,tools,trials};await writeFile(join(output,"comparison.json"),canonicalJson(comparison),{flag: "wx"});
		console.log("Verified installed Rust pair fields "+pairHash(comparison));
	}
}finally
{await rm(scratch,{recursive: true});}
