/** @file Preserve the local outputs alongside only the scenario labels and caller hashes from the original ZIP. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {gzipSync,gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendOwnerBuildControl,zendOwnerOrigin} from "./lib/repaired-zend-owner-builds.mjs";
import {checkHistoricalZendOwnerApp,zendOwnerCallerInputs} from "./lib/stock-zend-owner-evidence.mjs";
const [zip,file,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected original ZIP, one stock route JSON, and a new gzip output path");
const path=await realpath(zip),raw=await readFile(path),o=zendOwnerOrigin;assert.deepEqual([raw.length,sha256(raw)],[o.bytes,o.archive]);
const bytes=execFileSync("unzip",["-p",path,"owned-checked-record-php-wasm/packages.json"],{maxBuffer: 16<<20});assert.equal(sha256(bytes),o.report);
const old=await zendOwnerBuildControl(),b=await readFile(file),record=JSON.parse(b);assert.equal(b.toString(),canonicalJson(record));
const {route}=record.app;assert.ok(Object.hasOwn(old.rows,route));const [author,...suffix]=route.split("-");
const group=JSON.parse(bytes).reports.find(x=>x.mode===suffix.join("-")),hosted=group.observations.find(x=>x.reviewed===(author==="reviewed"));
const result={route,record,callers: zendOwnerCallerInputs(hosted)};checkHistoricalZendOwnerApp(result,old);
const plain=canonicalJson(result),compressed=gzipSync(plain,{level: 9});assert.equal(gunzipSync(compressed,{maxOutputLength: 8<<20}).toString(),plain);
await writeFile(out,compressed,{flag: "wx"});console.log(route,compressed.length,sha256(compressed));
