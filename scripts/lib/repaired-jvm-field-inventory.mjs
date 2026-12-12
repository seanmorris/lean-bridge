/** @file Credit JVM fields only after two independent build observations and component-only offline restores. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {jvmFieldSuites} from "./candidate-jvm-corpus.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {jvmFieldsDigest,successorJvmFieldKeys} from "./successor-jvm-fields.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {jvmCollectionRejections} from "../../tests/helpers/jvm-collection-fixture.mjs";
import {jvmAliasRejections} from "../../tests/helpers/jvm-alias-fixture.mjs";
import {jvmVariantRejections} from "../../tests/helpers/jvm-variant-fixture.mjs";
export const repairedJvmFieldProducer="7db5aece00edf877135acb06e11078a14529723e";
const hash=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Check the named packages and actual caller results, and enumerate only their observed fields.
 *
 * @param raw - Exact earlier field receipt.
 * @param record - Original, reinstalled repaired artifact, independently verified by the archive visitor.
 */
export function repairedJvmFieldInventory(raw,record)
{
	assert.equal(sha256(raw),jvmFieldsDigest);const prior=JSON.parse(raw),expected=successorJvmFieldKeys(prior);
	assert.deepEqual([record.scope,record.product,record.verifier],["repaired-jvm-installed-field-corpus",workshopPackageProduct,repairedJvmFieldProducer]);
	const h=record.hosted;assert.equal(h.attempt,1);assert.ok([h.run,h.job,h.upload,h.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(h.bytes<=768*2**20);
	assert.notEqual(h.job,prior.hosted.job);assert.notEqual(h.run,prior.hosted.run);assert.ok(!Object.values(prior.hosted.uploads).some(v=>v.id===h.upload));assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	const suites=Object.keys(jvmFieldSuites).sort(),routes=["ordinary-source","reviewed-ir"],positions=[],deliveries=[];
	assert.deepEqual(Object.keys(record.suites).sort(),suites);assert.deepEqual(Object.keys(record.sharedArchives).sort(),suites);
	for(const key of [record.comparison,record.hosted.log,...Object.values(record.sharedArchives)])hash(key);
	for(const suite of suites)
	{
		const p=prior.suites[suite],s=record.suites[suite],collection=suite==="collections",test=collection?p.test:p.originals.first.test;
		assert.deepEqual(Object.keys(s.originals).sort(),["first","second"]);assert.deepEqual(Object.keys(s.routes).sort(),routes);assert.deepEqual(Object.keys(s.restores).sort(),routes);
		for(const o of Object.values(s.originals))
		{assert.equal(o.test,test);hash(o.report);hash(o.tap);}
		const observed=[];
		for(const route of routes)
		{
			const before=collection?p.routes.find(v=>v.path===route):p.routes[route],after=s.routes[route];
			for(const key of ["archive","pom","binding","source","model","runtime","manifest","receipt"])hash(after[key]);
			assert.equal(after.source,before.source);assert.equal(after.binding,before.binding);
			checkRepairedMavenResolution(suite,s.restores[route],after.archive,after.pom);
			assert.deepEqual(Object.keys(after.callers).sort(),["java","kotlin"]);
			for(const h of ["java","kotlin"])
			{
				const a=after.callers[h],b=before.callers[h];
				for(const k of ["source","signatures","checks","calls"])assert.deepEqual(a[k],b[k]);
				assert.deepEqual(a.fields,b.fields.map(f=>collection?f:f.shape));assert.deepEqual(Object.keys(a.classes).sort(),Object.keys(b.classes).sort());
				for(const v of Object.values(a.classes))hash(v);
				const reject=collection?jvmCollectionRejections:suite==="aliases"?jvmAliasRejections:jvmVariantRejections;
				assert.deepEqual(a.rejections,reject(h).map(x=>x.id));assert.equal(a.rejections.length,collection?b.compilerRejections:b.rejections);
				observed.push(...a.fields.map(f=>[h,f,route,"field"].join("/")));
			}
			deliveries.push({suite,route,earlier: before.archive,repaired: after.archive,changed: before.archive!==after.archive});
		}
		assert.notEqual(s.routes[routes[0]].receipt,s.routes[routes[1]].receipt);assert.deepEqual(s.positions,observed.sort());positions.push(...observed);
	}
	assert.deepEqual(positions.sort(),expected);assert.equal(new Set(positions).size,96);return {positions,deliveries};
}
