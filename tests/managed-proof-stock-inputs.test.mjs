/** @file Check the inputs supplied to managed proof-erasure clients. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {sha256} from "../src/capsule/node.mjs";
import {managedProofCallers,managedProofNegatives,managedProofTest} from "../scripts/lib/managed-proof-acceptance.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {directProofErasureManagedDiagnosticPattern} from "../tests/helpers/direct-proof-erasure-managed-report.mjs";
test("both products contain the same three public proof callers and their original forbidden programs",()=>{
	const get=(rev,f)=>execFileSync("git",["show",rev+":"+f]);let original;
	for(const p of [successorNpmProduct,workshopPackageProduct])
{
		const src=get(p,"tests/direct-proof-erasure-managed-installed.test.mjs");assert.equal(sha256(src),managedProofTest);
		const negative=managedProofNegatives(src);if(original)assert.deepEqual(negative,original);original=negative;
		for(const [profile,[ext,digest]] of Object.entries(managedProofCallers))
{
			const publicCaller=get(p,"tests/fixtures/direct-proof-erasure-consumers/"+profile+"."+ext);assert.equal(sha256(publicCaller),digest);
			assert.match(publicCaller.toString(),/1005/u);assert.notEqual(sha256(negative[profile]),digest);
			assert.match(negative[profile].toString(),profile==="java"?/keep\(true, 0L, true\)/u:/_before/u);
			assert.doesNotMatch("no matching package found in offline feed",directProofErasureManagedDiagnosticPattern(profile));
}
		assert.throws(()=>managedProofNegatives(Buffer.from(src.toString().replace("_before: true","value: 0u"))));
}
});
