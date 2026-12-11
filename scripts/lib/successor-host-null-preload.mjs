/** @file Force fresh canonical builds in the original HostNull test and record the handoffs before the producer removes them. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {observeOracleBuilds} from "./candidate-oracle-handoff.mjs";

const dir=await realpath(process.env.LEAN_BRIDGE_NULLABLE_OBSERVER),cwd=await realpath(process.cwd());
observeOracleBuilds(cwd,async (built,options)=>{
	const model=JSON.parse(await readFile(join(built.output,"native/component/model.json"))),route=model.sourceIdentity.reviewedBindingIr?"reviewed":"ordinary";
	assert.deepEqual(options.targets.toSorted(),["c","cargo","cpp","wit-wasi"]);
	const receipt=await readFile(join(built.output,"package-set-receipt.json"));
	const record={
		project: await realpath(options.projectRoot)
		, build: await realpath(built.output)
		, binding: built.bindingIrSha256,receipt: sha256(receipt)
		, source: model.sourceIdentity.sourceTreeSha256
	};
	await writeFile(join(dir,route+".json"),canonicalJson(record),{flag: "wx"});
},true,"host-null-systems-installed.mjs");
