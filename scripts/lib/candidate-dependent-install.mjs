/** @file Exercise the direct dependent signature through source-free, offline npm installations. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,rename,symlink,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {dependentBrowsers,dependentPackage,dependentOutcome,checkDependentBrowserResult,checkDependentBrowserRun} from "./candidate-dependent-contract.mjs";
import {runStrictNestedCaller,runStrictNpmCaller,runStrictResolvedNpmCaller} from "./candidate-ts-records.mjs";
import {installSuccessorNpmByName} from "./successor-npm-name-install.mjs";
import {checkSpecializedBrowserResult,specializedNode,specializedPackage} from "./candidate-specialization.mjs";
import {checkFinBrowserResult,finOutcome,finPackage} from "./candidate-npm-fin-callbacks.mjs";
import {checkFieldOutcome,corpusPackages,fieldPackages,npmCorpusClients} from "./candidate-npm-corpus.mjs";
import {checkedNamedContracts} from "./successor-npm-checked-contract.mjs";
import {nestedNamedSelection,nestedPackage,nestedSuites} from "./successor-npm-nested-contract.mjs";

const caller=new URL("../../tests/fixtures/candidate-npm-consumers/direct-dependent.mjs",import.meta.url);
/**
 * Check the archive contents before and after moving a project and before serving its static builds.
 *
 * @param options - Original package pair, scratch directory and exact candidate's browser/installation helpers.
 * @param options.handoff - Original offline package pair.
 * @param options.scratch - Empty directory for consumer installations.
 * @param options.load - Import a helper from the pinned clean candidate.
 * @param options.route - Ordinary or reviewed author inputs.
 * @param options.facts - Verified archive identities.
 * @param options.nodeOnly - Reinstall Node and TypeScript during offline replay; don't relaunch browsers.
 * @param options.specialized - Select the finite-specialization package and its distinct callers.
 * @param options.fin - Select the package that checks bounded arguments and callback replies.
 * @param options.lock - If supplied, resolve the component by name and verify React against this candidate npm lock.
 * @param options.contractSuite - Optional original nullable or optional-argument contract.
 * @param options.contractCaller - Unmodified public caller read from the exact product commit.
 * @param options.fieldOutcome - For a collection field suite, exact original JS result from both builds.
 * @param [options.browserRun] - Independent browser driver; package manager and framework inputs still come from the candidate.
 */
