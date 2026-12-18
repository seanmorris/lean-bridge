/** @file Relocate and exercise a pair of independently released packages on one shared heap. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {ledgerPackage} from "./candidate-ledger-contract.mjs";
import {checkLedgerFaults,diagnosticBytes,faultRequests} from "./candidate-ledger-fault-contract.mjs";
import {deployLedgerFaults} from "./candidate-ledger-fault-deploy.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const callerPaths={"calls.mjs": "tests/helpers/javascript-wasm-callback-io-calls.mjs","consumer.mts": "tests/fixtures/javascript-wasm-callback-io/consumer.mts","react.mjs": "tests/fixtures/javascript-wasm-callback-io/react.mjs"};
const js='import {exercise} from "./calls.mjs";console.log(JSON.stringify(await exercise(JSON.parse(process.argv[2]))));\n';
/**
 * Refuse incompatible peer kits before starting any installed program.
 *
 * @param sets - Original Ledger and Ticket package directories, in that order.
 */
export async function ledgerPeerKit(sets)
{
	assert.equal(sets.length,2);const components=[],runtimes=[],receipts=[],identities=[];
	for(const [i,path] of sets.entries())
	{
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(path,"package-set-receipt.json")});
		receipts.push(result.receiptSha256);assert.equal(receipt.packages.length,2);
		const [component,runtime]=["component","runtime"].map(role=>receipt.packages.find(p=>p.role===role));
		assert.equal(component.name,[ledgerPackage,"owned-aggregates"][i]);assert.equal(runtime.name,"@lean-bridge/runtime");
		assert.deepEqual(component.requires,[{ecosystem: "npm",name: runtime.name,version: runtime.version}]);
		assert.equal(component.runtimeIdentity,runtime.runtimeIdentity);identities.push(runtime.runtimeIdentity);
		for(const [pkg,target] of [[component,components],[runtime,runtimes]])
		{
			assert.equal(pkg.artifacts.length,1);const {path: archive,sha256: digest}=pkg.artifacts[0],file=join(path,archive);
			assert.equal(sha256(await readFile(file)),digest);target.push({file,digest,name: pkg.name});
		}
	}
	assert.equal(identities[0],identities[1],"components require different runtime identities");
	assert.equal(runtimes[0].digest,runtimes[1].digest,"components require different runtime archive bytes");
	return {packages: [...components,runtimes[0]],receipts,identity: identities[0]};
}
/**
 * Install without registry or lifecycle hooks, check every installed file, and exercise fresh heaps.
 *
 * @param options - Candidate checkout, private destination, and verified original package directories.
 * @param options.cwd - Immutable candidate checkout.
 * @param options.work - Empty workspace for this route.
 * @param options.sets - Ledger and Ticket original handoffs.
 * @param options.nodeOnly - Replay only installed JS and emitted TypeScript locally.
 */
export async function runLedgerFaultClients({cwd,work,sets,nodeOnly=false})
{
	const req=createRequire(join(cwd,"package.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
	const original=p=>execFileSync("git",["show",corpusCandidate+":"+p],{cwd});
	const digest=async p=>sha256(await readFile(p)),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
	const npm=await realpath(join(dirname(process.execPath),"npm")),tsc=req.resolve("typescript/lib/tsc");
	const clean={PATH: dirname(process.execPath),HOME: work,LC_ALL: "C",npm_config_userconfig: "/dev/null",npm_config_update_notifier: "false"};
	const noTools={...clean,PATH: "/no-author-tools"};
	const run=(dir,args,env)=>execFileSync(process.execPath,args,{cwd: dir,env,encoding: "utf8",timeout: 120000}).trim();
	const app=join(work,"app"),moved=join(work,"moved"),kit=await ledgerPeerKit(sets);await mkdir(app);
	const trees={};
	for(const p of kit.packages)
	{
		const files=readClosedPackageTarGz(await readFile(p.file),{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
		trees[p.name]=Object.fromEntries([...files].map(([path,b])=>[path,sha256(b)]));
	}
	const verify=async root=>{
		for(const [name,tree] of Object.entries(trees))
		{
			const d=join(root,"node_modules",name),actual={};
			for(const p of await nativeArtifactPaths(d)) actual[p]=await digest(join(d,p));
			assert.deepEqual(actual,tree,name);
		}
	};
	const sources={},diagnostic=await diagnosticBytes(original("tests/fixtures/javascript-wasm-callback-io/fault.c"));
	for(const [n,p] of Object.entries(callerPaths))
	{const b=original(p);await writeFile(join(app,n),b);sources[n]=sha256(b);}
	await writeFile(join(app,"use.mjs"),js);sources["use.mjs"]=sha256(js);
	await writeFile(join(app,"fault.wasm"),diagnostic);
	await writeFile(join(app,"package.json"),'{"private":true,"type":"module"}');
	const frameworks=nodeOnly?[]:await (await load("tests/helpers/javascript-ledger-delivery.mjs")).ledgerFrameworkArchives(work);
	run(app,[npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(work,"empty-cache"),...kit.packages.map(p=>p.file),...frameworks],clean);
	await verify(app);
	await (await load("tests/helpers/javascript-callback-io-delivery.mjs")).writeCallbackLoaders(app,[ledgerPackage,"owned-aggregates"]);
	sources["loaders.mjs"]=await digest(join(app,"loaders.mjs"));
	await writeFile(join(app,"tsconfig.json"),canonicalJson({files: ["consumer.mts"],compilerOptions: {strict: true,skipLibCheck: false,types: [],allowJs: true,target: "ES2022",module: "NodeNext",outDir: "compiled"}}));
	run(app,[tsc,"-p","tsconfig.json"],noTools);await copyFile(join(app,"fault.wasm"),join(app,"compiled/fault.wasm"));
	const observe=dir=>Object.fromEntries([["node","use.mjs"],["typescript","compiled/consumer.mjs"]].map(([name,script])=>[name,faultRequests.map(request=>JSON.parse(run(dir,[script,JSON.stringify(request)],noTools)))]));
	const first=observe(app),emitted=await digest(join(app,"compiled/consumer.mjs"));await rename(app,moved);
	await rm(join(moved,"consumer.mts"));await verify(moved);assert.equal(await digest(join(moved,"compiled/consumer.mjs")),emitted);
	const host={first,moved: observe(moved),emitted,compiler: await digest(join(dirname(tsc),"_tsc.js")),typescript: run(moved,[tsc,"--version"],noTools),node: process.version};
	checkLedgerFaults(host,undefined,true);
	const base={sources,host,receipts: kit.receipts,archives: kit.packages.map(p=>p.digest),runtimeIdentity: kit.identity};
	if(nodeOnly) return base;
	const wasm=[trees[ledgerPackage]["internal/component.wasm"],trees["owned-aggregates"]["internal/component.so.wasm"],trees["@lean-bridge/runtime"]["internal/main.wasm"],sha256(diagnostic)].sort();
	const deployment=await deployLedgerFaults({cwd,work,moved,wasm});checkLedgerFaults(host,deployment.browsers);
	return {...base,...deployment};
}
