/** @file Credit only the direct type positions exercised by the verified installed packages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {managedOwnedVerifier,managedOwnedRoutes as routes} from "./candidate-managed-owned-origin.mjs";
import {ownedModuleSource} from "./candidate-owned-record-model.mjs";
import {checkOwnedNugetSurfaces} from "./candidate-owned-nuget-surface.mjs";
import {ownedMavenPositions} from "./candidate-owned-maven-positions.mjs";

const digest=v=>assert.match(v,/^[0-9a-f]{64}$/u),hash=v=>sha256(canonicalJson(v));
const pos=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
const readPin=(raw,sha)=>{digest(sha);assert.equal(sha256(raw),sha);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;};
const host={php: "php-native",wit: "wit-wasi",dotnet: "dotnet"};
const callers={php: ["50f83314cded9a9c317802f4bb53d30a8b1bb636f8b36c88d5e1f0947fbcca4b","4f7d9e2170138cc2edcced6498174af61e1d1cc1942da8d37e4434d23b4a8bdb"]
	, wit: ["96dc47fa1082bd4a9962019f9bee9748c382b564df9e832ebcab425fc558c196","04357184d94362f7ce86e52a33c4fdf2b6617b07fdc6959e1f5b642af54377e6"]
	, dotnet: ["46a4d50dd459acb43fc77e2e573e1ed79d1e1aaa3fa79bccfd937ea51a459d89","499f93bc714b3d30fabc7b76feea7aaf357585328f7130babccf12222fd16f01"]};
/**
 * Identify direct positions the installed caller exercised, keeping each author route distinct.
 *
 * @param group - Selected WIT, PHP or .NET family.
 * @param s - Verified projection of the installed record shapes.
 * @param baseline - Route receipts from the independent build comparison.
 * @param reports - Authenticated hashes of the hosted consumer reports.
 * @param product - Already authenticated release revision, defaulting to the historical product.
 */
export function installedOwnedShapePositions(group,s,baseline,reports,product=corpusCandidate)
{
	assert.ok(Object.hasOwn(host,group));const wit=group==="wit";
	assert.ok(product===corpusCandidate || (!wit&&product===workshopPackageProduct));
	assert.deepEqual([s.schemaVersion,s.scope,s.candidate,s.group,s.reports],[1,"owned-installed-sites",product,group,reports]);
	assert.deepEqual(s.rows.map(v=>v.route),routes);assert.deepEqual(baseline.map(v=>v.route),routes);
	assert.equal(reports.length,wit?1:2);reports.forEach(digest);
	if(group==="dotnet")checkOwnedNugetSurfaces(s.rows.map(row=>row.api.surface));
	const all={resourceField: "Claim.holder",subtypeField: "Grant.weight"},direct={parameter: "serial/0",result: "newTicket/result"};
	for(const [i,b] of baseline.entries())
	{
		const a=s.rows[i],full=a.route.endsWith("-full");const [arc]=b.archives;assert.equal(b.archives.length,1);
		assert.deepEqual([a.receipt,a.archive,a.archiveBytes,a.checks],[b.receiptSha256,arc.sha256,arc.bytes,b.checks]);
		const checks=full?{dotnet: 190,php: 180,wit: 928}[group]:(wit?14:4);
		assert.deepEqual([a.source,a.sites,a.checks,a.caller.installed],[ownedModuleSource,full?{...direct,...all}:direct,checks,callers[group][full?0:1]]);
		if(group==="dotnet")assert.deepEqual([a.api.layout,a.api.interface],[hash(a.api.surface.claim),a.api.surface.assembly]);
		if(!wit)assert.equal(a.caller.source,a.caller.installed);
		else assert.equal(a.caller.source,full?"078331d85c63142a5ef5bd465ee868b997a343e22609261d805c5963797f91f7":"d63e0f4fc99b804abcdf53582f29bd66cbbc81a737d57896b370bc78d1b9340f");
		assert.deepEqual(a.contract,{
			record: "lean:OwnedCheckedRecords.Claim"
			, erased: "bounded"
			, fields: ["holder","quota"]
			, constructor: full?"OwnedCheckedRecords.mkClaim":null
			, callback: full?{export: "lean:OwnedCheckedRecords.withClaimCallback",callback: "bridge:Callbackb2d3d6fd4e031785f278",argument: "proved Claim",reply: "OwnedCheckedRecords.mkClaim"}:null});
		for(const h of [a.tree,a.model,a.binding,a.receipt,a.archive,a.runtime,a.api.layout,a.api.interface])digest(h);
	}
	assert.equal(new Set(s.rows.map(v=>v.tree)).size,4);assert.equal(new Set(s.rows.map(v=>v.receipt)).size,4);assert.equal(new Set(s.rows.map(v=>v.runtime)).size,1);
	const edges=["resource/field","subtype/field","proof/field","proof/callback-parameter","proof/callback-result"];
	if(wit) edges.push("resource/parameter","resource/result"); // Already qualified for native PHP through other packages.
	return ["ordinary-source","reviewed-ir"].flatMap(path=>edges.map(edge=>{const [shape,pos]=edge.split("/");return [host[group],shape,path,pos].join("/");}));
}
/**
 * Register verified positions only if none already has credit.
 *
 * @param exact - Map of qualified release cases.
 * @param keys - Unique host, shape, route and position keys.
 * @param name - Retained evidence file stem.
 * @param voComment - VO comment recording the original artifact identities.
 */
