/** @file Reconstruct the field-level change inventory from both pristine Actions uploads. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendOwnerOrigin} from "./lib/repaired-zend-owner-builds.mjs";
import {auditZendOwnerContexts} from "./lib/zend-owner-context-audit.mjs";
const [old,fresh,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected ORIGINAL_ZIP REPAIRED_ZIP NEW_REPORT");
const input=async (path,pin)=>{
	assert.equal(sha256(await readFile(path)),pin);
	const bytes=execFileSync("unzip",["-p",path,"owned-checked-record-php-wasm/packages.json"],{maxBuffer: 32<<20}),doc=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(doc));return doc;
};
const report=auditZendOwnerContexts(await input(old,zendOwnerOrigin.archive),await input(fresh,"d799f81861ce4cc8871f304ad35ed49c223102d1ecf9e12ca8680afd7198a359"));
const raw=canonicalJson(report);await writeFile(out,raw,{flag: "wx"});console.log("Audited",Object.keys(report.rows).length,"ownership routes:",sha256(raw));
