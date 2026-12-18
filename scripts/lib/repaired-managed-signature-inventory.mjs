/** @file Join a receipt-verified package to the actual stock resolver and both installed client transcripts. */
import assert from "node:assert/strict";
import {managedSignatureFacts} from "./relocated-build-facts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {managedControlPins,originalManagedControl} from "./managed-signature-controls.mjs";
import {managedSignatureSource} from "./installed-managed-signature-origin.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {signatureImage} from "./repaired-signature-applications.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=o=>sha256(canonicalJson(o)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const specs={"direct-fin": ["native-fin","native-fin","LeanBridge.NativeFin.dll"],dependent: ["dependentfin","DependentFin.Api","LeanBridge.Dependentfin.dll"],defaults: ["optionalparameters","OptionalParameters.Api","LeanBridge.Defaults.dll"]};
const products={control: corpusCandidate,repaired: workshopPackageProduct};
export const managedSignatureControlReceipts={
	"direct-fin": "abd70dfec379659ecb58e80822afd4c89a6592acaa700a7bd1475d90d7273534"
	, dependent: "53d0e842725ebbee74610727afbff986dfd252f67b2368a0634c46b501bbf486"
	, defaults: "77e779072e6c17953bb6c0a9911cc39b0306d9678b7d36fc06cd7d1a04708a62"
};
/**
 * Authenticate the original application and select its managed producer and installation.
 *
 * @param bytes - Original encoded installation control for this suite.
 * @param suite - Selected application or signature suite.
 * @param group - Managed package family under review.
 * @param history - Original producer records before the repair.
 */
export function readManagedSignatureControl(bytes,suite,group,history)
{
	assert.equal(sha256(bytes),managedSignatureControlReceipts[suite]);const c=JSON.parse(bytes);assert.equal(c.suite,suite);
	assert.deepEqual(Object.keys(c.applications).sort(),["dotnet","jvm"]);const control={producer: c.producer,application: c.applications[group]};
	checkManagedSignatureApplication(suite,group,history,"control",control);return control;
}
/**
 * Compare the actual resolved packages and downstream calls with their producer records.
 *
 * @param suite - Selected application or signature suite.
 * @param group - Managed package family under review.
 * @param history - Original producer records before the repair.
 * @param kind - Original control or repaired release.
 * @param evidence - Producer and installed application under review.
 * @param evidence.producer - Captured compilation and package records.
 * @param evidence.application - Resolved archives and installed client results.
 * @param origin - Hosted job and artifact identities required for a repaired release.
 */
export function checkManagedSignatureApplication(suite,group,history,kind,{producer,application},origin)
{
	assert.ok(Object.hasOwn(specs,suite)&&Object.hasOwn(products,kind)&&["jvm","dotnet"].includes(group));assert.equal(hash(history),managedControlPins[suite]);
	const repaired=kind==="repaired",direct=suite==="direct-fin",d=suite==="defaults",product=products[kind],jvm=group==="jvm";
	const [artifact,name,assembly]=specs[suite],roots=new Set(),profiles=jvm?["java","kotlin"]:["dotnet"];
	const groups=direct?Object.fromEntries(Object.entries(history.routes).map(([k,v])=>[k,v.group])):history.groups,routes=Object.keys(groups);
	assert.equal(routes.length,2);assert.deepEqual(producer.rows.map(v=>v.route),routes);
	assert.deepEqual([application.scope,application.suite,application.product,application.group,application.producer,application.installs.map(v=>v.route)],
		["independent-managed-signature-install",suite,product,group,hash(producer),routes]);
	if(repaired)
	{
		const {hosted,comparison,...record}=producer;
		const lane=managedSignatureSource(group);
		assert.deepEqual([record.product,record.suite,record.verifier,hosted.run,hosted.job,hosted.attempt],[product,suite,lane.verifier,lane.run,lane.job,1]);
		assert.deepEqual([hosted,comparison,hash(record)],[origin.hosted,origin.comparison,origin.comparison]);
	}else
	{
		assert.deepEqual([producer.scope,producer.suite,producer.product,producer.certificate,producer.run,producer.job,producer.attempt,producer.log],
			["archived-managed-signature-control",suite,product,managedControlPins[suite],history.hosted.run,history.hosted.job,1,history.log]);
	}
	for(const [i,route] of routes.entries())
	{
		const row=producer.rows[i],install=application.installs[i],g=groups[route],target=jvm?"maven":"nuget";
		const old=direct?history.routes[route].originals[0]:history.records[route].first.trial,pack=(direct?history.routes[route]:history.records[route].first).packages[target];
		const release=repaired?row.builds[0]:old.release,archives=release.archives[target];
		if(repaired)
		{
			assert.deepEqual(row.builds.map(v=>v.pass),["first","second"]);assert.deepEqual(managedSignatureFacts(row.builds[0]),managedSignatureFacts(row.builds[1]));assert.equal(row.trials.length,2);
			assert.notEqual(row.trials[0].original,row.trials[1].original);assert.equal(row.trials[0].semantic,row.trials[1].semantic);
			assert.deepEqual([row.tree,release.tree,release.binding,release.model],[old.release.tree??old.release.sourceTree,old.release.tree??old.release.sourceTree,old.release.binding,old.release.model]);
			assert.deepEqual([release.product,release.route,release.cache,release.targets],[product,route,{policy: "off",directory: null},["maven","nuget"]]);
			for(const b of row.builds)for(const v of [b.author,b.output])
			{digest(v);assert.ok(!roots.has(v));roots.add(v);}
		}else
		{
			const key=direct?route:"first-"+route.split("-")[0],u=history.hosted.uploads[key];
			assert.deepEqual(row,{route,release: old.release,group: hash(g),id: u.id??u.upload});
		}
		assert.deepEqual([install.receipt,install.archives],[release.receipt,archives]);assert.deepEqual(Object.keys(install.clients).sort(),profiles);
		for(const p of profiles)
		{
			const c=install.clients[p],oldClient=old.clients[p];assert.equal(c.results.length,2);
			assert.deepEqual(Object.keys(c).sort(),d?["negative","results"]:["results"]);
			if(d)
			{const {lines,source}=oldClient.negative;assert.ok(c.negative.count>=2);
				assert.deepEqual(c.negative,{exit: 1,source,lines,count: c.negative.count});}
			if(repaired)
			{
				const program=row.programs[p];assert.deepEqual([program.checks,program.archive,program.outputs],[oldClient.checks,archives[0].sha256,oldClient.observations.map(v=>[v.original,v.relocated])]);
				if(d)assert.deepEqual([program.original,program.boundary,program.invalid],[...oldClient.observations.map(v=>v.source),oldClient.negative.source]);
			}
			for(const [k,a] of c.results.entries())
			{
				const o=oldClient.observations[k];assert.equal(o.id,k===0?"original":"boundary");
				if(jvm)
				{
					assert.deepEqual([a.source,a.installed,a.relocated,a.image],[o.source,o.original,o.relocated,recursiveJvmRuntimeImage]);
					checkRepairedMavenResolution(artifact,a.resolution,archives[0].sha256,archives[1].sha256);
				}else
				{
					assert.deepEqual([a.caller,a.first,a.relocated,a.sdk,a.image,a.version,a.archive],[o.source,o.original,o.relocated,{allowPrerelease: false,rollForward: "disable",version: "8.0.424"},signatureImage,"8.0.30",archives[0].sha256]);
					const lib="lib/net8.0/"+assembly,rs=a.resolved;assert.match(rs.archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
					assert.deepEqual(rs,{requested: {[name]: "[1.0.0, 1.0.0]"},resolved: name+"/1.0.0",archiveSha512: rs.archiveSha512,compile: lib,runtime: lib,feed: "prepared-only"});
					for(const s of [a.api,a.receipt,a.files,a.host,a.deployed,a.runtime])digest(s);
					const libs=Object.entries(a.native);assert.equal(libs.length,4);
					for(const [path,v] of libs)
					{assert.match(path,/^runtimes\/linux-x64\/native\/lib[a-z0-9_]+\.so$/u);digest(v.sha256);assert.ok(Number.isSafeInteger(v.bytes)&&v.bytes>0);}
					if(!repaired)assert.deepEqual([a.api,a.receipt,a.files,a.runtime,libs.filter(([p])=>p.includes("/libcomponent_")).map(([,v])=>v.sha256)],[pack.api[lib],pack.manifest,pack.fileSet,pack.runtime,[pack.component]]);
					else assert.equal(a.runtime,release.runtime);
				}
			}
		}
	}if(repaired)assert.equal(roots.size,8);
}
/**
 * Match installed signature results across releases and assign their distinct positions.
 *
 * @param suite - Selected application or signature suite.
 * @param group - Managed package family under review.
 * @param history - Original producer records before the repair.
 * @param pair - Paired producer and application records for the original and repaired releases.
 * @param origin - Hosted job and artifact identities required for a repaired release.
 * @param existing - Public positions already verified by other receipts.
 */
export function managedSignaturePositions(suite,group,history,pair,origin,existing)
{
	assert.deepEqual(Object.keys(pair).sort(),["control","repaired"]);
	for(const k of ["control","repaired"])checkManagedSignatureApplication(suite,group,history,k,pair[k],origin);
	for(const [i,a] of pair.control.application.installs.entries())
	{
		const b=pair.repaired.application.installs[i];
		// A different package needs a separately inspected and explained byte difference.
		// Matching behavior by itself is not proof that changed release members are equivalent.
		assert.deepEqual(a.archives,b.archives,"released "+group+" bytes differ for "+suite+" "+a.route);
		for(const p of Object.keys(a.clients))
		{
			const old=a.clients[p],now=b.clients[p];assert.deepEqual(old.negative,now.negative);
			for(const [k,first] of old.results.entries())
			{
				const next=now.results[k],stable=({deployed,...rest})=>{digest(deployed);return rest;}; // temporary application build paths may enter the local .NET output
				assert.deepEqual(group==="jvm"?first:stable(first),group==="jvm"?next:stable(next));
			}
		}
	}
	const shape=suite==="direct-fin"?"fin":suite==="defaults"?"optional-parameter":"dependent";
	const ids=(group==="jvm"?["java","kotlin"]:["dotnet"]).flatMap(p=>["ordinary-source","reviewed-ir"].flatMap(r=>(shape==="fin"?["parameter","result"]:["signature"]).map(s=>[p,shape,r,s].join("/"))));
	for(const id of ids)assert.ok(!existing.has(id),"already counted: "+id);return ids;
}
// Pins are taken only after assemble-managed-signature-installs authenticates the hosted comparison
// against the published log, original archives, and both offline consumers. No GitHub access during replay.
export const managedSignatureInstallPins={
	"direct-fin": {jvm: "6bbc0ef47dbfc674e2f87a50a347986098a2f2867b9a8d18bc594424408345d3",dotnet: "4030a03997b4996ea9652d0caeddfe53819df9752dde36759b5f3eda34de1956"}
	, dependent: {jvm: "a5489c125866a0206e3a41385c323a424d6fe82fca8fc7a44166cafb94065653",dotnet: "1fb1dc90b46508bd056226a36e063726053d6e9ff937b6e8ab196edd030dd554"}
	, defaults: {jvm: "cb67cc871ae087847437c6c0a186f975e2364a9d475a89b215bbc960e509b377",dotnet: "5168d5083852843e21405263c41e5cdce7e9c4af100b30fee9836d72f3649576"}
};
/**
 * Read the managed signature controls and verify the repaired installations.
 *
 * @param bytes - Read the named receipt from the retained evidence.
 * @param existing - Public positions already verified by other receipts.
 */
export async function installedManagedSignatures(bytes,existing)
{
	const ids=[],seen=new Set(existing);
	for(const [suite,groups] of Object.entries(managedSignatureInstallPins))
	{
		const history=await originalManagedControl(suite),before=await bytes("managed-"+suite+"-install-controls.json");
		for(const [group,pin] of Object.entries(groups))
		{
			const raw=await bytes("managed-"+suite+"-"+group+"-installs.json");assert.equal(sha256(raw),pin);
			const r=JSON.parse(raw);assert.deepEqual([r.suite,r.group,r.control],[suite,group,sha256(before)]);
			const control=readManagedSignatureControl(before,suite,group,history),repaired=r.repaired;
			const positions=managedSignaturePositions(suite,group,history,{control,repaired},repaired.producer,seen);
			assert.deepEqual(r.positions,positions);for(const id of positions)
			{ids.push(id);seen.add(id);}
		}
	}
	return ids;
}