function register(exact,keys,name,voComment)
{
	pos(voComment);assert.equal(new Set(keys).size,keys.length);
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence: name,voComment});return keys.length;
}
/**
 * Add Wasmtime shape coverage only after both builds agree.
 *
 * @param exact - Map of qualified release cases.
 * @param ledger - Candidate ledger with acceptance and comparison pins.
 * @param read - Read a retained evidence file by stem.
 */
export function addOwnedWitShapeCells(exact,ledger,read)
{
	const entry=ledger.ownedWitSites;if(!entry)return 0;
	const parent=ledger.ownedWit;assert.ok(parent);assert.equal(ledger.candidate,corpusCandidate);
	const comparison=readPin(read("owned-wit-comparison"),parent.pins.comparison);
	const first=readPin(read("owned-wit-first"),parent.pins.builds[0].acceptance),name="owned-wit-sites",s=readPin(read(name),entry.receipt);
	assert.equal(s.parent,parent.pins.builds[0].acceptance);assert.equal(comparison.status,"identical");assert.equal(comparison.candidate,corpusCandidate);
	for(const path of ["ordinary-source","reviewed-ir"])assert.equal(exact.get("wit-wasi/checked-record/"+path+"/parameter")?.evidence,"owned-wit-comparison");
	return register(exact,installedOwnedShapePositions("wit",s,comparison.routes,[first.producer.reportSha256]),name,entry.voComment);
}
/**
 * Credit the Composer, NuGet or Maven packages after both clean installations match their pinned receipts.
 *
 * @param exact - Map of qualified release cases.
 * @param ledger - Candidate ledger with managed archive and report pins.
 * @param read - Read a retained evidence file by stem.
 * @param group - Managed package family.
 */
