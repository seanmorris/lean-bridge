/** @file Require cache-off on the original managed ownership test and observe its successful real build. */
import assert from "node:assert/strict";
import {realpath,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
const dest=process.env.LEAN_BRIDGE_MANAGED_OWNER_BUILDS;assert.ok(dest);
observeOracleBuilds(process.cwd(),async(built,original,actual)=>{
	const {cache,projectRoot,outputRoot,targets}=actual;assert.deepEqual(actual,{...original,cache: {policy: "off",directory: null}});
	const model=JSON.parse(await readFile(join(outputRoot,"native/component/model.json"))),raw=await readFile(join(outputRoot,"package-set-receipt.json")),receipt=JSON.parse(raw);
	const tree=model.sourceIdentity.sourceTreeSha256,binding=model.bindingIrSha256;
	assert.deepEqual([built.bindingIrSha256,receipt.source.treeSha256,receipt.profiles[0].bindingIrSha256],[binding,tree,binding]);
	const b={tree,binding,receipt: sha256(raw),targets,cache,author: sha256(await realpath(projectRoot)),output: sha256(await realpath(outputRoot))};
	await writeFile(join(dest,tree+".json"),canonicalJson(b),{flag: "wx"});
},true,"owned-checked-record-managed-packaging.test.mjs");
