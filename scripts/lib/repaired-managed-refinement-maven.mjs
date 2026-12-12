/** @file Tie the original Java and Kotlin callback clients and their resolved Maven components to the same build. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedRefinements} from "./candidate-managed-callback-fin.mjs";
import {runNamedNullMaven} from "./successor-managed-null-maven.mjs";

/**
 * Compare the installed graph, compiled classes and results at both locations with the original handoff.
 *
 * @param options - Authenticated original checkout, route, caller digests and extracted package set.
 */
export async function reinstallManagedRefinementMaven(options)
{
	const {cwd,root,kind,record,callers}=options;assert.ok(Object.hasOwn(managedRefinements,kind));const spec=managedRefinements[kind],sources={};
	for(const [p,ext] of [["java","java"],["kotlin","kt"]])
	{sources[p]=await readFile(join(cwd,"tests/fixtures/callback-"+kind+"-consumers/"+p+"."+ext));assert.equal(sha256(sources[p]),callers[p]);}
	const {readVerifiedPackageSetReceipt}=await import(pathToFileURL(join(cwd,"src/release/package-set-receipt.mjs")));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});assert.equal(result.receiptSha256,record.receipt);
	const pkg=receipt.packages.find(p=>p.target==="maven");assert.deepEqual([pkg.name,pkg.runtimeIdentity,pkg.artifacts],["org.leanbridge:"+spec.artifact,record.runtime,record.packs.maven.artifacts]);
	const trace=await runNamedNullMaven({handoff: root,pkg,source: p=>sources[p]},kind);
	for(const [p,v] of Object.entries(trace.profiles))
	{
		assert.deepEqual([v.caller,v.first,v.relocated],[callers[p],{stdout: "callback-"+kind+"-remaining-ok:"+spec.checks+"\n"},v.first]);
		assert.ok(Object.keys(v.classes).includes(p==="java"?"Consumer.class":"ConsumerKt.class"));
		assert.equal(v.deployed,sha256(canonicalJson({...v.resolved.closure,...Object.fromEntries(Object.entries(v.classes).map(([n,h])=>["classes/"+n,h]))})));
	}
	return trace;
}