export function addOwnedManagedCells(exact,ledger,read,group)
{
	const origins={
		php: ["ownedNativePhp","owned-native-php",48202729974,147958887095]
		, dotnet: ["ownedNuget","owned-nuget",48206874662,147972868342]
		, jvm: ["ownedMaven","owned-maven",48206874813,147972868632]};
	assert.ok(Object.hasOwn(origins,group));const [key,name,run,job]=origins[group],pin=ledger[key];if(!pin)return 0;
	const r=readPin(read(name),pin.receipt);
	if(group!=="php")assert.deepEqual([pin.run,pin.job],[run,job]);
	assert.deepEqual([ledger.candidate,r.schemaVersion,r.scope,r.candidate,r.verifier,r.group,r.hosted.run,r.hosted.job,r.hosted.attempt],
		[corpusCandidate,1,"managed-owned-checked-records",corpusCandidate,managedOwnedVerifier,group,run,job,1]);
	assert.deepEqual([r.log,r.comparison],[pin.log,pin.comparison]);digest(r.log);digest(r.comparison);
	assert.deepEqual(r.hosted.uploads,pin.uploads);assert.deepEqual(Object.keys(pin.uploads).sort(),[...routes,"observations"].sort());
	assert.equal(new Set(Object.values(pin.uploads).map(v=>v.id)).size,5);
	for(const a of Object.values(pin.uploads))
	{pos(a.id);pos(a.bytes);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}
	assert.deepEqual(r.builds,[hash(r.routes),hash(r.routes)]);assert.deepEqual(r.routes.map(v=>v.route),routes);assert.equal(r.observations.length,2);
	if(group==="jvm")return register(exact,ownedMavenPositions(r),name,pin.voComment);
	return register(exact,managedOwnedShapeKeys(group,r,corpusCandidate),name,pin.voComment);
}
/**
 * Derive the checked-record, proof, owned-field and refined-field sites from both observed application runs.
 *
 * @param group - NuGet or native PHP, which share these formal type positions.
 * @param r - Release evidence with all four independently built variants.
 * @param product - Revision selected and authenticated by the caller.
 */
export function managedOwnedShapeKeys(group,r,product)
{
	assert.ok(["php","dotnet"].includes(group));assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	assert.deepEqual([r.candidate,r.group,r.routes.map(v=>v.route),r.observations.length],[product,group,routes,2]);
	const net=group==="dotnet",profile=host[group];
	const baseline=r.routes.map(b=>{
		const full=b.route.endsWith("-full"),count=full?(net?190:180):4,slug="owned-checked-records"+(full?"":"-result-only");
		const id=net?"LeanBridge.OwnedCheckedRecords"+(full?"":".ResultOnly"):"leanbridge/"+slug;
		const [pkg]=b.packages;assert.equal(b.packages.length,1);assert.deepEqual([pkg.name,pkg.ecosystem,pkg.target,pkg.role,pkg.artifacts.length],
			[id,net?"nuget":"composer",net?"nuget":"php-native","component",1]);
		const arc=pkg.artifacts[0];assert.equal(arc.path,"archives/"+(net?id+".1.0.0.nupkg":"leanbridge-"+slug+"-1.0.0-linux-x86_64.zip"));
		assert.deepEqual([b.selection.src,b.selection.tree,b.checks],[ownedModuleSource,b.tree,{[profile]: count}]);digest(b.selection.config);digest(b.selection.ir);
		return {route: b.route,receiptSha256: b.receipt,archives: [arc],checks: count};
	});
	for(const p of r.observations)
	{
		assert.deepEqual([p.kind,p.lane,p.producerCommit,p.tests,p.routes.map(v=>v.route)],["owned-checked-record-hosted-replay",group,product,6,routes]);
		digest(p.reportSha256);digest(p.acceptanceLogSha256);
		for(const [i,v] of p.routes.entries())
		{
			const b=baseline[i],p=r.routes[i].packages[0];assert.deepEqual([v.path,v.receiptSha256,v.checks,v.archives,v.archiveBytes,v.packages],
				["evidence/"+group+"/"+b.route+"/handoff",b.receiptSha256,{[profile]: b.checks},1,b.archives[0].bytes,[{target: p.target,ecosystem: p.ecosystem,name: p.name,version: "1.0.0"}]]);
			assert.deepEqual([r.sites.rows[i].tree,r.sites.rows[i].runtime],[r.routes[i].tree,p.runtimeIdentity]);
		}
	}
	const keys=installedOwnedShapePositions(group,r.sites,baseline,r.observations.map(v=>v.reportSha256),product);
	for(const path of ["ordinary-source","reviewed-ir"])for(const p of ["parameter","result","field","callback-parameter","callback-result"])keys.push([profile,"checked-record",path,p].join("/"));
	return keys;
}
