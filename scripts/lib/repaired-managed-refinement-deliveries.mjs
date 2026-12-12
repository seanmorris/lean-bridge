/** @file Count four-host checked callback positions from named installs of both actual authoring routes. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {finHosts,finRoutes,managedRefinements} from "./candidate-managed-callback-fin.mjs";
import {checkManagedCallbackBuilds,managedCheckedKeys} from "./candidate-managed-checked-cells.mjs";
import {checkNullMavenResolution} from "./successor-managed-null-maven.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedManagedRefinementInputs} from "./repaired-managed-refinement-inputs.mjs";
export const managedCallbackRepairJobs={
	subtype: [48980126726,150650770423,"0e2ba2b32d3c6aa45be0cef9d0121c54044f2423"]
	, fin: [48981304640,150654582845,"0e2ba2b32d3c6aa45be0cef9d0121c54044f2423"]
};
export const managedCallbackParents={subtype: "c8a8903f11e344c02e30bdc005a57fb7ab6d2092827af2ae716e058d9e873e7f",fin: "a041100461605dec0194a4b02bd1487a12cf7cc206bbdec1a15d9ba526c817e8"};
const receipts={subtype: {
	sha: "d6cebd94ace180720d9f50bc4b05047054b1b3f242ea8c96857f535cfb80f3e6"
	, log: "f2031ccce04cf4871bd433f6d71f5b275c332618823a03f2b9453c20cfc6e320"
	, uploads: {control: 16618919258,"first-ordinary": 16618689470,"first-reviewed": 16619895133,"second-ordinary": 16618854161,"second-reviewed": 16618484844}
}
, fin: {
	sha: "ee72f3f632b306309c4b36ccfac7a1ff889679d3f5ed4a010d3c087f53741aec"
	, log: "c69810ad0ed53a49c7f30be7c3b63937d9453ce94858af0a81ca3b25238c3975"
	, uploads: {control: 16620645511,"first-ordinary": 16619816899,"first-reviewed": 16620675445,"second-ordinary": 16620525762,"second-reviewed": 16619429288}
}};
const hash=o=>sha256(canonicalJson(o)),hex=s=>assert.match(s,/^[a-f0-9]{64}$/u);
/**
 * Validate the stock resolvers and both deployments against the archives opened in this run.
 *
 * @param kind - Fin or Subtype suite.
 * @param g - Facts derived independently from the original package set.
 * @param callers - Original public sources.
 * @param local - Results from the three fresh package-manager projects on four hosts.
 */
export function checkManagedRefinementInstalls(kind,g,callers,local)
{
	const {nuget: n,maven: j,composer: p}=local,{nuget,maven,"php-native": php}=g.packs,spec=managedRefinements[kind],stdout="callback-"+kind+"-remaining-ok:"+spec.checks+"\n";
	const id=spec.assembly,lib="lib/net8.0/"+id+".dll",ver=n.resolved.requested[id];
	assert.ok(["[1.0.0]","[1.0.0, 1.0.0]"].includes(ver));
	assert.deepEqual(n.resolved,{requested: {[id]: ver},resolved: id+"/1.0.0",archiveSha512: n.resolved.archiveSha512,compile: lib,runtime: lib,feed: "prepared-only"});
	assert.match(n.resolved.archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);assert.deepEqual(n.sdk,{version: "8.0.424",rollForward: "disable",allowPrerelease: false});
	assert.deepEqual([n.archive,n.caller,n.api,n.files,n.receipt,n.first,n.relocated],[nuget.artifacts[0].sha256,callers.dotnet,nuget.api,nuget.fileSet,nuget.manifest,stdout,stdout]);
	for(const h of [n.host,n.deployed,p.phpSha256,p.composerSha256,j.versions.java,j.versions.maven,j.versions.kotlin])hex(h);
	const component="lean-bridge/"+spec.artifact;assert.deepEqual(p.direct,{[component]: "1.0.0"});assert.deepEqual(p.resolved,{...p.direct,"brick/math": "1.0.0"});
	assert.deepEqual([p.php,p.archive,p.sources.weak],["8.3.6",php.artifacts[0].sha256,callers["php-native"]]);hex(p.sources.strict);assert.notEqual(p.sources.weak,p.sources.strict);
	const weak=readFileSync(new URL("../../tests/fixtures/callback-"+kind+"-consumers/php-native.php",import.meta.url),"utf8");
	assert.equal(sha256(weak),p.sources.weak);assert.equal(sha256(weak.replace("declare(strict_types=0);","declare(strict_types=1);")),p.sources.strict);
	const mode={stdout,api: php.api,component: php.component},modes={weak: mode,strict: mode};
	assert.deepEqual(p.observations,{installed: modes,relocated: modes});
	assert.deepEqual([j.archive,j.pom],["jar","pom"].map(ext=>maven.artifacts.find(a=>a.path.endsWith("."+ext)).sha256));assert.match(j.versions.javac,/^javac 22\.0\.2\b/u);
	assert.deepEqual(Object.keys(j.profiles).sort(),["java","kotlin"]);assert.deepEqual(j.profiles.java.resolved,j.profiles.kotlin.resolved);
	for(const [lang,v] of Object.entries(j.profiles))
	{
		checkNullMavenResolution(v.resolved,j.archive,j.pom,kind);hex(v.api);
		assert.deepEqual([v.caller,v.first,v.relocated],[callers[lang],{stdout},{stdout}]);
		assert.ok(Object.hasOwn(v.classes,lang==="java"?"Consumer.class":"ConsumerKt.class"));
		const outputs={...v.resolved.closure};for(const [k,h] of Object.entries(v.classes))
		{assert.ok(/^(?:Consumer(?:Kt)?(?:\$[\w$]+)?\.class|META-INF\/main\.kotlin_module)$/u.test(k));hex(h);outputs["classes/"+k]=h;}assert.equal(v.deployed,hash(outputs));
	}
}
/**
 * Do not inherit historical coverage wholesale: a bounded return from a Lean closure does not
 * witness an invalid host-supplied Fin reply. Each Subtype caller does exercise CallHost's direct result.
 *
 * @param kind - Selected callback contract.
 * @param previous - Frozen original four-host evidence bytes.
 * @param r - Independently reinstalled repaired run.
 */
