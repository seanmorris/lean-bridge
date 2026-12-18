/** @file Reopen the authenticated price delivery and install by public package name on both author routes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {zendPriceControl,zendPriceRoutes} from "./lib/repaired-zend-price-builds.mjs";
import {installZendPrices} from "./lib/repaired-zend-price-installs.mjs";
import {checkStockPriceApplications} from "./lib/repaired-zend-price-applications.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";

const [mode,checkout,enginePath,phpHeaders,emsdk,dest,...rest]=process.argv.slice(2),repair=mode==="--repair";
assert.ok(dest&&(repair?rest.length===1:mode==="--control"&&!rest.length));
const cwd=await realpath(checkout);
/**
 * Authenticate the repaired price release before installing it by name.
 */
async function authenticateRepair()
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-price-origin-"));
	try
	{
		const file=join(scratch,"verified.json"),script=fileURLToPath(new URL("./replay-candidate-zend-prices.mjs",import.meta.url));
		execFileSync(process.execPath,[script,"--repair",cwd,file],{stdio: "inherit",timeout: 300000});
		const b=await readFile(file),out=resolve(rest[0]);
		try
		{await writeFile(out,b,{flag: "wx"});}catch(e)
		{if(e.code!=="EEXIST")throw e;assert.deepEqual(await readFile(out),b);}
		return JSON.parse(b);
	}finally
	{await rm(scratch,{recursive: true});}
}
const proof=repair?await authenticateRepair():await zendPriceControl(),sha=proof.candidate;
const git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",sha+":"+p),load=p=>import(pathToFileURL(join(cwd,p)).href);
assert.equal(git("rev-parse","HEAD").toString().trim(),sha);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const {pins,groups}=proof,origin=pins.original,a=JSON.parse(corpusApi("artifacts/"+origin.upload));
assert.deepEqual([a.id,a.size_in_bytes,a.digest,a.workflow_run.id,a.workflow_run.head_sha],[origin.upload,origin.bytes,origin.digest,proof.run,proof.verifier]);
assert.equal(a.expired,false);const boundary=await readFile(new URL("./fixtures/candidate-zend-fields/fields.php",import.meta.url)),engine=await corpusPhpEngine(await realpath(enginePath));
const phpSource=await realpath(phpHeaders),emsdkRoot=await realpath(emsdk);
await withBoundedCandidateArchive(a,null,32,async root=>{
	const b=await readFile(join(root,"comparison.json"));assert.equal(sha256(b),origin.comparison);assert.deepEqual(JSON.parse(b),groups.original);
	const routes={};for(const route of zendPriceRoutes)
{
		const row=groups.original.records.first.rows[route],fields=groups.fields.records[route];assert.deepEqual(groups.original.records.second.rows[route],row);
		assert.equal(fields.receipt,row.receipt);routes[route]=await installZendPrices({handoff: join(root,"first",route),row,fields,sources: groups.original.sources,boundary,boundaryHash: groups.fields.programHash,engine,load,blob,phpSource,emsdkRoot});
}
	const record={schemaVersion: 1,product: sha,run: proof.run,job: proof.job,log: proof.log,pins,routes};checkStockPriceApplications(record,proof);
	const out=canonicalJson(record);
	await writeFile(resolve(dest),out,{flag: "wx"});console.log("Independent stock Zend price installs: "+sha256(out));
});
