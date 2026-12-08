/** @file Gate direct proof rows on their exact packaged JVM, WIT and PHP signatures. */
import assert from "node:assert/strict";
import { directProofErasureManagedDiagnosticPattern } from "../../tests/helpers/direct-proof-erasure-managed-report.mjs";

const digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Check the original host-specific rejections, relocated executions and bindings
 * to the published archive, not just the matrix reconciliation's job counters.
 *
 * @param key - Original proof-erasure job key.
 * @param row - Replayed route evidence.
 * @param candidate - Pinned producer commit.
 */
export function checkProofArchiveCells(key,row,candidate)
{
	const {files,surfaces: s,observation: obs,receipt}=row.surface, build=row.build;
	assert.equal(receipt,row.receipt); assert.equal(receipt,build.packageSetReceiptSha256); assert.deepEqual(files,build.archives);
	digest(receipt); Object.values(files).forEach(digest);
	const expected=key==="managed-jvm" ? ["java","kotlin"] : key==="wit" ? ["wit-wasi"] : ["php-native","php-wasm"];
	assert.deepEqual(obs.map(o=>o.profile),expected);
	for(const o of obs)
	{
		assert.deepEqual([o.checks,o.proofSlots,o.runtimeParameters,o.compilerFreePath,o.offlineInstall],[1005,0,1,true,true]);
		assert.equal(o.negativeProofArgument.rejected,true); digest(o.consumerSha256);
	}
	const id={route: row.route,producerCommit: candidate}, runs=[false,true].map(relocated=>({checks: 1005,relocated}));
	if(key==="managed-jvm")
	{
		assert.deepEqual(row.verified,{...id,group: "jvm",profiles: expected,checks: 2010,executions: 4,rejectedProofArguments: 2});
		assert.equal(s.descriptor,"(J)J"); digest(s.api); digest(s.runtime); digest(s.inner); digest(s.packageFileSetSha256);
		assert.deepEqual(files,{"archives/directprooferasure-1.0.0.jar": s.jar,"archives/directprooferasure-1.0.0.pom": s.pom});
		for(const o of obs)
		{
			assert.deepEqual(o.executions,runs); assert.equal(o.receiptSha256,s.inner); assert.equal(o.packageFileSetSha256,s.packageFileSetSha256);
			digest(o.interpreterSha256); digest(o.classpathFilesSha256); assert.equal(o.negativeProofArgument.relocated,false);
			assert.match(o.negativeProofArgument.diagnostic,directProofErasureManagedDiagnosticPattern(o.profile));
		}
	}
	else if(key==="wit")
	{
		const [o]=obs; assert.deepEqual(row.verified,{...id,profile: "wit-wasi",checks: 1005,executions: 2,rejectedProofArguments: 1});
		assert.deepEqual(files,{"archives/directprooferasure-1.0.0-wit-wasi.tar.gz": s.archive});
		assert.equal(s.wit,o.witSha256); assert.equal(s.header,o.headerSha256); digest(s.component); digest(s.runtime);
		assert.deepEqual(o.closure,{receiptSha256: s.receiptSha256,packageFileSetSha256: s.packageFileSetSha256});
		assert.deepEqual(o.executions,runs); assert.deepEqual(o.negativeProofArgument,{rejected: true,relocated: true,suppliedArguments: 3,diagnostic: "Unknown export, invalid WIT input or 16 MiB conversion limit"});
	}
	else
	{
		assert.equal(key,"php"); assert.deepEqual(row.verified,{...id,profiles: expected,checks: 2010,executions: 16,rejectedProofArguments: 28});
		assert.deepEqual(Object.keys(s).sort(),expected); const [native,wasm]=obs;
		for(const o of obs)
		{
			const api=s[o.profile];
			const path=o===native ? "profiles/native/archives/example-directprooferasure-1.0.0-linux-x86_64.zip" : "profiles/php-wasm/packages/php-wasm/archives/example-directprooferasure-php-wasm-1.0.0-php-wasm.zip";
			assert.equal(api.archive,files[path]); assert.equal(api.api,o.apiSha256); digest(api.runtime);
			assert.equal(o.negativeProofArgument.namedArguments,"_before,"+(row.route==="ordinary" ? "arg0" : "value")+",_after");
			assert.equal(o.negativeProofArgument.attempts,o===native ? 4 : 24);
		}
		assert.notEqual(s["php-native"].archive,s["php-wasm"].archive);
		assert.deepEqual(native.executions,[["strict",false],["weak",false],["weak",true],["strict",true]].map(([mode,relocated])=>({checks: 1005,mode,relocated})));
		assert.equal(wasm.executions.length,12); assert.ok(wasm.executions.every(e=>e.checks===1005 && e.libraries===2));
		const modes=[["embedded","node"],["composer","node"],["bundled","chromium"]].flatMap(([a,r])=>
			["startup","lazy"].flatMap(l=>["weak","strict"].map(m=>[a,r,l,m].join("/"))));
		assert.deepEqual(wasm.executions.map(e=>[e.arrangement,e.realm,e.loading,e.mode].join("/")).sort(),modes.sort());
	}
}