export function compareManagedRefinementDeliveries(kind,previous,r)
{
	assert.ok(Object.hasOwn(managedCallbackRepairJobs,kind));assert.equal(sha256(previous),managedCallbackParents[kind]);
	const old=JSON.parse(previous);managedCheckedKeys(kind,old);
	const [run,job,verifier]=managedCallbackRepairJobs[kind];
	assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.scope,r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion],[1,workshopPackageProduct,verifier,"reinstalled-four-host-"+kind+"-callbacks",run,job,1,"success"]);
	repairedManagedRefinementInputs(kind,r);checkManagedCallbackBuilds(kind,r);assert.deepEqual(r.contract,old.contract);
	assert.deepEqual(r.authors,old.authors);assert.deepEqual(r.callers,old.callers);assert.deepEqual(r.trials[0].closures,old.trials[0].closures);
	assert.deepEqual(Object.keys(r.hosted.uploads).sort(),Object.keys(old.hosted.uploads).sort());assert.equal(new Set(Object.values(r.hosted.uploads).map(a=>a.upload)).size,5);
	for(const [k,a] of Object.entries(r.hosted.uploads))
	{assert.ok(Number.isSafeInteger(a.upload)&&a.upload>0&&a.upload!==old.hosted.uploads[k].upload);assert.ok(a.bytes>0&&a.bytes<=(k==="control"?16:220)*2**20);assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);}
	const deliveries=[],positions=[];hex(r.log);
	for(const [i,route] of finRoutes.entries())
	{
		const a=old.trials[0].packs[route],b=r.trials[0].packs[route];checkManagedRefinementInstalls(kind,b,r.callers,r.local[route]);
		for(const target of ["maven","nuget","php-native"])
		{
			const x=a.packs[target],y=b.packs[target];assert.deepEqual(Object.keys(x).sort(),Object.keys(y).sort());
			deliveries.push({route,target,reference: x.artifacts,repaired: y.artifacts,changed: Object.keys(x).filter(k=>hash(x[k])!==hash(y[k])).sort()});
		}
		for(const host of finHosts)for(const site of kind==="subtype"?["callback-parameter","callback-result","result"]:["callback-parameter","field"])positions.push([host,kind,["ordinary-source","reviewed-ir"][i],site].join("/"));
	}
	assert.equal(new Set(positions).size,kind==="subtype"?24:16);return {referenceProduct: old.candidate,deliveries,positions: positions.sort()};
}
/**
 * Count the public sites only after matching the exact bundle, job log and every original upload.
 *
 * @param kind - Callback contract selected by the application.
 * @param previous - Authenticated historical four-host evidence.
 * @param raw - Repaired archive and independent named-install comparison.
 */
export function managedRefinementReceiptCases(kind,previous,raw)
{
	assert.ok(Object.hasOwn(receipts,kind));const pin=receipts[kind];assert.equal(sha256(raw),pin.sha);const r=JSON.parse(raw);
	assert.equal(r.log,pin.log);assert.deepEqual(Object.fromEntries(Object.entries(r.hosted.uploads).map(([k,v])=>[k,v.upload])),pin.uploads);
	const accepted=compareManagedRefinementDeliveries(kind,previous,r);
	assert.deepEqual([r.referenceProduct,r.deliveries,r.positions],[accepted.referenceProduct,accepted.deliveries,accepted.positions]);return accepted.positions;
}
