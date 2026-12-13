/** Validate the installed, host-produced optional Fin result; an invalid reply must suppress Lean's continuation. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedReplyObserved,replyHosts,replyOutputs,replyTargets} from "./candidate-managed-option-fin.mjs";
import {checkReplyInputs,checkReplyTrial} from "./repaired-managed-option-fin.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {signatureImage} from "./repaired-signature-applications.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],hash=v=>sha256(canonicalJson(v));
const hosts={dotnet:["dotnet"],jvm:["java","kotlin"],"php-native":["php-native"]};
const digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export const optionReplyVerifier="041cba8750110aabe962a796a8d433f6170bb814";
export function checkOptionProducer(old,p){
	if(p.candidate!==workshopPackageProduct){assert.deepEqual(p,old);return;}
	assert.deepEqual([p.schemaVersion,p.scope,p.verifier,p.hosted.attempt,p.contract],[1,"repaired-installed-managed-option-fin",optionReplyVerifier,1,old.contract]);
	assert.deepEqual(Object.keys(p.groups).sort(),routes);assert.deepEqual(Object.keys(p.records).sort(),routes);
	assert.deepEqual(Object.keys(p.hosted.uploads).sort(),Object.keys(old.hosted.uploads).sort());
	assert.notEqual(p.hosted.run,old.hosted.run);assert.notEqual(p.hosted.job,old.hosted.job);
	const seen=new Set();for(const route of routes){
		const g=p.groups[route];checkReplyInputs(old,g.sources);
		assert.deepEqual([g.candidate,g.verifier,g.route,g.bounds,g.tools],[p.candidate,p.verifier,route,old.groups[route].bounds,old.groups[route].tools]);
		assert.equal(g.trials.length,2);
		for(const [i,pass] of passes.entries()){
			const {trial,packages}=p.records[route][pass];checkReplyTrial(old,route,pass,trial,packages.nuget.runtime,seen);
			assert.deepEqual(packages,old.records[route][pass].packages);
			const observations=Object.fromEntries(Object.entries(trial.clients).map(([h,c])=>[h,managedReplyObserved(h,c)]));
			assert.deepEqual(g.trials[i],{original:hash(trial),semantic:hash({release:trial.release,observations})});
		}
		assert.notEqual(g.trials[0].original,g.trials[1].original);assert.equal(g.trials[0].semantic,g.trials[1].semantic);
	}
	assert.equal(seen.size,8);assert.equal(p.comparison,hash(Object.fromEntries(routes.map(r=>[r,hash(p.groups[r])]))));
}
export function checkStockOptionReplyInstalls(p,r,group){
	assert.ok(Object.hasOwn(hosts,group));
	assert.deepEqual([r.scope,r.group,r.product,r.producer,r.hosted],["independent-installed-optional-fin-replies",group,p.candidate,hash(p),p.hosted]);
	assert.deepEqual(r.rows.map(row=>[row.route,row.host]),routes.flatMap(route=>hosts[group].map(h=>[route,h])));
	for(const {route,host,artifacts,receipt,results} of r.rows){
		const {trial,packages}=p.records[route].first,target=replyHosts[host].target,pack=packages[target],client=trial.clients[host],tools=p.groups[route].tools;
		assert.deepEqual([receipt,artifacts],[trial.release.receipt,trial.release.archives[target]]);
		assert.deepEqual(results.map(v=>v.kind),["valid","bounds"]);managedReplyObserved(host,client);
		for(const [i,{caller,trace:t}] of results.entries()){
			assert.equal(caller,client.observations[i].source);const expected=replyOutputs[i];
			if(group==="jvm"){
				assert.deepEqual([t.source,t.image,t.installed,t.relocated],[caller,recursiveJvmRuntimeImage,expected,expected]);
				checkRepairedMavenResolution("finreplies",t.resolution,artifacts[0].sha256,artifacts[1].sha256);
			}else if(group==="php-native"){
				const name=replyTargets[target].name,component=Object.entries(pack.libs).filter(([n])=>/^native\/linux-x64\/libcomponent_[a-f0-9]+\.so$/u.test(n));
				assert.equal(component.length,1);const call={stdout:expected,api:pack.api,component:component[0][1].sha256},modes={weak:call,strict:call};
				assert.deepEqual(t,{php:tools.version,phpSha256:tools.php,composerSha256:tools.composer,direct:{[name]:"1.0.0"},resolved:{[name]:"1.0.0","brick/math":"1.0.0"},
					observations:{installed:modes,relocated:modes}});
			}else{
				const name=replyTargets.nuget.name,lib="lib/net8.0/"+name+".dll",res=t.resolved,php=packages["php-native"];
				assert.match(res.archiveSha512,/^[a-zA-Z0-9+/]{86}==$/u);
				assert.deepEqual(res,{requested:{[name]:"[1.0.0, 1.0.0]"},resolved:name+"/1.0.0",compile:lib,runtime:lib,feed:"prepared-only",archiveSha512:res.archiveSha512});
				assert.deepEqual([t.archive,t.caller,t.api,t.receipt,t.files,t.runtime],[artifacts[0].sha256,caller,pack.api[lib],pack.manifest,pack.fileSet,pack.runtime]);
				const native=Object.fromEntries(Object.entries(php.libs).map(([n,v])=>[n.replace("native/linux-x64/","runtimes/linux-x64/native/"),v]));
				assert.deepEqual(t.native,native);assert.equal(t.sdk.version,tools.dotnet);
				assert.deepEqual([t.sdk,t.version,t.image,t.first,t.relocated],[{version:"8.0.424",rollForward:"disable",allowPrerelease:false},"8.0.30",signatureImage,expected,expected]);
				digest(t.host);digest(t.deployed);
			}
		}
		if(group==="dotnet"){
			const [a,b]=results.map(v=>v.trace);assert.notEqual(a.deployed,b.deployed);assert.deepEqual(a.resolved,b.resolved);assert.equal(a.host,b.host);
		}
	}
	return r.rows.map(({host,route})=>[host,"fin",route,"callback-result"].join("/"));
}
