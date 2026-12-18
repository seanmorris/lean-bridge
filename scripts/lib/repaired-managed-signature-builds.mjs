/** @file Reconstruct the paired cold builds and the actual managed-language transcripts from retained handoffs. */
import assert from "node:assert/strict";
import {managedSignatureFacts} from "./relocated-build-facts.mjs";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {managedFinTrees,managedFinHosts,repairedManagedFinSources,checkManagedFinResults} from "./candidate-managed-direct-fin.mjs";
import {dependentManagedHosts,livePins,repairedManagedDependentSources,liveOutputs} from "./candidate-managed-dependent.mjs";
import {managedDefaultPins,checkManagedDefaultOutputs} from "./candidate-managed-defaults.mjs";
const hash=v=>sha256(canonicalJson(v));
const suites={
	"direct-fin": {pins: managedFinTrees,sources: repairedManagedFinSources,check: checkManagedFinResults}
	, dependent: {pins: livePins.trees,sources: repairedManagedDependentSources,check: liveOutputs}
	, defaults: {pins: managedDefaultPins.trees,sources: managedDefaultPins.sources,check: checkManagedDefaultOutputs}
};
/**
 * Reconstruct both compiler runs from their handoffs and match their application transcripts.
 *
 * @param suite - Selected application or signature suite.
 * @param folder - Working directory for the trial.
 * @param verifier - Revision of the independent verifier.
 */
export async function inspectManagedSignatureBuilds(suite,folder,verifier)
{
	assert.ok(Object.hasOwn(suites,suite));assert.match(verifier,/^[a-f0-9]{40}$/u);const spec=suites[suite],d=suite==="defaults";
	const product=workshopPackageProduct,rows=[],roots=new Set(),json=async p=>{const bytes=await readFile(p),v=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(v));return v;};
	const routes=Object.keys(spec.pins);assert.deepEqual((await readdir(folder)).filter(v=>v!=="comparison.json").sort(),routes);
	for(const route of routes)
	{
		const base=join(folder,route),g=await json(join(base,"group.json"));
		assert.deepEqual([g.candidate,g.verifier,g.route,hash(g.sources),g.trials.length],[product,verifier,route,spec.sources,2]);
		assert.deepEqual((await readdir(base)).sort(),["first","group.json","handoff","second"]);
		const handoff=join(base,"handoff/package-set-receipt.json"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: handoff});
		assert.equal(receipt.source.treeSha256,spec.pins[route]);assert.equal(receipt.packages.length,2);
		const archives=Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts])),builds=[],programs=[];
		for(const [index,pass] of ["first","second"].entries())
		{
			const dir=join(base,pass),trial=await json(join(dir,"trial.json")),{release,capture,clients}=trial;
			const m=await readFile(join(dir,"model.json")),model=JSON.parse(m),cfg=await readFile(join(dir,"lean-bridge.exports.json"));
			assert.deepEqual(await json(join(dir,"package-set-receipt.json")),receipt);assert.equal(sha256(m),capture.model);
			assert.deepEqual([trial.route,trial.pass,release.receipt,release.archives,release.model,release.binding,release.tree??release.sourceTree],
				[route,pass,result.receiptSha256,archives,capture.model,capture.binding,spec.pins[route]]);
			assert.deepEqual(capture,{
				product
				, route
				, pass
				, author: capture.author
				, output: capture.output
				, tree: spec.pins[route]
				, review: model.sourceIdentity.reviewedBindingIr?.sourceSha256??null
				, binding: model.bindingIrSha256
				, runtime: receipt.profiles[0].runtimeIdentity
				, config: sha256(cfg)
				, model: sha256(m)
				, receipt: result.receiptSha256
				, targets: ["maven","nuget"]
				, cache: {policy: "off",directory: null}
				, archives});
			for(const k of [capture.author,capture.output])
			{assert.match(k,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(k),"reused compiler directory");roots.add(k);}
			const observations={};assert.deepEqual(Object.keys(clients).sort(),["dotnet","java","kotlin"]);
			for(const [h,c] of Object.entries(clients))
			{
				const ext=managedFinHosts[h].ext,target=managedFinHosts[h].target,[a]=archives[target];
				const expected=suite==="direct-fin"?managedFinHosts[h].source:g.sources["tests/fixtures/"+(d?"optional-parameter":"dependent-fin")+"-consumers/"+h+"."+ext];
				const bound=d?g.sources["verifier:bounds."+ext]:g.bounds[h];
				assert.deepEqual(c.observations.map(o=>[o.id,o.source]),[["original",expected],["boundary",bound]]);
				const outputs=c.observations.map(o=>[o.original,o.relocated]);assert.equal(c.checks,spec.check(h,outputs));assert.equal(c.archive,a.sha256);
				if(suite==="dependent")assert.equal(c.checks,dependentManagedHosts[h].checks);
				if(d)
				{assert.equal(c.negative.source,g.sources["tests/fixtures/optional-parameter-consumers/"+h+"-invalid."+ext]);assert.ok(c.negative.count>=2);}
				observations[h]=d?{archive: c.archive,original: expected,boundary: bound,checks: c.checks,invalid: c.negative.source,outputs}:{archive: c.archive,checks: c.checks,outputs};
			}
			assert.deepEqual(g.trials[index],{original: hash(trial),semantic: hash(d?{release,witness: observations}:{release,observations})});
			builds.push(capture);programs.push(observations);
		}
		assert.deepEqual(managedSignatureFacts(builds[0]),managedSignatureFacts(builds[1]));assert.deepEqual(programs[0],programs[1]);assert.equal(g.trials[0].semantic,g.trials[1].semantic);
		rows.push({route,group: hash(g),tools: g.tools,tree: spec.pins[route],trials: g.trials,builds,programs: programs[0]});
	}
	assert.equal(roots.size,8);assert.notEqual(rows[0].builds[0].receipt,rows[1].builds[0].receipt);return {suite,product,verifier,rows};
}
/**
 * Compare the NuGet archive from each build with the original release for the same author.
 *
 * @param suite - Selected application or signature suite.
 * @param history - Original producer records before the repair.
 * @param record - Reconstructed build records for both author routes.
 */
export function compareManagedNugetBuilds(suite,history,record)
{
	assert.equal(record.suite,suite);assert.deepEqual(record.rows.map(r=>r.route),Object.keys(suite==="direct-fin"?history.routes:history.records));
	for(const {route,builds} of record.rows)
	{
		const old=suite==="direct-fin"?history.routes[route].originals[0]:history.records[route].first.trial;
		assert.deepEqual(builds.map(b=>b.pass),["first","second"]);
		for(const b of builds)assert.deepEqual(b.archives.nuget,old.release.archives.nuget,
			suite+" "+route+" "+b.pass+" NuGet differs from the original package; inspect the SDK pin, MSBuild environment and archive members");
	}
}
