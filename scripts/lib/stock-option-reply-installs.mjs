/** @file Validate the installed, host-produced optional Fin result; an invalid reply must suppress Lean's continuation. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedReplyObserved,replyHosts,replyOutputs,replyTargets} from "./candidate-managed-option-fin.mjs";
import {checkReplyInputs,checkReplyTrial,originalOptionReplies} from "./repaired-managed-option-fin.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {signatureImage} from "./repaired-signature-applications.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],hash=v=>sha256(canonicalJson(v));
const hosts={dotnet: ["dotnet"],jvm: ["java","kotlin"],"php-native": ["php-native"]};
const digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export const optionReplyVerifier="041cba8750110aabe962a796a8d433f6170bb814";
/**
 * Check the optional Fin producer against the original builds.
 *
 * @param old - Original package record for the same author routes.
 * @param p - Authenticated package producer.
 */
export function checkOptionProducer(old,p)
{
	if(p.candidate!==workshopPackageProduct)
	{assert.deepEqual(p,old);return;}
	assert.deepEqual([p.schemaVersion,p.scope,p.verifier,p.hosted.attempt,p.contract],[1,"repaired-installed-managed-option-fin",optionReplyVerifier,1,old.contract]);
	assert.deepEqual(Object.keys(p.groups).sort(),routes);assert.deepEqual(Object.keys(p.records).sort(),routes);
	assert.deepEqual(Object.keys(p.hosted.uploads).sort(),Object.keys(old.hosted.uploads).sort());
	assert.notEqual(p.hosted.run,old.hosted.run);assert.notEqual(p.hosted.job,old.hosted.job);
	const seen=new Set();for(const route of routes)
	{
		const g=p.groups[route];checkReplyInputs(old,g.sources);
		assert.deepEqual([g.candidate,g.verifier,g.route,g.bounds,g.tools],[p.candidate,p.verifier,route,old.groups[route].bounds,old.groups[route].tools]);
		assert.equal(g.trials.length,2);
		for(const [i,pass] of passes.entries())
		{
			const {trial,packages}=p.records[route][pass];checkReplyTrial(old,route,pass,trial,packages.nuget.runtime,seen);
			assert.deepEqual(packages,old.records[route][pass].packages);
			const observations=Object.fromEntries(Object.entries(trial.clients).map(([h,c])=>[h,managedReplyObserved(h,c)]));
			assert.deepEqual(g.trials[i],{original: hash(trial),semantic: hash({release: trial.release,observations})});
		}
		assert.notEqual(g.trials[0].original,g.trials[1].original);assert.equal(g.trials[0].semantic,g.trials[1].semantic);
	}
	assert.equal(seen.size,8);assert.equal(p.comparison,hash(Object.fromEntries(routes.map(r=>[r,hash(p.groups[r])]))));
}
/**
 * Validate installed optional reply clients for the selected host group.
 *
 * @param p - Authenticated package producer.
 * @param r - Recorded evidence for the selected release.
 * @param group - Selected downstream package group.
 */
export function checkStockOptionReplyInstalls(p,r,group)
{
	assert.ok(Object.hasOwn(hosts,group));
	assert.deepEqual([r.scope,r.group,r.product,r.producer,r.hosted],["independent-installed-optional-fin-replies",group,p.candidate,hash(p),p.hosted]);
	assert.deepEqual(r.rows.map(row=>[row.route,row.host]),routes.flatMap(route=>hosts[group].map(h=>[route,h])));
	for(const {route,host,artifacts,receipt,results} of r.rows)
	{
		const {trial,packages}=p.records[route].first,target=replyHosts[host].target,pack=packages[target],client=trial.clients[host],tools=p.groups[route].tools;
		assert.deepEqual([receipt,artifacts],[trial.release.receipt,trial.release.archives[target]]);
		assert.deepEqual(results.map(v=>v.kind),["valid","bounds"]);managedReplyObserved(host,client);
		for(const [i,{caller,trace: t}] of results.entries())
		{
			assert.equal(caller,client.observations[i].source);const expected=replyOutputs[i];
			if(group==="jvm")
			{
				assert.deepEqual([t.source,t.image,t.installed,t.relocated],[caller,recursiveJvmRuntimeImage,expected,expected]);
				checkRepairedMavenResolution("finreplies",t.resolution,artifacts[0].sha256,artifacts[1].sha256);
			}else if(group==="php-native")
			{
				const name=replyTargets[target].name,component=Object.entries(pack.libs).filter(([n])=>/^native\/linux-x64\/libcomponent_[a-f0-9]+\.so$/u.test(n));
				assert.equal(component.length,1);const call={stdout: expected,api: pack.api,component: component[0][1].sha256},modes={weak: call,strict: call};
				assert.deepEqual(t,{
					php: tools.version
					, phpSha256: tools.php
					, composerSha256: tools.composer
					, direct: {[name]: "1.0.0"}
					, resolved: {[name]: "1.0.0","brick/math": "1.0.0"}
					, observations: {installed: modes,relocated: modes}});
			}else
			{
				const name=replyTargets.nuget.name,lib="lib/net8.0/"+name+".dll",res=t.resolved,php=packages["php-native"];
				assert.match(res.archiveSha512,/^[a-zA-Z0-9+/]{86}==$/u);
				assert.deepEqual(res,{requested: {[name]: "[1.0.0, 1.0.0]"},resolved: name+"/1.0.0",compile: lib,runtime: lib,feed: "prepared-only",archiveSha512: res.archiveSha512});
				assert.deepEqual([t.archive,t.caller,t.api,t.receipt,t.files,t.runtime],[artifacts[0].sha256,caller,pack.api[lib],pack.manifest,pack.fileSet,pack.runtime]);
				const native=Object.fromEntries(Object.entries(php.libs).map(([n,v])=>[n.replace("native/linux-x64/","runtimes/linux-x64/native/"),v]));
				assert.deepEqual(t.native,native);assert.equal(t.sdk.version,tools.dotnet);
				assert.deepEqual([t.sdk,t.version,t.image,t.first,t.relocated],[{version: "8.0.424",rollForward: "disable",allowPrerelease: false},"8.0.30",signatureImage,expected,expected]);
				digest(t.host);digest(t.deployed);
			}
		}
		if(group==="dotnet")
		{
			const [a,b]=results.map(v=>v.trace);assert.notEqual(a.deployed,b.deployed);assert.deepEqual(a.resolved,b.resolved);assert.equal(a.host,b.host);
		}
	}
	return r.rows.map(({host,route})=>[host,"fin",route,"callback-result"].join("/"));
}

