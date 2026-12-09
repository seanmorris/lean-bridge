/** @file Tie independent Java and Kotlin installations to the same exact pair of Maven artifacts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,stat} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackSubtypeHostedDigest as digest} from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import {managedOwnedRoutes as routes} from "./candidate-managed-owned-origin.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";
import {ownedClaimContract,ownedModuleSource,ownedRecordSites} from "./candidate-owned-record-model.mjs";
import {mavenOwnedCaller,readMavenOwnedApi} from "./candidate-owned-maven-api.mjs";

/**
 * Inspect the JAR, its companion POM and both installed-consumer reports for each author route.
 *
 * @param candidate - Source revision authenticated for both installations.
 * @param root - Directory containing all four verified handoffs.
 * @param inputs - Raw reports and the observations authenticated by the replay.
 * @param read - Read source at the package revision.
 */
export async function ownedMavenSites(candidate,root,inputs,read)
{
	assert.equal(inputs.length,2);
	const lean=read("tests/fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean");assert.equal(sha256(lean),ownedModuleSource);
	const reports=inputs.map(({raw,observed})=>{
		const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),observed.reportSha256);
		assert.deepEqual([r.group,observed.lane,observed.producerCommit,r.reports.map(v=>v.route),observed.routes.map(v=>v.route)],["jvm","jvm",candidate,routes,routes]);
		return r;
	});
	const rows=[];
	for(const [i,route] of routes.entries())
	{
		const full=route.endsWith("-full"),slug="owned-checked-records"+(full?"":"-result-only");
		const path="evidence/jvm/"+route+"/handoff",base=join(root,path),raw=await readFile(join(base,"package-set-receipt.json")),r=JSON.parse(raw),receipt=sha256(raw);
		assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.packages.length,1);
		const [pkg]=r.packages,archives=pkg.artifacts;assert.deepEqual([pkg.target,pkg.ecosystem,pkg.name,pkg.role,pkg.version],["maven","maven","org.leanbridge:"+slug,"component","1.0.0"]);
		assert.deepEqual(archives.map(v=>v.path),["jar","pom"].map(ext=>"archives/"+slug+"-1.0.0."+ext));
		for(const item of archives)
		{
			const p=join(base,item.path);assert.equal((await stat(p)).size,item.bytes);assert.equal(await digest(p),item.sha256);
		}
		const jar=join(base,archives[0].path),member=p=>execFileSync("unzip",["-p",jar,p],{maxBuffer: 12<<20});
		const pom=await readFile(join(base,archives[1].path));assert.deepEqual(member("META-INF/maven/org.leanbridge/"+slug+"/pom.xml"),pom);
		assert.ok(pom.includes("<groupId>org.leanbridge</groupId><artifactId>"+slug+"</artifactId><version>1.0.0</version>"));
		const prefix="META-INF/lean-bridge/component/",modelRaw=member(prefix+"model.json"),model=JSON.parse(modelRaw),binding=model.bindingIr;
		assert.deepEqual(binding,JSON.parse(member(prefix+"binding-ir.json")));assert.equal(exchangeBindingHash(binding),model.bindingIrSha256);
		assert.equal(model.sourceIdentity.sourceTreeSha256,r.source.treeSha256);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route.startsWith("reviewed-"));
		const clients={};
		for(const profile of ["java","kotlin"])
		{
			const checks=full?(profile==="java"?181:177):4,caller=mavenOwnedCaller(profile,full,read);
			for(const [j,report] of reports.entries())
			{
				const entry=report.reports[i],observed=inputs[j].observed.routes[i];
				assert.deepEqual([entry.packageSetReceiptSha256,observed.receiptSha256,observed.path,observed.checks[profile]],[receipt,receipt,path,checks]);
				assert.deepEqual(entry.observations[profile],{checks,consumerSha256: caller});
				assert.deepEqual(entry.repeated[profile],{checks,stdout: "owned-checked-record-"+(full?"":"result-only-")+profile+":"+checks+"\n"});
				for(const flag of ["sourceFreeInstallation","handoffRemovedBeforeRelocatedExecution","relocatedInstallation","immutableInstalledInputs","deterministicReassembly"])assert.equal(entry[flag],true,flag);
				assert.deepEqual(entry.reassembled.packages.map(v=>[v.archive,v.sha256]),archives.map(v=>[v.path.slice(9),v.sha256]));
			}
			clients[profile]={checks,caller,api: readMavenOwnedApi(jar,profile,full)};
		}
		rows.push({
			route
			, receipt
			, archives
			, runtime: pkg.runtimeIdentity
			, tree: r.source.treeSha256
			, source: ownedModuleSource
			, model: sha256(modelRaw)
			, binding: model.bindingIrSha256
			, sites: ownedRecordSites(model,full)
			, contract: ownedClaimContract(model,lean,full,"native")
			, clients});
	}
	assert.equal(new Set(rows.map(v=>v.tree)).size,4);assert.equal(new Set(rows.map(v=>v.receipt)).size,4);
	assert.equal(new Set(rows.map(v=>v.runtime)).size,1);
	return {schemaVersion: 1,scope: "owned-maven-installed-sites",candidate,reports: inputs.map(v=>v.observed.reportSha256),rows};
}
