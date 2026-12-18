/** @file Run public Ledger calls in offline installations, move them, and deploy only their bundled assets. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,readdir,realpath,rename,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,join,sep} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {ledgerBrowsers} from "./candidate-ledger-browser.mjs";
import {common,ledgerTyped,ledgerPackage} from "./candidate-ledger-contract.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const paths={"calls.mjs": "tests/helpers/javascript-wasm-io-calls.mjs","consumer.mts": "tests/fixtures/javascript-ledger/consumer.mts","react.mjs": "tests/fixtures/javascript-ledger/react.mjs","worker.mjs": "tests/fixtures/javascript-ledger/worker.mjs"};
const js='import * as api from "@example/ledger-io";import {exercise} from "./calls.mjs";console.log(JSON.stringify(exercise(api)));\n';
const entry='const run=async()=>{if(location.search==="?page"){const [{exercise},api]=await Promise.all([import("./calls.mjs"),import("@example/ledger-io")]);return exercise(api);}return (await import("./react.mjs")).runUI();};run().then(r=>globalThis.ledgerDone=r,e=>globalThis.ledgerFailed=String(e.stack??e));\n';
/**
 * Verify installed bytes and run the archived callers; nodeOnly is used for independent replay.
 *
 * @param options - Pinned candidate cwd, isolated work tree, original package set, archive facts and replay mode.
 * @param options.cwd - Pinned candidate checkout.
 * @param options.work - New private consumer workspace.
 * @param options.set - Complete original release handoff.
 * @param options.facts - Independently verified archive metadata.
 * @param options.nodeOnly - Do not build browser assets when replaying only Node and strict TypeScript.
 */
export async function runLedgerConsumers({cwd,work,set,facts,nodeOnly=false})
{
	const req=createRequire(join(cwd,"package.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
	const npm=await realpath(join(dirname(process.execPath),"npm")),tsc=req.resolve("typescript/lib/tsc");
	const clean={PATH: dirname(process.execPath),HOME: work,LC_ALL: "C",npm_config_userconfig: "/dev/null",npm_config_update_notifier: "false"};
	const run=(dir,args,env)=>execFileSync(process.execPath,args,{cwd: dir,env,encoding: "utf8",timeout: 120000}).trim();
	const app=join(work,"app"),moved=join(work,"moved");await mkdir(app);
	const trees={};
	for(const [name,item] of [[ledgerPackage,facts.component],["@lean-bridge/runtime",facts.runtime]])
	{
		const bytes=await readFile(join(set,item.path));assert.equal(sha256(bytes),item.sha256);
		trees[name]=Object.fromEntries([...readClosedPackageTarGz(bytes,{root: "package",maxInput: 16<<20,maxBytes: 64<<20})].map(([p,b])=>[p,sha256(b)]));
	}
	const verify=async root=>{
		for(const [name,tree] of Object.entries(trees))
		{
			const dir=join(root,"node_modules",name),actual={};
			for(const p of await nativeArtifactPaths(dir)) actual[p]=sha256(await readFile(join(dir,p)));
			assert.deepEqual(actual,tree,name);
		}
	};
	await writeFile(join(app,"package.json"),'{"private":true,"type":"module"}');
	const frameworks=nodeOnly?[]:await (await load("tests/helpers/javascript-ledger-delivery.mjs")).ledgerFrameworkArchives(work);
	run(app,[npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(work,"empty-cache"),join(set,facts.runtime.path),join(set,facts.component.path),...frameworks],clean);
	await verify(app);const sources={};
	for(const [name,path] of Object.entries(paths))
	{
		const b=execFileSync("git",["show",corpusCandidate+":"+path],{cwd});sources[name]=sha256(b);await writeFile(join(app,name),b);
	}
	await writeFile(join(app,"use.mjs"),js);
	const noTools={...clean,PATH: "/no-author-tools"};
	await writeFile(join(app,"tsconfig.json"),canonicalJson({files: ["consumer.mts"],compilerOptions: {strict: true,skipLibCheck: false,types: [],allowJs: true,target: "ES2022",module: "NodeNext",outDir: "compiled"}}));
	run(app,[tsc,"-p","tsconfig.json"],noTools);
	const readHost=dir=>({node: JSON.parse(run(dir,["use.mjs"],noTools)),typescript: JSON.parse(run(dir,["compiled/consumer.mjs"],noTools))});
	const expected={node: common,typescript: ledgerTyped};assert.deepEqual(readHost(app),expected);
	const emitted=async dir=>sha256(await readFile(join(dir,"compiled/consumer.mjs")));
	const emittedSha256=await emitted(app);await rename(app,moved);await rm(join(moved,"consumer.mts"));
	await verify(moved);assert.equal(await emitted(moved),emittedSha256);assert.deepEqual(readHost(moved),expected);
	const host={...expected,relocated: true,emittedSha256,compiler: sha256(await readFile(join(dirname(tsc),"_tsc.js"))),tsc: run(moved,[tsc,"--version"],noTools),nodeVersion: process.version,source: sha256(js)};
	if(nodeOnly) return {sources,host};
	await writeFile(join(moved,"index.html"),'<main id="ledger"></main><script type="module" src="./entry.mjs"></script>');
	await writeFile(join(moved,"entry.mjs"),entry);
	const deps=join(moved,"node_modules")+sep,audit=()=>({
		name: "installed-only-ledger"
		, load: id=>{
			if(!id.startsWith("\0") && id.includes(sep+"node_modules"+sep)) assert.ok(id.startsWith(deps),id);
			return null;
		}
	});
	const {build}=await import(pathToFileURL(req.resolve("vite")).href);
	await build({root: moved,configFile: false,publicDir: false,envDir: false,logLevel: "error",plugins: [audit()],worker: {format: "es",plugins: ()=>[audit()]},build: {target: "esnext",assetsInlineLimit: 0}});
	const site=join(work,"site");await rename(join(moved,"dist"),site);await rm(moved,{recursive: true});
	const assets=join(site,"assets"),wasm=[];
	for(const n of await readdir(assets)) if(n.endsWith(".wasm")) wasm.push(sha256(await readFile(join(assets,n))));
	assert.deepEqual([...new Set(wasm)].sort(),[facts.wasm,facts.core].sort());
	const {startSiteServer}=await load("site/serve.mjs");
	const browsers=await ledgerBrowsers(site,req("playwright"),startSiteServer,[facts.wasm,facts.core].sort());
	return {sources,host,entry: sha256(entry),browsers};
}