export const optionControlPins={dotnet: "53b39ed2bbcb5e46b56d0762cdf879e99f6274c8378e38516d5d30c3e1f85656"
	, jvm: "c64d1fe6160199b17bfceb51b0616942ce0851479af4e62c5c08e60ca5b49346"
	, "php-native": "786c80974ab270b7440352beae284ac6e2a68a191c5829cce5a65b06fcbd4a7d"};
const producerPin="69d685fee17fe98d1f065334c6ae0a6ea12f105377a2ae4f83cc7ad90fb1c8db";
/**
 * Compare original and repaired optional reply releases and collect distinct cases.
 *
 * @param old - Original package record for the same author routes.
 * @param control - Original installation evidence for comparison.
 * @param producer - Verified producer receipt.
 * @param receipt - Authenticated package receipt.
 * @param group - Selected downstream package group.
 * @param existing - Positions already credited to other installations.
 */
export function qualifyOptionReplyGroup(old,control,producer,receipt,group,existing)
{
	assert.equal(hash(producer),producerPin);assert.deepEqual([producer.candidate,producer.hosted.run,producer.hosted.job,producer.log],
		[workshopPackageProduct,49079667680,150971579473,"643a745d6b2c2f7bf2f000474cc09c8a9bf5bc1e723424d399817ac87097a569"]);
	checkOptionProducer(old,producer);assert.equal(hash(control),optionControlPins[group]);
	const prior=checkStockOptionReplyInstalls(old,control,group),ids=checkStockOptionReplyInstalls(producer,receipt,group);assert.deepEqual(ids,prior);
	for(const [i,row] of receipt.rows.entries())
	{
		const {results,...assets}=row,{results: original,...previous}=control.rows[i];assert.deepEqual(assets,previous);
		for(const [j,program] of results.entries())
		{
			const baseline=original[j];assert.deepEqual([program.kind,program.caller],[baseline.kind,baseline.caller]);
			if(group==="dotnet")
			{
				// Downstream build paths can enter Consumer.dll. Compare the shipped binaries and the two runs instead.
				assert.deepEqual(withoutEvidenceFields(program.trace,"deployed"),withoutEvidenceFields(baseline.trace,"deployed"));
			}else assert.deepEqual(program.trace,baseline.trace);
		}
	}
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
const repairedPins={dotnet: "b3348a293eaade453bb9d8281c39c121d8c154c788aabb7970c943f98a38b494"
	, jvm: "6ceaf7398216d7a170f766d3c5ff1303046a7fc4df09acd39305eba59a6d75ae"
	, "php-native": "4b50e5bf1f94bfe8b2f284dc37270202a785b7cad8c7eefb31003087fdb65e2c"};
/**
 * Read installed optional reply cases across host groups.
 *
 * @param bytes - Read a retained receipt by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedOptionReplyCases(bytes,existing)
{
	const read=async(name,pin)=>{const raw=await bytes("managed-option-fin-"+name+".json");assert.equal(sha256(raw),pin,name);return JSON.parse(raw);};
	const old=await originalOptionReplies(),producer=await read("producer",producerPin),ids=[],seen=new Set(existing);
	for(const group of Object.keys(hosts))
	{
		const groupIds=qualifyOptionReplyGroup(old,await read(group+"-install-control",optionControlPins[group]),producer,await read(group+"-installs",repairedPins[group]),group,seen);
		for(const id of groupIds)
		{assert.ok(!seen.has(id));seen.add(id);ids.push(id);}
	}assert.equal(ids.length,8);return ids;
}
