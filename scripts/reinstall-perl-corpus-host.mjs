/** @file Execute one original consumer using only local release inputs and the selected Perl installation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {reinstallPerlCorpus} from "./lib/repaired-perl-corpus-installs.mjs";
const [cwd,root,suite,route,configuration,mode,bin,comparison,...extra]=process.argv.slice(2);assert.ok(comparison&&!extra.length);
const bytes=await readFile(join(root,"comparison.json"));assert.equal(sha256(bytes),comparison);const original=JSON.parse(bytes);
const report=await readFile(join(root,"first/report.json"));assert.equal(sha256(report),original.originals.first.report);
const row=original.rows.find(r=>r.path===route);assert.ok(row);
const result=await reinstallPerlCorpus({cwd,root,suite,row,report: JSON.parse(report),configuration,mode,bin});assert.equal(result.caller,original.caller);
console.log(JSON.stringify(result));
