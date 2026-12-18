/** @file Run the unchanged installed structural Subtype test and preserve its two actual npm releases. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,open,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStructuralNpmRoots,structuralNpmArgument,structuralNpmFixture,structuralNpmInputs} from "./lib/repaired-structural-npm.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,where,...extra]=process.argv.slice(2);assert.ok(checkout&&where&&!extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git("rev-parse","HEAD"),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};
clean();for(const [p,id] of Object.entries(structuralNpmInputs))assert.equal(git("rev-parse","HEAD:"+p),id);
const {structuralSubtypeReview}=await import(pathToFileURL(join(cwd,"tests/helpers/structural-subtype-installed-fixture.mjs")));
const site=structuralNpmArgument(structuralSubtypeReview());const input=sha256(canonicalJson(structuralNpmInputs));
if(where==="--preflight")
{console.log("Verified structural Subtype scalar argument and original installed test: "+input);process.exit(0);}
assert.equal(process.env.GITHUB_ACTIONS,"true");const out=resolve(where),routes={};await mkdir(out);
for(const route of ["ordinary","reviewed"])
{
	const dir=join(out,route),retained=join(dir,"archives"),records=join(dir,"records"),tap=join(dir,"run.tap");
	await mkdir(dir);await mkdir(retained);const log=await open(tap,"wx");
	const title="installed npm structural Subtypes reproduce and relocate "+route;
	const env={...process.env,LEAN_BRIDGE_STRUCTURAL_NPM_CAPTURES: retained,LEAN_BRIDGE_STRUCTURAL_SUBTYPE_NPM_TEST: "1",LEAN_BRIDGE_STRUCTURAL_SUBTYPE_BROWSER_TEST: "1",LEAN_BRIDGE_TYPE_CORPUS_BROWSERS: "chromium,firefox,webkit",LEAN_BRIDGE_STRUCTURAL_SUBTYPE_NPM_ROUTES: route,LEAN_BRIDGE_STRUCTURAL_SUBTYPE_NPM_OUTPUT: records};
	console.log("Structural npm",route,"started",input);
	try
	{
		execFileSync(process.execPath,["--import",fileURLToPath(new URL("./observe-npm-structural-build.mjs",import.meta.url)),"--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+title+"$",structuralNpmFixture],{cwd,env,stdio: ["ignore",log.fd,log.fd]});
	}catch(e)
	{console.error((await readFile(tap,"utf8")).slice(-6500));throw e;}finally
	{await log.close();}
	const check=execFileSync(process.execPath,["scripts/check-structural-subtype-ci.mjs","--lane","node-browser","--route",route,"--producer",workshopPackageProduct,"--directory",join(records,route),"--tap",tap],{cwd,env});
	await writeFile(join(dir,"verification.json"),check,{flag: "wx"});
	routes[route]=[];
	for(const i of [0,1])
	{
		const p=join(retained,"author-"+i),v=JSON.parse(await readFile(join(p,"capture.json")));
		const report=JSON.parse(await readFile(join(records,route,"report.json"))),b=report.builds[i];
		assert.deepEqual([v.binding,v.component,v.runtime,v.receipt],[b.bindingIrSha256,b.componentArchiveSha256,b.runtimeArchiveSha256,b.receiptSha256]);
		const raw=await readFile(join(records,route,"build-"+i,"binding/binding-ir.json"));assert.equal(sha256(raw),v.ir);
		assert.deepEqual(structuralNpmArgument(JSON.parse(raw)),site);routes[route].push(v);
	}
	clean();console.log("Structural npm",route,"verified",sha256(canonicalJson(routes[route])));
}
const rootHash=checkStructuralNpmRoots(routes);const bytes=canonicalJson({product: workshopPackageProduct,verifier: process.env.GITHUB_SHA,input,routes,site,rootHash});
await writeFile(join(out,"comparison.json"),bytes,{flag: "wx"});console.log("Structural npm paired",sha256(bytes));
