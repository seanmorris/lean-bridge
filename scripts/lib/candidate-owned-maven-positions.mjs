/** @file Register only JVM cases that the checked-record callers actually exercised and that lack earlier evidence. */
import assert from "node:assert/strict";
import {managedOwnedRoutes as routes} from "./candidate-managed-owned-origin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {ownedModuleSource} from "./candidate-owned-record-model.mjs";
import {mavenOwnedCallers} from "./candidate-owned-maven-api.mjs";

const digest=v=>assert.match(v,/^[a-f0-9]{64}$/u),base="org.leanbridge.owned_checked_records",cb="TransferWithClaimCallbackArgument1ClosureCallback";

/**
 * Match both public class descriptors and both source-free reports to each original JAR/POM pair.
 *
 * @param r - Managed candidate receipt authenticated by the common upload and two-build check.
 * @param product - Exact release; historical callers retain the original candidate by default.
 */
export function ownedMavenPositions(r,product=corpusCandidate)
{
	const s=r.sites,profiles=["java","kotlin"];
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(r.candidate,product);
	assert.deepEqual([s.schemaVersion,s.scope,s.candidate,s.reports],[1,"owned-maven-installed-sites",product,r.observations.map(o=>o.reportSha256)]);
	assert.deepEqual(s.rows.map(v=>v.route),routes);assert.deepEqual(r.routes.map(v=>v.route),routes);
	for(const o of r.observations)
	{
		assert.deepEqual([o.kind,o.lane,o.producerCommit,o.tests,o.routes.map(v=>v.route)],["owned-checked-record-hosted-replay","jvm",product,6,routes]);
		digest(o.reportSha256);digest(o.acceptanceLogSha256);
	}
	for(const [i,a] of s.rows.entries())
	{
		const b=r.routes[i],full=a.route.endsWith("-full"),slug="owned-checked-records"+(full?"":"-result-only"),id="org.leanbridge:"+slug;
		const [pkg]=b.packages;assert.equal(b.packages.length,1);assert.deepEqual([pkg.name,pkg.role,pkg.version,pkg.ecosystem,pkg.target],[id,"component","1.0.0","maven","maven"]);
		const counts={java: full?181:4,kotlin: full?177:4};
		assert.deepEqual([b.selection.src,b.selection.tree,b.checks],[ownedModuleSource,b.tree,counts]);digest(b.selection.config);digest(b.selection.ir);
		assert.deepEqual([a.source,a.tree,a.receipt,a.runtime,a.archives],[ownedModuleSource,b.tree,b.receipt,pkg.runtimeIdentity,pkg.artifacts]);
		assert.deepEqual(a.archives.map(v=>v.path),["jar","pom"].map(e=>"archives/"+slug+"-1.0.0."+e));
		for(const v of a.archives)
		{digest(v.sha256);assert.ok(Number.isSafeInteger(v.bytes)&&v.bytes>0);}
		for(const h of [a.tree,a.receipt,a.runtime,a.model,a.binding])digest(h);
		const direct={parameter: "serial/0",result: "newTicket/result"};
		assert.deepEqual(a.sites,full?{...direct,resourceField: "Claim.holder",subtypeField: "Grant.weight"}:direct);
		assert.deepEqual(a.contract,{
			record: "lean:OwnedCheckedRecords.Claim"
			, erased: "bounded"
			, fields: ["holder","quota"]
			, constructor: full?"OwnedCheckedRecords.mkClaim":null
			, callback: full?{export: "lean:OwnedCheckedRecords.withClaimCallback",callback: "bridge:Callbackb2d3d6fd4e031785f278",argument: "proved Claim",reply: "OwnedCheckedRecords.mkClaim"}:null});
		for(const o of r.observations)
		{
			const v=o.routes[i];
			assert.deepEqual([v.path,v.receiptSha256,v.checks,v.archives,v.archiveBytes,v.packages],
				["evidence/jvm/"+a.route+"/handoff",a.receipt,counts,2,a.archives.reduce((sum,x)=>sum+x.bytes,0),[{target: "maven",ecosystem: "maven",name: id,version: "1.0.0"}]]);
		}
		assert.deepEqual(Object.keys(a.clients).sort(),profiles);
		for(const p of profiles)
		{
			const c=a.clients[p],api=c.api,ns=base+(p==="java"?"":".kotlin"),ref=n=>"L"+n.replaceAll(".","/")+";";
			assert.deepEqual([c.checks,c.caller],[counts[p],mavenOwnedCallers[p][full?0:1]]);
			assert.deepEqual([api.ticket,api.claim,api.fields,api.callback],[ref(base+(p==="java"?".Ticket":"._OwnedKotlinTicket")),ref(ns+".Claim"),["holder","quota"],full?ref(ns+"."+cb):null]);
			assert.deepEqual(Object.keys(api.classes).sort(),["Api","Claim",...(full?[cb]:[])].map(n=>ns+"."+n).sort());Object.values(api.classes).forEach(digest);
		}
	}
	assert.equal(new Set(s.rows.map(v=>v.tree)).size,4);assert.equal(new Set(s.rows.map(v=>v.receipt)).size,4);assert.equal(new Set(s.rows.map(v=>v.runtime)).size,1);
	const positions=["resource/field","checked-record/callback-parameter","checked-record/callback-result","proof/callback-parameter","proof/callback-result"];
	return profiles.flatMap(p=>["ordinary-source","reviewed-ir"].flatMap(path=>positions.map(pair=>{const [shape,pos]=pair.split("/");return [p,shape,path,pos].join("/");})));
}
