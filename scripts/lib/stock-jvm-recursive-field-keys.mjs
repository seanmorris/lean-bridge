/** @file Require both repaired compiler passes, both stock JVM applications and the independent second move. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {recursiveReviewedIr} from "../../tests/helpers/recursive-fixture.mjs";
import {jvmRecursiveFieldKeys} from "./candidate-jvm-recursive-field-cells.mjs";
import {checkFieldCompiler,fieldInputs,fieldProfiles,fieldRoutes} from "./candidate-jvm-recursive-field.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Check the recursive JVM field replay and return distinct positions.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param options - Repaired JVM application results and independent replay.
 * @param options.result - Observed result of the operation.
 * @param options.replay - Independent installation observations.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function stockJvmRecursiveFieldKeys(control,{result: r,replay},occupied)
{
	const ids=jvmRecursiveFieldKeys(control);
	assert.deepEqual([replay.run,replay.job,replay.attempt,replay.verifier,replay.upload.id,replay.receipt],[
		49198158121
		, 151349054649
		, 1
		, "831e043d38ca633805d62d35b110188ba3fc989e"
		, 16711651074
		, hash(r)]);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt,r.inputs],[
		1
		, control.scope
		, workshopPackageProduct
		, "f2f6a69c109d4bfc821310b274df8ea504b9b942"
		, 49197146192
		, 151345732370
		, 1
		, fieldInputs]);
	const roots=new Set(),groups={},review=recursiveReviewedIr();assert.equal(hash(review),fieldInputs.review);
	for(const v of [r.stock,r.captures,r.routes,r.hosted.uploads])assert.deepEqual(Object.keys(v).sort(),fieldRoutes);
	for(const [i,route] of fieldRoutes.entries())
	{
		const row=r.routes[route],s=row.semantic,prior=control.routes[route],pkg=s.package;
		assert.deepEqual([s,row.facades],[prior.semantic,prior.facades]);
		assert.equal(r.hosted.uploads[route].id,[16710889425,16711665869][i]);
		assert.deepEqual(row.trials.map(t=>t.semantic),[hash(s),hash(s)]);assert.notEqual(row.trials[0].original,row.trials[1].original);
		assert.deepEqual(Object.keys(r.captures[route]).sort(),["first","second"]);
		assert.deepEqual(Object.keys(r.stock[route]).sort(),fieldProfiles);
		const config={
			schemaVersion: 1
			, modules: ["Recursive"]
			, targets: {maven: {name: "org.leanbridge:recursive",version: "1.0.0"}}
			,
			...i?{}:{exports: review.declarations.map(d=>d.source.declaration)}};
		for(const pass of ["first","second"])checkFieldCompiler(r.captures[route][pass],{route,pass,tree: s.tree,model: s.model,binding: s.binding,pkg,receipt: s.receipt,config,roots});
		for(const h of fieldProfiles)
		{
			const o=s.observations[h],m=r.stock[route][h];
			assert.deepEqual(m,{
				modules: ["java.base@22.0.2"]
				, archive: pkg.artifacts.find(a=>a.path.endsWith(".jar")).sha256
				, pom: pkg.artifacts.find(a=>a.path.endsWith(".pom")).sha256
				, source: o.source
				, location: "application/package.jar"
				, results: o.results.filter(v=>v.status!=="rejected-at-compile-time")
				, libraries: o.libraries});
		}
		groups[route]=row.group;
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),r.comparison);
	for(const id of ids)assert.ok(!occupied.has(id),"already counted: "+id);return ids;
}
/**
 * Read the stock JVM field receipt and reject duplicate positions.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedStockJvmRecursiveFields(control,raw,occupied)
{
	assert.equal(sha256(control),"5d2f000ea4b2b35e7064172d9b5d8b832dc970c63abaa8d1c4e1da8257d117b6");
	assert.equal(sha256(raw),"724867586b71e545d7fcad23be41a7b2345ec62bbe2060a1c87a9c11b91c125e");
	return stockJvmRecursiveFieldKeys(JSON.parse(control),JSON.parse(raw),occupied);
}
