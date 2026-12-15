/** @file Capture only this fixture's actual calls, before the original test removes its independent project and output. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
import {observeCanonicalMavenBuild} from "./lib/repaired-jvm-recursive-builds.mjs";
import {nestedMavenControl} from "./lib/nested-maven-controls.mjs";
const route=process.env.LEAN_BRIDGE_NESTED_CHECKED_RECORD_JVM_ROUTES,mode=process.env.LEAN_BRIDGE_NESTED_CHECKED_RECORD_JVM_MODES,folder=process.env.LEAN_BRIDGE_NESTED_MAVEN_CAPTURES;
const ref=await nestedMavenControl(route,mode);assert.ok(folder);
let index=0;
observeOracleBuilds(process.cwd(),async(build,requested,actual)=>{
	const pass=["first","second"][index++];assert.ok(pass);const {projectRoot,outputRoot,cache,targets}=actual;
	assert.deepEqual([requested.cache,targets,cache],[undefined,["maven"],{policy: "off",directory: null}]);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(outputRoot,"package-set-receipt.json")});
	const bytes=await readFile(join(outputRoot,"native/component/model.json")),compiled=await readFile(join(outputRoot,"native/jvm/native-jvm.json"));
	const c=await observeCanonicalMavenBuild({
		pass
		, route
		, projectRoot
		, outputRoot
		, cache
		, build
		, config: {sourceSha256: ref.author.config,sha256: ref.author.config}
		, receipt
		, receiptSha256: result.receiptSha256
		, model: JSON.parse(bytes)},"nestedcheckedrecords","api.binding-ir.json");
	await writeFile(join(folder,pass+".json"),canonicalJson({...c,mode,model: sha256(bytes),compiled: sha256(compiled)}),{flag: "wx"});
},true,"nested-checked-record-jvm-installed-tests.mjs");
