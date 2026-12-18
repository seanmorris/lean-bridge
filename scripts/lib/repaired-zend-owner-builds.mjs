/** @file Inspect the real standalone CLI responses, release inventories, and original PHP/Chromium callers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {isAbsolute} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const zendOwnerOrigin={
	candidate: "226b7fe8db2bfef130b0587bcfabd9b218e1f759"
	, run: 48194794341
	, job: 147931636462
	, attempt: 1
	, upload: 16235563113
	, bytes: 15857559
	, archive: "20c524faf73303bb24a4122adc3cbb65a2385e915c4ae64dbad74ba5a175a0f4"
	, receipt: "b4b76e0af734bca9e02b93858f6c1b9432291292fba5af08d80d4903c6759592"
	, shapes: "e0a2929c2c7a3f80419d3edb7cffd61703c2e918b03917f58d2c7af2d35502e8"
	, proof: "c910ec5ffb9448e746baa86c69d456c47014b1cb6eaa3f75ffe40dc5d56724b8"
	, report: "588a66dd1d4b7710f528a0723f54fac74b774f4197cfb36675869814d919a616"
	, tap: "724d353d23429e196651681fd8ddad8794c19cca9aa759b58996b7a289d7f278"};
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Read the PHP-Wasm ownership build control.
 */
export async function zendOwnerBuildControl()
{
	const b=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/zend-owner-build-control.json",import.meta.url));
	assert.equal(sha256(b),"a898cc9039e3d8fd1ec6699a06e643eee61f870fc013e0cb3e8eebcb1578f7ab");const c=JSON.parse(b);assert.deepEqual(c.origin,zendOwnerOrigin);return c;
}
/**
 * Extract ownership calls for the selected execution mode.
 *
 * @param o - Observation for the selected ownership case.
 * @param mode - Installation or execution mode under test.
 */
export function zendOwnerCalls(o,mode)
{
	const x=o.crossRuntime;
	const browser=(entries,n)=>{const app=[];
		for(const {executions,sourceSha256,executableSha256,version,...setup} of entries)
		{
			hex(sourceSha256);hex(executableSha256);assert.ok(version);
			for(const {requests,...actual} of executions)
			{
				assert.ok(requests.length>0);for(const f of requests)
				{hex(f.sha256);assert.ok(f.bytes>0&&f.path);}
				// The lock and exact delivered files are verified separately. Keep every public return, phase,
				// ownership rejection, cleanup and recovery; browser request hashes may change with packaging.
				app.push({setup,sourceSha256,actual});
			}
		}assert.equal(app.length,n);return app;};
	const primaryBrowser=browser(o.browser.observations,8),peerBrowser=browser(x.browser.observations,32);
	assert.deepEqual([o.executions.length,x.executions.length],[8,32]);
	const counts=mode==="full"?[246,194,45]:[4,31,12];
	for(const v of o.executions)
	{assert.deepEqual([v.observed.checks,v.observed.phpBits,v.requestRecovery],[counts[0],32,true]);}
	for(const v of x.executions)
	{assert.deepEqual([v.first.observed.checks,v.first.observed.rejections,v.refreshed.observed,v.requestRecovery],
		[counts[1],counts[2],v.first.observed,true]);}
	return {
		caller: o.consumerSha256
		, runner: o.runnerSha256
		, peerCaller: x.consumerSha256
		, peerProgram: x.programSha256
		, peerRunner: x.runnerSha256
		, primaryNode: hash(o.executions)
		, primaryBrowser: hash(primaryBrowser)
		, peerNode: hash(x.executions)
		, peerBrowser: hash(peerBrowser)};
}
/**
 * Verify both ownership builds and their isolated roots.
 *
 * @param v - Pair of producer trials to verify.
 * @param reviewed - Reviewed binding selection for the author project.
 * @param repair - Select the repaired product instead of the original control.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function zendOwnerBuildPair(v,reviewed,repair,roots)
{
	assert.deepEqual([v.sourceUnchanged,v.independentlyRebuiltExactly],[true,true]);const r=v.packageSetReceipt,result=v.verification.result,model=v.model;
	assert.deepEqual([v.verification.status,v.verification.command,result.verificationType,result.verified,result.receiptSha256],["ok","verify","local-package-set",true,hash(r)]);
	const review=model.sourceIdentity.reviewedBindingIr?.sourceSha256??null;if(reviewed)hex(review);else assert.equal(review,null);
	assert.deepEqual(r.packages.map(p=>p.role),["api","component","runtime"]);
	const captures=[];let first;
	for(const reply of [v.cliBuild,v.repeatedCliBuild])
	{
		const {result: b,cache,project}=reply;
		assert.deepEqual([reply.status,reply.command,reply.mode,reply.exitCode,reply.selection,b.targets,b.profile],["ok","build","execute",0,{allTargets: false,targets: ["php-wasm"]},["php-wasm"],"php-wasm-copied-v1"]);
		assert.deepEqual([cache,reply.configuration.sources.cachePolicy],[{policy: repair?"off":"use",directory: null},repair?"environment":"default"]);
		assert.ok(isAbsolute(project)&&isAbsolute(b.output));
		for(const p of [project,b.output])
		{const k=sha256(p);assert.ok(!roots.has(k),"reused PHP-Wasm author or release root");roots.add(k);}
		assert.deepEqual(r.profiles,[{id: b.profile,runtimeIdentity: b.runtimeIdentity,bindingIrSha256: b.bindingIrSha256}]);
		assert.deepEqual([b.source.treeSha256,b.configurationSha256,model.sourceIdentity.sourceTreeSha256],[r.source.treeSha256,model.sourceIdentity.exportConfigurationSha256,r.source.treeSha256]);
		assert.equal(b.packages.length,3);
		for(const p of r.packages)
		{const matches=b.packages.filter(a=>a.role===p.role);assert.equal(matches.length,1);
			const [a]=matches;assert.deepEqual([a.name,a.version,a.ecosystem,p.artifacts],[p.name,p.version,p.ecosystem,[{path: a.path,sha256: a.sha256,bytes: a.bytes}]]);
		}
		const {output,...compiler}=b;if(first)assert.deepEqual(compiler,first);else first=compiler;
		captures.push({author: sha256(project),output: sha256(output),cache,compiler: hash(compiler)});
	}
	return {receipt: r,config: first.configurationSha256,review,captures};
}
/**
 * Summarize ownership evidence for comparison across releases.
 *
 * @param doc - Retained ownership build report.
 * @param repair - Select the repaired product instead of the original control.
 */
