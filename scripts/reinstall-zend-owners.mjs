/** Independently install the authenticated primary and peer handoffs with stock npm and Composer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {compareZendOwnerBuilds,summarizeZendOwners,zendOwnerBuildControl,zendOwnerOrigin} from "./lib/repaired-zend-owner-builds.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
import {installZendOwnerRoute} from "./lib/stock-zend-owner-install.mjs";
import {checkStockZendOwnerApp,zendOwnerCallerInputs} from "./lib/stock-zend-owner-evidence.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [mode,checkout,tarball,php,emsdk,directory,...options]=process.argv.slice(2),repair=mode==="--repair",id=s=>/^[1-9]\d*$/u.test(s)&&Number.isSafeInteger(Number(s));
const checkOnly=options.at(-1)==="--check-only";if(checkOnly)options.pop();
assert.ok(directory&&(repair?options.length>=2&&id(options[0])&&id(options[1]):mode==="--control"&&options.length>=1),"Expected --control CHECKOUT ENGINE PHP_HEADERS EMSDK OUTPUT_DIR ORIGINAL_ZIP [ROUTE], or --repair ... RUN JOB [ROUTE]");
const kit=await realpath(checkout),out=await realpath(directory),product=repair?workshopPackageProduct:zendOwnerOrigin.candidate;
const git=(...a)=>execFileSync("git",a,{cwd:kit});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const control=await zendOwnerBuildControl(),routes=Object.keys(control.rows),filter=options[repair?2:1];
assert.ok(options.length===(repair?2:1)+(filter?1:0)&&(!filter||routes.includes(filter)));const selected=filter?[filter]:routes;
for(const r of selected){const p=join(out,r+".json");if(checkOnly)assert.ok((await lstat(p)).isFile());else await assert.rejects(lstat(p),{code:"ENOENT"});}
const verifier="08a2fadff0709e5e6de3aebafe851b0f0d9fd667";let h,a,saved=null;
if(repair){
	assert.deepEqual(options.slice(0,2),["49087286973","150995630929"],"Expected the pinned repaired ownership run and job");
	const lane={run:Number(options[0]),job:Number(options[1]),verifier,tag:"repaired-zend-owners",only:"repaired-zend-owners",artifactPrefix:"",artifactProduct:product,
		workflow:"candidate-zend-envelope.yml",title:"Installed PHP-Wasm ownership across two packages in Node and Chromium",
		setup:["Check out verifier","Check out the immutable candidate","Check the immutable checkout and verify the installer","Install the locked PHP-Wasm SDK and Chromium","Restore the authenticated shared runtime if its upload is available"],
		execution:"Build primary and peer packages twice and exercise installed ownership",uploadStep:"Retain owned PHP-Wasm packages and both original host reports",requireSuccess:true,maxMiB:160};
	const origin=singleSuccessorUpload(lane);a=origin.a;h={run:lane.run,job:lane.job,attempt:1,verifier,upload:a.id,bytes:a.size_in_bytes,digest:a.digest,log:sha256(origin.log)};
}else{
	saved=await realpath(options[0]);const o=zendOwnerOrigin;a={id:o.upload,size_in_bytes:o.bytes,digest:"sha256:"+o.archive};
	h={run:o.run,job:o.job,attempt:1,verifier:product,upload:a.id,bytes:a.size_in_bytes,digest:a.digest};
}
const engine=await corpusPhpEngine(await realpath(tarball)),phpSource=await realpath(php),emsdkRoot=await realpath(emsdk),load=f=>import(pathToFileURL(join(kit,f)));
process.chdir(kit);await withBoundedCandidateArchive(a,saved,160,async rawRoot=>{
	const base=join(rawRoot,"owned-checked-record-php-wasm"),raw=await readFile(join(base,"packages.json")),doc=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(doc));
	const rows=summarizeZendOwners(doc,repair);let buildSha=null;
	if(repair){
		compareZendOwnerBuilds(control.rows,rows);const saved=await readFile(join(base,"repair-comparison.json"));buildSha=sha256(saved);
		const tap=await readFile(join(rawRoot,"zend-owners.tap"));
		assert.equal(saved.toString(),canonicalJson({scope:"repaired-installed-zend-owned-records",product,verifier,report:sha256(raw),tap:sha256(tap),rows}));
	}else{assert.equal(sha256(raw),zendOwnerOrigin.report);assert.deepEqual(rows,control.rows);}
	for(const route of selected){
		const [author,...suffix]=route.split("-"),group=doc.reports.find(r=>r.mode===suffix.join("-")),hosted=group.observations.find(o=>o.reviewed===(author==="reviewed"));
		const file=join(out,route+".json"),savedApp=checkOnly?await readFile(file):null;
		const app=checkOnly?JSON.parse(savedApp).app:await installZendOwnerRoute({base,route,ref:rows[route],hosted,load,engine,phpSource,emsdkRoot});
		checkStockZendOwnerApp(route,rows[route],zendOwnerCallerInputs(hosted),app);
		const result={scope:"stock-installed-zend-owner",product,origin:h,buildSha,report:sha256(raw),engine:engine.sha256,row:rows[route],app};
		const bytes=canonicalJson(result);
		if(checkOnly)assert.equal(savedApp.toString(),bytes);else await writeFile(file,bytes,{flag:"wx"});
		console.log(route,checkOnly?"verified":"written",sha256(bytes));
	}
});
