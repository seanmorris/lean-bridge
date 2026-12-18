/** @file Both public programs run at both strictnesses; neither a summary nor a single relocated witness suffices. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {sha256} from "../src/capsule/node.mjs";
import {phpDirectFinObserved,phpFinBoundary,phpFinOriginal,readPhpFinCaller,strictFinPhp} from "../scripts/lib/candidate-php-direct-fin.mjs";
import {portableFinOutput} from "../scripts/lib/candidate-direct-fin-portable.mjs";
import {directFinPhpApi} from "../scripts/lib/candidate-php-direct-fin-replay.mjs";
import {compileCopiedPhpModel} from "../src/backends/php/copied-model.mjs";
import {renderCopiedPhpPackage} from "../src/backends/php/copied-values.mjs";
import {reviewedScalarHostIr} from "./helpers/reviewed-scalar-host-fixture.mjs";

test("decode the original PHP program exactly, and change only its strict_types directive",()=>{
	const raw=readFileSync("tests/php-fin.test.mjs","utf8"),source=readPhpFinCaller(raw),boundary=readFileSync("tests/fixtures/candidate-direct-fin/bounds.php");
	assert.equal(sha256(source),phpFinOriginal);assert.equal(sha256(boundary),phpFinBoundary);
	for(const s of [source,boundary])assert.equal(strictFinPhp(s).toString().replace("strict_types=1","strict_types=0"),s.toString());
	assert.throws(()=>readPhpFinCaller(raw.replace("Fin 0 rejects zero","Fin 0 accepted zero")));
	assert.throws(()=>strictFinPhp("<?php echo 1;"));
});
test("require the original and supplementary results across all eight cold or relocated PHP executions",()=>{
	const observations=[["original",phpFinOriginal,"php-fin-ok:2028\n"],["boundary",phpFinBoundary,portableFinOutput]].map(([id,source,out])=>({id,source,cold: {weak: out,strict: out},relocated: {weak: out,strict: out}}));
	const client={checks: 2028,archive: "a".repeat(64),observations};assert.equal(phpDirectFinObserved("php-native",client).checks,2028);
	for(const i of [0,1])for(const mode of ["weak","strict"])for(const where of ["cold","relocated"])
	{const other=structuredClone(client);delete other.observations[i][where][mode];assert.throws(()=>phpDirectFinObserved("php-native",other));}
});
test("each Composer declaration must associate its exact Fin bound with the right argument or result",()=>{
	const api=renderCopiedPhpPackage(compileCopiedPhpModel(reviewedScalarHostIr()))["src/Api.php"];
	assert.equal(directFinPhpApi(api),"079a3a8ce6adcb3a5b4a9b4a06cfda8655985f736ff6dcdea504c4a6b0a2fba0");
	for(const [needle,replacement] of [["$arg1 < 4.","$arg0 < 4."],["result < 7.","result < 8."],["mixed $arg1, mixed $arg2","mixed $arg2, mixed $arg1"],["function succ_huge","function gone"],["namespace LeanNativeFin;","namespace Wrong;"]])
	{assert.ok(api.includes(needle));assert.throws(()=>directFinPhpApi(api.replace(needle,replacement)));}
});
