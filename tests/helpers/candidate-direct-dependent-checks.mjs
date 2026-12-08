/** @file Negative controls for a direct dependent signature, not evidence of installed behavior. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createRequire} from "node:module";
import {cp,mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {generateJavaScriptPackage} from "../../src/backends/javascript/generate.mjs";
import {directDependentContract,dependentOutcome,engines,checkDependentBrowserRun} from "../../scripts/lib/candidate-dependent-contract.mjs";
import {dependentSignatureReview} from "./dependent-signature-fixture.mjs";
import {executeCorpus} from "../fixtures/candidate-npm-consumers/direct-dependent.mjs";

test("the strict caller type-checks against the generated public declaration, including wrong-arity and wrong-type controls",async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-dependent-types-"));t.after(()=>rm(root,{recursive: true}));
	const dir=join(root,"node_modules/dependentsignatures");await mkdir(dir,{recursive: true});
	const pkg=generateJavaScriptPackage(dependentSignatureReview());await writeFile(join(dir,"index.d.ts"),pkg["index.d.ts"]);
	await writeFile(join(dir,"package.json"),JSON.stringify({name: "dependentsignatures",type: "module",types: "./index.d.ts"}));
	await cp(new URL("../fixtures/candidate-npm-consumers/dependentsignatures.ts",import.meta.url),join(root,"client.mts"));
	const compilerOptions={strict: true,skipLibCheck: false,noEmit: true,module: "NodeNext",target: "ES2022",types: [],lib: ["ES2022","ESNext.Disposable","DOM"]};
	await writeFile(join(root,"tsconfig.json"),JSON.stringify({compilerOptions,files: ["client.mts"]}));
	const tsc=createRequire(import.meta.url).resolve("typescript/lib/tsc");
	execFileSync(process.execPath,[tsc,"-p","tsconfig.json"],{cwd: root,timeout: 60000,env: {...process.env,NODE_DISABLE_COMPILE_CACHE: "1"}});
});

test("the shipped direct guard must refer to the earlier live parameter, including compiler-derived binder names",()=>{
	for(const names of [["bound","value"],["arg0","arg1"]])
	{
		const ir=dependentSignatureReview(),[d]=ir.declarations;d.parameters.forEach((p,i)=>{p.name=names[i];});
		const pkg=generateJavaScriptPackage(ir),js=pkg["index.mjs"],ts=pkg["index.d.ts"];
		assert.deepEqual(directDependentContract(ir,js,ts).names,names);
		assert.throws(()=>directDependentContract(ir,js.replace("assertFin("+names[1]+", "+names[0],"assertFin("+names[1]+", 10"),ts));
		assert.throws(()=>directDependentContract(ir,js,ts.replace("bigint","number")));
		for(const predicate of [{kind: "fin",bound: 10},{kind: "fin-field",field: "bound"},{kind: "fin-parameter",parameter: 1}])
		{
			const altered=structuredClone(ir);altered.declarations[0].source.extensions["lean-lang.org/refinements"].parameters[1]=predicate;
			assert.throws(()=>directDependentContract(altered,js,ts));
		}
	}
});

test("the public caller distinguishes equality, above-bound, recovery and exact arbitrary precision",()=>{
	const run=f=>executeCorpus({module: "dependentsignatures"},{dependent: f});
	const checked=(b,v)=>{if(v>=b) throw new TypeError("dependent.value must be bigint below "+b);return b+v;};
	assert.deepEqual(run(checked),dependentOutcome);
	for(const f of [(b,v)=>b+v,(b,v)=>checked(10n,v),(b,v)=>BigInt(Number(checked(b,v))),(b,v)=>{if(v>b) throw Error("out");return b+v;}]) assert.throws(()=>run(f));
});

test("a browser receipt cannot silently drop an engine, rerun, recovery, or worker realm",()=>{
	const profile="browser-worker",facts={wasm: "side",core: "core"},assets=[{sha256: "side"},{sha256: "core"}];
	const obs={schemaVersion: 1,profile,module: "dependentsignatures",hostVersion: "123.0",realm: "dedicated-worker",results: dependentOutcome};
	const executions=engines.map(engine=>({engine,variant: "production",observation: obs,assets,failedAssetRecovery: true,lifecycle: {created: 2,terminated: 2,live: 0}}));
	const browser={requestedEngines: engines,externalNetworkBlocked: true,installedSourcesRemoved: true,installedAssets: assets,executions};
	const phases=engines.flatMap(engine=>["first","rerun","worker-restart","failure-recovery"].map(phase=>({engine,variant: "production",phase,observation: obs})));
	const report={browser,phases};
	checkDependentBrowserRun(profile,report,facts);
	for(const edit of [r=>r.browser.executions.pop(),r=>r.phases.pop(),r=>{r.phases[0].observation.realm="window";},r=>{r.browser.executions[0].failedAssetRecovery=false;}])
	{const bad=structuredClone(report);edit(bad);assert.throws(()=>checkDependentBrowserRun(profile,bad,facts));}
});
