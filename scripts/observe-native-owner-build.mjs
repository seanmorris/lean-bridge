/** @file Observe, without changing the options or return value, the four builds selected by the original native test. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
const destination=process.env.LEAN_BRIDGE_OWNER_OBSERVATIONS;assert.ok(destination);
observeOracleBuilds(process.cwd(),async(built,options)=>{
	const {projectRoot,outputRoot,cache,targets}=options;
	const m=JSON.parse(await readFile(join(outputRoot,"native/component/model.json"))),tree=m.sourceIdentity.sourceTreeSha256,binding=m.bindingIrSha256;
	assert.match(tree,/^[a-f0-9]{64}$/u);assert.equal(built.bindingIrSha256,binding);assert.deepEqual(cache,{policy: "off",directory: null});
	const row={tree,binding,cache,targets,author: sha256(await realpath(projectRoot)),output: sha256(await realpath(outputRoot))};
	await writeFile(join(destination,tree+".json"),canonicalJson(row),{flag: "wx"});
},false,"owned-checked-record-native-packaging.test.mjs");
