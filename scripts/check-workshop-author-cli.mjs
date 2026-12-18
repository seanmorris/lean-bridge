/** @file Refuse to build a pthread runtime unless the real, offline-installed author CLI loads its release graph. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct,workshopPackageManifestPins} from "./lib/workshop-package-repair.mjs";

const [checkout,...extra]=process.argv.slice(2);assert.ok(checkout&&!extra.length);const cwd=await realpath(checkout);
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),workshopPackageProduct);
const file="src/release/linux-sdk-layout.mjs",hash="3d999895afc8f1187d5ea7c79c9df3491e945fea656cbafecb79037c5c52c9a4";
for(const [path,[before,after]] of Object.entries(workshopPackageManifestPins))
{
	const raw=await readFile(join(cwd,path),"utf8");assert.equal(sha256(raw),after);
	assert.equal(sha256(raw.replace('    "'+file+'",\n',"")),before);
}
assert.equal(sha256(await readFile(join(cwd,file))),hash);
const root=await mkdtemp(join(tmpdir(),"lb-author-imports-"));
try
{
	const feed=join(root,"feed"),app=join(root,"consumer"),run=(cmd,args,dir)=>execFileSync(cmd,args,{cwd: dir,encoding: "utf8",timeout: 120000});
	const {archive}=JSON.parse(run(process.execPath,["scripts/build-cli-npm-package.mjs","--output",feed],cwd));
	assert.match(archive.path,/^[a-z0-9.-]+\.tgz$/u);const tar=join(feed,archive.path);assert.equal(sha256(await readFile(tar)),archive.sha256);
	run("npm",["install","--prefix",app,"--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(root,"cache"),tar],root);
	const pkg=join(app,"node_modules/lean-bridge");assert.equal(sha256(await readFile(join(pkg,file))),hash);
	for(const path of ["build/canonical-build","release/native-c-family","release/native-wasi","release/owned-c-package","release/owned-wasi","release/c-host-package","release/wit-sync-io-package","release/c-task-package"])
		await import(pathToFileURL(join(pkg,"src",path+".mjs")).href);
	assert.equal(run(join(app,"node_modules/.bin/lean-bridge"),["--version"],app).trim(),JSON.parse(await readFile(join(pkg,"package.json"))).version);
	console.log("Verified repaired offline author CLI "+archive.sha256+" from "+workshopPackageProduct);
}
finally
{await rm(root,{recursive: true});}
