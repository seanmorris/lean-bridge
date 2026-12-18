/** @file Execute all five named clients, including the three live browser profiles, against an existing release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installedBrowserCorpus} from "../tests/helpers/type-corpus-browser.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {stockFieldOrigin} from "./lib/stock-npm-field-origin.mjs";
import {checkNamedCallbackClients,namedCallbackInputs} from "./lib/successor-npm-checked-clients.mjs";
import {inspectNpmFieldSuite,npmFieldInputs} from "./lib/successor-npm-fields.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,mode,suite,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length);
const {r,expected,repair,callback,parent}=await stockFieldOrigin(suite,mode);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};
clean();
const blob=p=>git("show","HEAD:"+p),lock=JSON.parse(blob("package-lock.json"));
const inputs=await (callback?namedCallbackInputs:npmFieldInputs)(suite,blob);
assert.deepEqual(inputs.sources,expected.sources);
const dir="tests/fixtures/type-corpus/consumers/browser/";
for(const p of ["tests/helpers/type-corpus-browser-build.mjs",...["plain","react","worker-main","worker"].map(n=>dir+n+".mjs")])
	assert.deepEqual(await readFile(join(cwd,p)),blob(p));
if(out==="--preflight")
{console.log(suite,mode,"verified callers and original receipt");process.exit(0);}

const h=r.hosted,a=JSON.parse(corpusApi("artifacts/"+h.upload));
assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.expired,a.size_in_bytes,a.digest],[h.upload,h.run,r.verifier,false,h.bytes,h.digest]);
const observed=[];
const load=async path=>{
	const original=await import(pathToFileURL(join(cwd,path)));
	if(path!=="tests/helpers/type-corpus-browser.mjs")return original;
	return {...original,installedBrowserCorpus: async options=>{
		const result=await installedBrowserCorpus({...options,fixtureRepository: cwd});
		observed.push(options.profile);
		return result;
	}};
};
await withBoundedCandidateArchive(a,null,128,async folder=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const prior=await readFile(join(folder,callback?"named-callbacks.json":"by-name.json"));
	assert.equal(sha256(prior),sha256(canonicalJson(expected)));
	const options={folder,inputs,lock,load};
	if(callback)assert.equal(await readFile(join(folder,"comparison.json"),"utf8"),canonicalJson(r.base));
	// Supplying the hosted argument would replay archived browser data. Require six actual driver calls instead.
	const fresh=callback?await checkNamedCallbackClients({...options,comparison: r.base})
		:await inspectNpmFieldSuite({...options,pkg: suite,verifier: r.verifier,repair});
	assert.deepEqual(observed.sort(),["browser-javascript","browser-react","browser-worker"].flatMap(p=>[p,p]));
	assert.deepEqual(fresh,expected);
	clean();
	const bytes=canonicalJson(fresh);
	await writeFile(out,bytes,{flag: "wx"});
	console.log(suite,mode,"six guarded browser applications",parent,sha256(bytes));
});
