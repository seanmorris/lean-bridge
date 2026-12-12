/** @file Assemble all six independently resolved historical package coordinates without claiming repaired coverage. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {jvmFieldSuites} from "./lib/candidate-jvm-corpus.mjs";
import {jvmFieldControlSet} from "./lib/repaired-jvm-field-controls.mjs";
const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length);
const parent=await readFile(new URL("../docs/evidence/successor-c601940/jvm-fields-hosted.json",import.meta.url)),suites={};
for(const suite of Object.keys(jvmFieldSuites))suites[suite]=JSON.parse(await readFile(join(dir,suite+".json")));
const bytes=canonicalJson(jvmFieldControlSet(parent,suites));await writeFile(out,bytes,{flag: "wx"});console.log(sha256(bytes));
