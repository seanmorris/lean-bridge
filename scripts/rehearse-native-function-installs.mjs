/** @file Rehearse independent C/C++/Wasmtime Ticket consumers against approved original releases. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {nativeFunctionsLane,verifiedNativeFunctionPositions} from "./lib/successor-native-functions-upload.mjs";
import {reinstallNativeFunctionClients} from "./lib/repaired-native-function-installs.mjs";
const args=process.argv.slice(2),fixed=args[0]==="--private-client-path";if(fixed)args.shift();
const [out,...rest]=args;assert.ok(out&&!rest.length);
const raw=await readFile(new URL("../docs/evidence/successor-c601940/native-functions-hosted.json",import.meta.url));
assert.equal(sha256(raw),"425ec319e1d3f59300a900e24a43df6c85f011deb2f6072bb6d8b12170372924");
const old=JSON.parse(raw);verifiedNativeFunctionPositions(old);
const {a,log}=singleSuccessorUpload(nativeFunctionsLane),p=old.hosted;
assert.deepEqual([a.id,a.size_in_bytes,a.digest,sha256(log)],[p.upload,p.bytes,p.digest,p.log]);
const read=path=>execFileSync("git",["show",old.product+":"+path],{cwd: new URL("../",import.meta.url)});
const rows=await withBoundedCandidateArchive(a,null,nativeFunctionsLane.maxMiB,root=>reinstallNativeFunctionClients(old,root,read,fixed));
const result=canonicalJson({scope: "historical-stock-native-function-installs",product: old.product,parent: sha256(raw),rows});await writeFile(out,result,{flag: "wx"});console.log("Historical controls "+sha256(result));
