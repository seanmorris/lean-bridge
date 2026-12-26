/** @file Qualify the direct parameter only: an erased result, nested field or callback does not exercise this site. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {beforeInstalledReleaseSource} from "../../tests/helpers/installed-release-source-history.mjs";
import {structuralSubtypeConfiguration,structuralSubtypeReview} from "../../tests/helpers/structural-subtype-installed-fixture.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,checkSubtypePair,directSite,subtypePins} from "./candidate-direct-subtype.mjs";
import {scalarHosts,scalarSettings,scalarSourceHash,scalarTrees} from "./jvm-direct-subtype.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const verifier="1bd6b0dca107e05ac53c1b7ef3576118ab33d3cd",uploads=[16711642635,16711753035];
const fixture=p=>readFileSync(new URL("../../tests/fixtures/"+p,import.meta.url));
/**
 * Identify distinct direct Subtype positions from the stock JVM clients.
 *
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function stockJvmDirectSubtypeKeys(r,occupied)
{
	assert.deepEqual([r.product,r.verifier,r.scope,r.hosted],[product,verifier,"installed-jvm-direct-subtype-parameters",{run: 49198402044,job: 151349836768,attempt: 1}]);digest(r.log);
	const review=structuralSubtypeReview();assert.equal(hash(review),subtypePins.review);checkSubtypeDeclaration(review);
	const routes=Object.keys(scalarTrees),hosts=Object.keys(scalarHosts),groups={},roots=new Set(),jars=new Set(),receipts=new Set(),ids=[];
	assert.deepEqual(Object.keys(r.records).sort(),routes);
	for(const [i,route] of routes.entries())
	{
		const {group: g,upload,passes,stock}=r.records[route],reviewed=i===1,tree=scalarTrees[route];
		assert.deepEqual([g.candidate,g.verifier,g.route,hash(g.sources),g.tools],[product,verifier,route,scalarSourceHash(product),{javac: "javac 22.0.2"}]);
		groups[route]=hash(g);assert.equal(upload.id,uploads[i]);assert.ok(upload.bytes>0&&upload.bytes<=192*2**20);assert.match(upload.digest,/^sha256:[a-f0-9]{64}$/u);
		const cfg={...structuralSubtypeConfiguration(reviewed?"reviewed":"ordinary",["c"]),targets: scalarSettings};
		assert.deepEqual(passes.map(v=>v.capture.pass),["first","second"]);assert.equal(g.trials.length,2);assert.notEqual(g.trials[0].original,g.trials[1].original);
		const {release,observations,inner}=passes[0],{archives}=release;digest(inner);digest(release.binding);digest(release.model);digest(release.receipt);
		assert.deepEqual([release.sourceTree,release.contract,Object.keys(archives)],[tree,directSite,["maven"]]);
		const [jar,pom]=archives.maven;assert.deepEqual(archives.maven.map(f=>f.path),["archives/structuralsubtypes-1.0.0.jar","archives/structuralsubtypes-1.0.0.pom"]);
		for(const a of [jar,pom])
		{digest(a.sha256);assert.ok(a.bytes>0);}
		jars.add(jar.sha256);receipts.add(release.receipt);
		for(const [j,v] of passes.entries())
		{
			const c=v.capture;assert.deepEqual([v.release,v.observations,v.inner],[release,observations,inner]);
			assert.deepEqual(c,{product,route,pass: ["first","second"][j],author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["maven"],tree,receipt: release.receipt,binding: release.binding,runtime: c.runtime,archives,model: release.model,config: hash(cfg),review: reviewed?subtypePins.review:null});
			digest(c.runtime);assert.equal(c.runtime,passes[0].capture.runtime);
			for(const id of [c.author,c.output])
			{digest(id);assert.ok(!roots.has(id));roots.add(id);}
			digest(g.trials[j].original);assert.equal(g.trials[j].semantic,hash({release,observations}));
		}
		for(const o of [g.bounds,observations,stock])assert.deepEqual(Object.keys(o).sort(),hosts);
		for(const h of hosts)
		{
			// The archived Java and Kotlin callers predate ValidationException.
			// The group's authenticated source map pins the exact caller to replay.
			const {caller,boundary}=scalarHosts[h],o=observations[h];
			const name="structural-subtype-consumers/"+caller,path="tests/fixtures/"+name;
			const raw=[beforeInstalledReleaseSource(path,fixture(name),g.sources[path]),fixture("candidate-direct-subtype/"+boundary)];
			assert.deepEqual(raw.map(b=>sha256(b)),[g.sources[path],g.sources["verifier:"+boundary]]);
			assert.equal(g.bounds[h],sha256(raw[1]));assert.deepEqual(o.callers,raw.map(b=>sha256(adaptSubtypeCaller(b,route))));
			assert.equal(o.checks,checkSubtypePair(o.outputs));assert.equal(o.archive,jar.sha256);
			assert.equal(stock[h].length,2);
			for(const [k,app] of stock[h].entries())
			{
				checkRepairedMavenResolution("structuralsubtypes",app.resolution,jar.sha256,pom.sha256);
				assert.deepEqual(o.resolution,{pom: pom.sha256,resolved: app.resolution.closure});
				assert.deepEqual([app.source,app.image,app.installed,app.relocated],[o.callers[k],recursiveJvmRuntimeImage,...o.outputs[k]]);
			}
			const key=[h,"subtype",route,"parameter"].join("/");assert.ok(!occupied.has(key));ids.push(key);
		}
	}
	assert.deepEqual([roots.size,jars.size,receipts.size,hash(groups)],[8,2,2,r.comparison]);return ids;
}
/**
 * Authenticate the stock JVM Subtype receipt and return installed positions.
 *
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedStockJvmDirectSubtype(raw,occupied)
{
	assert.equal(sha256(raw),"5443590e08e7ef95e97956f16577dab9737082a2400a4f4d9466b8316041e85c");
	return stockJvmDirectSubtypeKeys(JSON.parse(raw),occupied);
}
