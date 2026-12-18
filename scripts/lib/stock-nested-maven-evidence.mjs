/** @file Bind each relocated Java/Kotlin call to the exact JAR, POM, producer and author route. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {historicalNestedMaven,nestedMavenControl,nestedMavenRoutes,hash} from "./nested-maven-controls.mjs";
import {checkNestedMavenPair} from "./repaired-nested-maven-builds.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const repairVerifier="a1494b6fa536005f397466ef0665e14eb2a6930e";
export const nestedMavenStockControl="a346af852fe6e4fea5d6d7b998f0e81ff93304350e80fd1b88c4a94612af9cec";
export const nestedMavenStockInstalls="6dd74edbfc170525d411c9e588a05eb91455af1bf47841a145e67aab6ee4326a";
const repairedUploads={
	"ordinary-full": [16665369961,52408457,"4adf86ca6d8d830186f3d59cd39590d7478cfa25725dc3978b0a70aa9f96ca23"]
	, "ordinary-result-only": [16665849738,51726814,"001f25fd90a8e0b5d3f08b0b9869590a70c06da3c73a6de4a827d44f3d653ab2"]
	, "reviewed-full": [16666490560,52706195,"c544e0693278d14c35348c04b1ec0a7adbc6dc53754927fdbcc830cc272c5b69"]
	, "reviewed-result-only": [16666995266,51798564,"f5800d7d0f8261bc66497be1637016df69facb840f3307cf9422e42f8a4d402d"]
};
const hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Compare both stock Maven releases and collect nested record positions.
 *
 * @param control - Original installation evidence for comparison.
 * @param repaired - Repaired release and application evidence.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function qualifyStockNestedMaven(control,repaired,occupied)
{
	assert.deepEqual([hash(control),hash(repaired)],[nestedMavenStockControl,nestedMavenStockInstalls]);
	for(const [batch,product] of [[control,corpusCandidate],[repaired,workshopPackageProduct]])
	{
		assert.deepEqual([batch.scope,batch.product],["stock-installed-nested-maven-applications",product]);
		assert.ok(batch.routes.every(r=>r.product===product));
	}
	const all=await checkStockNestedMavenRoutes(repaired.routes,true,control.routes);
	assert.deepEqual(control.sites,all);assert.deepEqual(repaired.sites,all);
	const added=all.filter(k=>!k.includes("/fin/"));
	for(const k of all)assert.equal(occupied.has(k),!added.includes(k),k);
	assert.equal(added.length,16);return added;
}
/**
 * Validate the nested Maven author routes against the installed callers.
 *
 * @param records - Retained package and consumer records.
 * @param repair - Select the repaired release rather than the original control.
 * @param prior - Original route evidence for comparison.
 */
export async function checkStockNestedMavenRoutes(records,repair,prior=null)
{
	assert.deepEqual(records.map(r=>r.route+"-"+r.mode),nestedMavenRoutes);
	if(repair)await checkStockNestedMavenRoutes(prior,false);
	const roots=new Set(),uploads=new Set(),logs=new Set(),ids=new Set();
	for(const [i,r] of records.entries())
	{
		const {route,mode,checked,hosted,clients}=r,old=await historicalNestedMaven(route,mode),base=await nestedMavenControl(route,mode);
		assert.deepEqual([r.scope,r.product,r.verifier,r.baseline,checked.route,checked.mode],
			["stock-installed-nested-maven",repair?workshopPackageProduct:corpusCandidate,repair?repairVerifier:old.verifier,base.reference,route,mode]);
		const {hosted: origin,log}=old,historical=withoutEvidenceFields(old,"candidate","schemaVersion","scope","suite","verifier","hosted","log");
		if(!repair)
		{
			assert.deepEqual(checked,historical);const {conclusion,...pin}=origin;assert.equal(conclusion,"success");
			assert.deepEqual(hosted,{...pin,log});assert.deepEqual([r.captures,r.comparison],[[],null]);
		}else
		{
			const [upload,bytes,digest]=repairedUploads[nestedMavenRoutes[i]];
			assert.deepEqual(hosted,{
				run: 49090057693
				, job: 151004311467
				, attempt: 1
				, log: "97c901eef392bce38756041efd939ecb49b0e65c674cf7e350522b36e10ba2fa"
				, upload
				, bytes
				, digest: "sha256:"+digest});assert.notEqual(upload,origin.upload);
			for(const key of ["build","callers","counts","runtime","test"])assert.deepEqual(checked[key],historical[key],key);
			for(const key of ["report","verification","tap","tools"])hex(checked[key]);
			const comparison={
				scope: "repaired-nested-maven-build-and-callers"
				, product: r.product
				, verifier: r.verifier
				, route
				, mode
				, baseline: base.reference
				, author: base.author
				, build: checked.build
				, clients: base.clients
				, runtime: checked.runtime
				, captures: r.captures
				, report: checked.report
				, verification: checked.verification
				, tap: checked.tap};
			checkNestedMavenPair(r.captures,comparison,base,roots);assert.equal(hash(comparison),r.comparison);
			assert.deepEqual(clients,prior[i].clients);
		}
		uploads.add(hosted.upload);logs.add(hosted.log);
		assert.deepEqual(Object.keys(clients).sort(),["java","kotlin"]);const stem="archives/nestedcheckedrecords-1.0.0.";
		for(const host of ["java","kotlin"])
		{
			const c=clients[host],b=base.clients[host];assert.deepEqual([c.source,c.image,c.installed,c.relocated],[b.source,recursiveJvmRuntimeImage,b.stdout,b.stdout]);
			checkRepairedMavenResolution("nestedcheckedrecords",c.resolution,base.build.archives[stem+"jar"],base.build.archives[stem+"pom"]);
			assert.deepEqual(checked.callers[host].positions,b.positions);assert.deepEqual(JSON.parse(c.installed),checked.callers[host].counts);
			for(const p of b.positions)
			{const [shape,position]=p.split("/");ids.add([host,shape,route==="ordinary"?"ordinary-source":"reviewed-ir",position].join("/"));}
		}
	}
	assert.equal(uploads.size,4);assert.equal(logs.size,1);assert.equal(roots.size,repair?16:0);assert.equal(ids.size,20);
	return [...ids].sort();
}
