/** @file Keep four mathematical scalar-Fin sites distinct from repeated Perl ABI and XS installation modes. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {portableFinReview} from "./candidate-direct-fin-portable.mjs";
import {perlFinSettings,perlFinTrees,repairedPerlFinSources} from "./candidate-perl-direct-fin.mjs";
import {perlDirectVerifier,perlDirectFinTrial} from "./candidate-perl-direct-fin-replay.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),parent="d5525ae10f401e3c0736909ebb6aff83643984d519d3e357aaa8109c5428fedb";
const routes=Object.keys(perlFinTrees),roles=["component","runtime"],scope="independent-cpan-direct-fin-installations",verifier="2ed3d7461367d9a498684ac74d9abe1d595368b6";
const uploads={
	"ordinary-source": {id: 16714709700,bytes: 51826591,zip: "sha256:016401dfc3ee1e54c88ad9c08f2aa4c230de2aba6a98c0c90f51f631a815a148"}
	, "reviewed-ir": {id: 16715460524,bytes: 51876880,zip: "sha256:6314bb6f4ebd7c189d4a449d715303d1f5ea4d90cf73a3045596042b04ec6be7"}
};
/**
 * Check the independent stock Perl Fin installation.
 *
 * @param v - Perl Fin evidence for the selected route.
 */
function checkStock(v)
{
	const {stock: s,release,packages: p,group}=v;assert.equal(s.image,perlOwnerAppImage);
	assert.deepEqual(Object.keys(s.interpreters).sort(),perlProofConfigs);Object.values(s.interpreters).forEach(hex);assert.equal(new Set(Object.values(s.interpreters)).size,4);
	assert.deepEqual(s.entries.map(p=>p.role).sort(),roles);
	for(const pkg of s.entries)
	{const role=pkg.role;assert.deepEqual(pkg,{
		target: "cpan"
		, ecosystem: "cpan"
		, profile: "native-library-v1"
		, role
		, name: p[role].name
		, version: p[role].version
		, runtimeIdentity: p[role].runtime
		, runtimeDelivery: role==="component"?"dependency":"provided"
		, requires: p[role].requires
		, artifacts: [release.archives[role]]});}
	assert.deepEqual(s.executions.map(x=>x.abi),perlProofConfigs);const rows=[];
	for(const part of s.executions)
	{
		assert.deepEqual([part.suite,part.expected,part.tools],["direct-fin",release.receipt,cpanResolverToolPins]);
		assert.deepEqual([part.client.component,part.client.runtime,part.client.installs.map(r=>r.mode),part.resolutions.length],[p.component.archive,p.runtime.archive,perlProofModes,2]);
		for(const [i,r] of part.client.installs.entries())
		{
			assert.deepEqual([r.configuration,r.resolution],[part.abi,hash(part.resolutions[i])]);checkCpanResolution(part.resolutions[i],s.entries,perlFinSettings.cpan.module,part.tools);rows.push(r);
		}
	}
	assert.deepEqual(s.client,{component: p.component.archive,runtime: p.runtime.archive,installs: rows});
	const proof=perlDirectFinTrial({route: group.route,pass: "stock",release,clients: {perl: s.client}},group.route,"stock",release,{...p,interpreters: s.interpreters});
	assert.deepEqual(s.proof,proof);assert.equal(proof.semantic,group.trials[0].semantic);
}
/**
 * Verify the original Perl Fin control and route records.
 *
 * @param history - Original producer records for the release.
 * @param raw - Raw bytes of the installed release receipt.
 */
export function readStockPerlFinControl(history,raw)
{
	assert.equal(hash(history),parent);const r=JSON.parse(raw);
	assert.deepEqual([r.product,r.verifier,r.scope,r.parent,r.hosted,r.uploads,r.comparison,r.log],[corpusCandidate,perlDirectVerifier,scope,parent,{run: history.hosted.run,job: history.hosted.job,attempt: history.hosted.attempt},history.hosted.uploads,history.comparison,history.log]);
	assert.deepEqual(Object.keys(r.records).sort(),routes);
	for(const [route,v] of Object.entries(r.records))
	{assert.deepEqual(withoutEvidenceFields(v,"stock"),history.routes[route]);checkStock(v);}
	assert.equal(raw.toString(),canonicalJson(r));return r;
}
/**
 * Collect distinct Fin positions for both Perl author routes.
 *
 * @param history - Original producer records for the release.
 * @param r - Recorded evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function stockPerlFinKeys(history,r,occupied)
{
	assert.equal(hash(history),parent);assert.deepEqual([r.product,r.verifier,r.scope,r.parent,r.hosted],[product,verifier,scope,parent,{run: 49205956774,job: 151374252947,attempt: 1}]);hex(r.log);
	assert.deepEqual(r.uploads,uploads);assert.deepEqual(Object.keys(r.records).sort(),routes);
	const roots=new Set(),groups={},ids=[],components=new Set();
	for(const route of routes)
	{
		const v=r.records[route],{group: g,release: rel,packages: p,originals}=v,old=history.routes[route];
		assert.deepEqual([g.candidate,g.verifier,g.route,hash(g.sources),g.bounds,g.tools.executables],[product,verifier,route,repairedPerlFinSources,old.group.bounds,p.interpreters]);
		assert.deepEqual(rel,old.release);assert.equal(rel.sourceTree,perlFinTrees[route]);
		for(const role of roles)
		{const {bindingRuntime,...base}=p[role];hex(bindingRuntime);assert.deepEqual(base,old.packages[role]);}
		assert.equal(p.component.bindingRuntime,p.runtime.bindingRuntime);components.add(p.component.archive);assert.equal(originals.length,2);
		const trials=originals.map((t,i)=>{
			const pass=["first","second"][i],c=t.capture;
			assert.deepEqual(c,{
				product
				, pass
				, route
				, targets: ["cpan"]
				, cache: {policy: "off",directory: null}
				, author: c.author
				, output: c.output
				, tree: rel.sourceTree
				, model: rel.model
				, binding: rel.binding
				, config: hash({schemaVersion: 1,modules: ["NativeFin"],targets: perlFinSettings})
				, review: route==="reviewed-ir"?portableFinReview:null
				, nativeRuntime: p.runtime.runtime
				, perlRuntime: p.runtime.bindingRuntime
				, receipt: rel.receipt
				, archives: rel.archives});
			for(const h of [c.author,c.output])
{hex(h);assert.ok(!roots.has(h));roots.add(h);}
			return perlDirectFinTrial(t,route,pass,rel,p);
		});
		assert.deepEqual(g.trials,trials);assert.equal(trials[0].semantic,old.group.trials[0].semantic);assert.equal(trials[0].semantic,trials[1].semantic);assert.notEqual(trials[0].original,trials[1].original);groups[route]=hash(g);
		checkStock(v);for(const site of ["parameter","result"])
		{const id=["perl","fin",route,site].join("/");assert.ok(!occupied.has(id));ids.push(id);}
	}
	assert.deepEqual([roots.size,components.size,hash(groups)],[8,2,r.comparison]);return ids;
}
/**
 * Authenticate the installed Perl Fin receipt and collect its positions.
 *
 * @param history - Original producer records for the release.
 * @param raw - Raw bytes of the installed release receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedStockPerlDirectFin(history,raw,occupied)
{
	assert.equal(sha256(raw),"66691e5ebcfd224e9be7b500f7d3fa8dc3719a2d37b9054ea62aa9abe98eaef3");
	return stockPerlFinKeys(JSON.parse(history),JSON.parse(raw),occupied);
}