export async function runDependentConsumers({handoff,scratch,load,route,facts,nodeOnly = false,specialized=false,fin=false,lock,contractSuite,contractCaller,fieldOutcome,browserRun})
{
	assert.ok(!(fin && specialized));
	const contracts={
		"host-null": ["host-null-demo","checkHostNull",{checks: 39,rejections: 17,positions: 5,nestedOptionDistinct: true}]
		, "direct-proof": ["direct-proof-erasure","checkDirectProofErasure",{checks: 1005,rejections: 4}]
		, "structural-subtype": ["structuralsubtypes","checkStructuralSubtypes",{checks: 3028,rejections: 1020}]
		, "optional-parameter": ["optional-parameters","checkOptionalParameters",{checks: 27,rejections: 7}]
		, ...checkedNamedContracts
	};
	const nested=nestedSuites.includes(contractSuite)?nestedNamedSelection(contractSuite,route):null;
	if(Object.hasOwn(npmCorpusClients,contractSuite))
	{
		const c=npmCorpusClients[contractSuite];contracts[contractSuite]=[corpusPackages[contractSuite][0],c.check,c.outcome];
	}
	if(nested)contracts[contractSuite]=[nestedPackage,"checkNestedCheckedRecords",nested.outcome];
	if(fieldOutcome)
	{
		assert.ok(Object.hasOwn(fieldPackages,contractSuite));checkFieldOutcome(contractSuite,fieldOutcome);
		contracts[contractSuite]=[contractSuite,"check"+contractSuite[0].toUpperCase()+contractSuite.slice(1),fieldOutcome];
	}
	const contract=contractSuite&&Object.hasOwn(contracts,contractSuite)&&contracts[contractSuite];
	if(contractSuite)assert.ok(contract&&lock&&!fin&&!specialized&&typeof contractCaller==="string");
	const pkg=contract?contract[0]:fin?finPackage:specialized?specializedPackage:dependentPackage,publicRoute=specialized?(route==="ordinary-source"?"ordinary":"reviewed"):route;
	const outcome=contract?contract[2]:fin?finOutcome:specialized?specializedNode:dependentOutcome;
	const check=contract?(o,profile)=>{
		assert.ok(dependentBrowsers.includes(profile));assert.match(o.hostVersion,/^\d+\.\d+/u);
		assert.deepEqual(o,{schemaVersion: 1,profile,module: pkg,realm: profile==="browser-worker"?"dedicated-worker":"window",results: outcome,hostVersion: o.hostVersion});
	}:fin?checkFinBrowserResult:specialized?(o,p)=>checkSpecializedBrowserResult(o,p,publicRoute):checkDependentBrowserResult;
	const browsers=nodeOnly ? null : await load("tests/helpers/type-corpus-browser.mjs");
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
	const receipt=JSON.parse(await readFile(join(handoff,"component-package-receipt.json")));
	const options=nested?",{resultOnly:"+String(nested.mode==="result-only")+"}":"";
	const source=contract?Buffer.from('import { '+contract[1]+' as check } from "./original.mjs";\nexport const executeCorpus = (_request,api) => check(api'+options+');\n'):await readFile(fin?new URL("../../tests/fixtures/candidate-npm-consumers/fin-callbacks.mjs",import.meta.url):specialized?new URL("../../tests/fixtures/specialization-consumers/javascript.mjs",import.meta.url):caller);
	const nodeSource=specialized?await readFile(new URL("../../tests/fixtures/candidate-npm-consumers/specialized-node.mjs",import.meta.url)):source;
	const trees={};
	for(const [name,item] of [[pkg,receipt.package],["@lean-bridge/runtime",receipt.runtime]])
	{
		const files=readClosedPackageTarGz(await readFile(join(handoff,item.archive)),{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
		trees[name]=Object.fromEntries([...files].map(([p,b])=>[p,sha256(b)]));
	}
	const verifyTree=async root=>{
		for(const [name,expected] of Object.entries(trees))
		{
			const dir=join(root,"node_modules",name),actual={};
			for(const p of await nativeArtifactPaths(dir)) actual[p]=sha256(await readFile(join(dir,p)));
			assert.deepEqual(actual,expected,name);
		}
	};
	const clean=root=>({HOME: root,PATH: join(root,"bin"),NODE_PATH: "",LC_ALL: "C",npm_config_userconfig: "/dev/null",npm_config_update_notifier: "false",CC: "/unavailable/compiler",CXX: "/unavailable/compiler",LEAN_BRIDGE_LEAN: "/unavailable/lean",LEAN_BRIDGE_RUNTIME_ROOT: "/unavailable/runtime"});
	const run=(root,args)=>execFileSync(process.execPath,args,{cwd: root,env: clean(root),encoding: "utf8",timeout: 120000}).trim();
	const npm=await realpath(join(dirname(process.execPath),"npm")),profiles={};
	for(const profile of ["node-javascript",...nodeOnly ? [] : dependentBrowsers])
	{
		const root=join(scratch,profile);await mkdir(root);
		const base=lock&&profile==="browser-react"?join(scratch,"locked-react-feed"):root;
		const framework=profile==="browser-react" ? await browsers.browserFrameworkArchives(base) : [];
		const resolved=lock?await installSuccessorNpmByName(root,handoff,pkg,framework.length?{framework,base,lock}:undefined):null;
		await mkdir(join(root,"bin"));await symlink(process.execPath,join(root,"bin/node"));
		const manifest=lock?JSON.parse(await readFile(join(root,"package.json"))):{private: true};
		await writeFile(join(root,"package.json"),canonicalJson({...manifest,type: "module"}));
		if(!lock)run(root,[npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(root,"empty-cache"),join(handoff,receipt.runtime.archive),join(handoff,receipt.package.archive),...framework.map(x=>join(root,x.archive))]);
		await verifyTree(root);await writeFile(join(root,"javascript.mjs"),profile==="node-javascript"?nodeSource:source);
		if(contract)await writeFile(join(root,"original.mjs"),contractCaller,{flag: "wx"});
		const request={module: pkg,profile,route: publicRoute};
		if(profile==="node-javascript")
		{
			const runner='import * as api from '+JSON.stringify(pkg)+';import {executeCorpus} from "./javascript.mjs";console.log(JSON.stringify(executeCorpus('+JSON.stringify(request)+',api)));\n';
			await writeFile(join(root,"index.mjs"),runner);const observation=JSON.parse(runCleanStockApplication(process.execPath,["index.mjs"],{cwd: root,env: clean(root),timeout: 120000}));assert.deepEqual(observation,outcome);
			const moved=join(scratch,"relocated");await rename(root,moved);await verifyTree(moved);assert.deepEqual(JSON.parse(runCleanStockApplication(process.execPath,["index.mjs"],{cwd: moved,env: clean(moved),timeout: 120000})),observation);
			profiles[profile]={node: process.version,observation,relocated: true,runner: sha256(runner),...lock?{resolved}:{}};continue;
		}
		await writeFile(join(root,"request.json"),canonicalJson(request));
		const phases=[];
		const consumer={
			validateObservation: (observation,phase)=>{check(observation,profile);phases.push({...phase,observation});}
			, beforeInstallRemoval: ()=>verifyTree(root)
		};
		const {browser}=await (browserRun??browsers.installedBrowserCorpus)({library: {npmModule: pkg},profile,root,framework,environment: clean(root),consumer});
		profiles[profile]={browser,phases,...lock?{resolved}:{}};
		checkDependentBrowserRun(profile,profiles[profile],facts,check);
	}
	const typed=nested?await runStrictNestedCaller(handoff,nested.mode,installSuccessorNpmByName):lock?await runStrictResolvedNpmCaller(handoff,pkg,installSuccessorNpmByName):await runStrictNpmCaller(handoff,pkg);
	assert.deepEqual([typed.receiptSha256,typed.component,typed.runtime,typed.declarationsSha256],[facts.receipt,facts.component,facts.runtime,facts.declarations]);
	return {source: sha256(source),...contract?{original: sha256(contractCaller)}:{},...specialized?{nodeSource: sha256(nodeSource)}:{},profiles: {...profiles,"node-typescript": typed}};
}