export function summarizeZendOwners(doc,repair)
{
	const roots=new Set(),rows={};assert.deepEqual(doc.reports.map(q=>q.mode),["full","result-only"]);
	for(const {mode,observations} of doc.reports)
	{
		assert.deepEqual(observations.map(o=>o.reviewed),[false,true]);
		for(const o of observations)
		{const {reviewed}=o,route=(reviewed?"reviewed-":"ordinary-")+mode,x=o.crossRuntime;
			assert.deepEqual([o.authorRemoved,o.handoffRemoved,o.sourceFreeInstallation,o.receiptVerifiedWithoutProducer,x.authorRemoved,x.sourceFreeInstallation],Array(6).fill(true));
			rows[route]={primary: zendOwnerBuildPair(o,reviewed,repair,roots),peer: zendOwnerBuildPair(o.crossRuntime.peer,reviewed,repair,roots),calls: zendOwnerCalls(o,mode)};
		}
	}assert.equal(roots.size,32);return rows;
}
/**
 * Compare repaired ownership builds with the original control.
 *
 * @param old - Original package record for the same author routes.
 * @param rows - Recorded observations by author route.
 */
export function compareZendOwnerBuilds(old,rows)
{
	const roots=new Set(),historical=new Set(Object.values(old).flatMap(r=>[r.primary,r.peer].flatMap(v=>v.captures.flatMap(c=>[c.author,c.output]))));
	assert.deepEqual(Object.keys(rows).sort(),Object.keys(old).sort());for(const [route,r] of Object.entries(rows))
	{
		const prior=old[route];assert.deepEqual(r.calls,prior.calls,route+" installed ownership calls");
		for(const kind of ["primary","peer"])
		{const v=r[kind],p=prior[kind];
			assert.deepEqual([v.config,v.review,v.receipt.source,v.receipt.profiles[0].bindingIrSha256],[p.config,p.review,p.receipt.source,p.receipt.profiles[0].bindingIrSha256]);
			assert.deepEqual(v.receipt.packages.map(a=>[a.role,a.name,a.ecosystem]),p.receipt.packages.map(a=>[a.role,a.name,a.ecosystem]));
			assert.equal(v.captures.length,2);assert.equal(v.captures[0].compiler,v.captures[1].compiler);
			for(const c of v.captures)
			{hex(c.compiler);assert.deepEqual(c.cache,{policy: "off",directory: null});
				for(const k of [c.author,c.output])
				{hex(k);assert.ok(!historical.has(k)&&!roots.has(k),"source/build root reused across PHP-Wasm runs");roots.add(k);}
			}
		}
	}assert.equal(roots.size,32);
}
