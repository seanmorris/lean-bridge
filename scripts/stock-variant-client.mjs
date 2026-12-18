/** @file Compile the original variant application using the two public SDK interfaces, then move its installation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";
const [kit,input,pin,archive,caller,...extra]=process.argv.slice(2);assert.ok(caller&&!extra.length);
const b=await readFile(input);assert.equal(sha256(b),pin);const {pkg,group,manifest: identity,source}=JSON.parse(b),profile=pkg.target;
assert.ok(["plain","gmp","cpp"].includes(group));assert.equal(profile,group==="cpp"?"cpp":"c");assert.deepEqual([pkg.name,pkg.version,pkg.artifacts.length],["variants","1.0.0",1]);
assert.equal(await deploymentFileHash(archive),pkg.artifacts[0].sha256);const code=await readFile(caller);assert.equal(sha256(code),source);
const {exerciseVariantSdk}=await import(pathToFileURL(join(kit,"tests/helpers/variant-sdk-relocation.mjs")));
const {verifyNativeFiles}=await import(pathToFileURL(join(kit,"src/build/native-artifacts.mjs")));
const root=await mkdtemp(join(tmpdir(),"variant-sdk-"));
try
{
	execFileSync("/usr/bin/tar",["--use-compress-program=/usr/bin/gzip","-xf",archive],{cwd: root});
	const installed=join(root,"variants-1.0.0-"+profile),bytes=await readFile(join(installed,"lean-bridge-package.json"));
	assert.equal(sha256(bytes),identity);const manifest=JSON.parse(bytes);await verifyNativeFiles(installed,manifest.files);
	const result=await exerciseVariantSdk({root,profile,pkg,source: code.toString("utf8"),installed,manifest,libraryCount: group==="gmp"?6:4});
	console.log(canonicalJson({pin,result}));
}finally
{await rm(root,{recursive: true});}
