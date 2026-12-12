/** @file Download each repaired suite once, then independently verify its hosted calls and its relocated installation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,realpath,rm,statfs} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {downloadOwnedCandidateZip} from "./lib/owned-candidate-replay.mjs";
import {installedSuiteUpload} from "./lib/candidate-suite-replay.mjs";
import {phpWasmReplayArgs,successorPhpWasmOrigin} from "./lib/successor-php-wasm-origin.mjs";
import {phpWasmInputPins} from "./lib/repaired-php-wasm-inputs.mjs";

const {args,run,job,repair}=phpWasmReplayArgs(process.argv.slice(2)),[checkout,tar,dest,...extra]=args;
assert.ok(repair&&checkout&&tar&&dest&&!extra.length,"Expected --repair RUN JOB PRODUCT UPSTREAM_TARBALL NEW_DIRECTORY");
const cwd=await realpath(checkout),engine=await realpath(tar),out=resolve(dest),scripts=fileURLToPath(new URL("./",import.meta.url)),ids=["--repair",String(run),String(job)];
const launch=(file,...options)=>execFileSync(process.execPath,[join(scripts,file+".mjs"),...options],{stdio: "inherit"});
launch("check-repaired-php-wasm-inputs",cwd);
const product=successorPhpWasmOrigin("php-wasm-aliases",run,job,true);assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),product.artifactProduct);
await mkdir(out);
for(const slug of Object.keys(phpWasmInputPins))
{
	const suite="php-wasm-"+slug,lane=successorPhpWasmOrigin(suite,run,job,true),{a}=installedSuiteUpload(lane,suite);
	const available=await statfs(tmpdir());assert.ok(available.bavail*available.bsize>2*2**30+a.size_in_bytes+lane.maxMiB*2**20,"Insufficient scratch space to replay a wasm32 package");
	const work=await mkdtemp(join(tmpdir(),"lb-repaired-php-original-")),zip=join(work,"original.zip");
	try
	{
		await downloadOwnedCandidateZip(a,zip);
		const packet=slug==="aliases"||slug==="variants",field=slug==="collections";
		launch("replay-candidate-"+(packet?"zend-packets":field?"php-wasm-fields":"php-wasm-corpus"),...ids,cwd,...packet?[slug]:field?[]:[suite],join(out,suite+".json"),zip);
		launch("check-successor-php-wasm-install",...ids,slug,cwd,engine,join(out,"install-"+slug+".json"),zip);
	}
	finally
	{await rm(work,{recursive: true});}
}
launch("assemble-successor-php-wasm-corpus",...ids,out,join(out,"php-wasm-corpus-hosted.json"));
