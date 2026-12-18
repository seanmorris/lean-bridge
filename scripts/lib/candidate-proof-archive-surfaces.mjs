/** @file Match original proof-erasure calls to the exact JVM, WIT and PHP package bytes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { inspectFinContainerEdgeJvmArchive } from "../../tests/helpers/fin-container-edge-jvm-closure.mjs";
import { readClosedPackageTarGz } from "../../tests/helpers/closed-package-tar.mjs";

/**
 * The original candidate checker validates source, builds, diagnostics and install
 * reports. Independently bind the public package, installed closure and signature.
 *
 * @param key - Exact original job lane.
 * @param report - Checked original route report.
 * @param records - Verified producer records.
 */
export async function proofArchiveSurface(key,report,records)
{
	const root=join(records,"handoff");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	assert.deepEqual(receipt,report.receipt); assert.equal(report.builds[0].packageSetReceiptSha256,result.receiptSha256);
	const files=Object.fromEntries(receipt.packages.flatMap(p=>p.artifacts.map(a=>[a.path,a.sha256])));
	assert.deepEqual(files,report.builds[0].archives); assert.equal(result.archives,Object.keys(files).length);
	const observation=report.observations??[report.observation];
	let surfaces={};
	if(key==="managed-jvm")
	{
		assert.equal(receipt.packages.length,1); const [pkg]=receipt.packages;
		assert.equal(pkg.target,"maven"); assert.equal(pkg.runtimeDelivery,"embedded");
		const jars=pkg.artifacts.filter(a=>a.path.endsWith(".jar")),poms=pkg.artifacts.filter(a=>a.path.endsWith(".pom"));
		assert.deepEqual([jars.length,poms.length,pkg.artifacts.length],[1,1,2]);
		const [jar]=jars, path=join(root,jar.path), bytes=await readFile(path);
		const {receiptBytes,packageFileSetSha256}=inspectFinContainerEdgeJvmArchive(bytes,jar.sha256);
		const inner=JSON.parse(receiptBytes);
		assert.equal(inner.bindingIrSha256,report.builds[0].bindingIrSha256); assert.equal(inner.runtimeIdentity,pkg.runtimeIdentity);
		const klass="org/leanbridge/directprooferasure/Api.class";
		assert.ok(inner.files[klass].bytes>0); const signature=execFileSync("javap",["-public","-s","-classpath",path,"org.leanbridge.directprooferasure.Api"],{encoding: "utf8",maxBuffer: 1<<20});
		assert.equal((signature.match(/\bkeep\(/gu)??[]).length,1); assert.match(signature,/public static long keep\(long\);\s+descriptor: \(J\)J/u);
		for(const o of observation)
		{ assert.equal(o.receiptSha256,sha256(receiptBytes)); assert.equal(o.packageFileSetSha256,packageFileSetSha256); }
		surfaces={jar: jar.sha256,pom: poms[0].sha256,inner: sha256(receiptBytes),packageFileSetSha256,api: inner.files[klass].sha256,descriptor: "(J)J",runtime: pkg.runtimeIdentity};
	}
	else if(key==="wit")
	{
		assert.equal(receipt.packages.length,1); const [pkg]=receipt.packages,[archive]=pkg.artifacts;
		assert.equal(pkg.artifacts.length,1); assert.equal(pkg.target,"wit-wasi");
		const members=readClosedPackageTarGz(await readFile(join(root,archive.path)),{root: pkg.name+"-"+pkg.version+"-wit-wasi"});
		const path="lean-bridge-package.json",raw=members.get(path),inner=JSON.parse(raw);
		const paths=[...members.keys()].sort(); assert.deepEqual(paths,[...Object.keys(inner.files),path].sort());
		for(const [p,info] of Object.entries(inner.files))
		{ const body=members.get(p); assert.deepEqual(info,{bytes: body.length,sha256: sha256(body)}); }
		const [o]=observation; const closure={receiptSha256: sha256(raw),packageFileSetSha256: sha256(canonicalJson(paths))};
		assert.deepEqual(closure,o.closure);
		const wit=members.get("wit/directprooferasure.wit"),header=members.get("include/directprooferasure_wasmtime.h"),component=members.get("component/"+pkg.name+".wasm");
		assert.equal(sha256(wit),o.witSha256); assert.equal(sha256(header),o.headerSha256);
		assert.deepEqual(component.subarray(0,8),Buffer.from([0,97,115,109,13,0,1,0]));
		surfaces={...closure,archive: archive.sha256,wit: o.witSha256,header: o.headerSha256,component: sha256(component),runtime: pkg.runtimeIdentity};
	}
	else
	{
		assert.equal(key,"php");
		for(const o of observation)
		{
			const choices=receipt.packages.filter(p=>p.target===o.profile && p.ecosystem==="composer");
			assert.equal(choices.length,1); const [pkg]=choices, [archive]=pkg.artifacts;
			const api=execFileSync("unzip",["-p",join(root,archive.path),"src/Api.php"],{maxBuffer: 2<<20});
			assert.equal(sha256(api),o.apiSha256); assert.equal(o.proofSlots,0); assert.equal(o.runtimeParameters,1);
			surfaces[o.profile]={archive: archive.sha256,api: o.apiSha256,runtime: pkg.runtimeIdentity};
		}
		assert.deepEqual(Object.keys(surfaces).sort(),["php-native","php-wasm"]);
	}
	return {files,receipt: result.receiptSha256,surfaces,observation};
}
