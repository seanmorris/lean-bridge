/** Don't count a public Perl position until both independent producers and an offline named install agree. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {ownedCheckedRecordHostedRoutes as routes} from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {nativePerlNewPositions} from "./candidate-native-perl-pair-cells.mjs";
import {compareNativePerlRoute} from "./candidate-native-perl-build-pair.mjs";
import {perlCandidateChecks} from "./native-perl-candidate.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {checkPerlOwnerBuild} from "./repaired-perl-owned-records.mjs";
import {checkPerlOwnerInstalls} from "./repaired-perl-owned-installs.mjs";

const hash=x=>sha256(canonicalJson(x)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export const perlOwnerControlPin={run:48214588770,job:147999065174,upload:16243544651,digest:"sha256:e034675ba443dfbb84ab39d87d130e80543d88805a01303605ccded35d5710c2",log:"de6fb6d72400a00018ef912e1310482956655fac9fc0a50acb24a23b4662f278"};
const verifier="a85308b1d966261004fea0ede8efbef6db8c305d",preflight="6b79734bce5fb5236a775eb01f48c2ac23278514977ab0405ac5f066d678ec3e";
/** Check pin provenance, all distinct author/compile roots, and both modes on each ABI. */
export function qualifyPerlOwnerInstalls(reference,controls,trials,installs,pins,existing){
	assert.deepEqual([reference.sites.candidate,reference.sites.profile],[corpusCandidate,"perl"]);
	checkPerlOwnerInstalls(controls,reference.sites,corpusCandidate,perlOwnerControlPin);
	assert.equal(trials.length,2);assert.equal(pins.length,2);const roots=new Set();
	for(const [i,trial] of trials.entries()){
		const {hosted,comparison,...c}=trial,pass=i===0?"first":"second",pin=pins[i];
		assert.equal(hash(c),comparison);assert.deepEqual(hosted,pin);
		assert.deepEqual([c.schemaVersion,c.product,c.verifier,c.pass,hosted.attempt,hosted.conclusion],[1,product,verifier,pass,1,"success"]);
		assert.equal(hash({inputs:c.inputs,authors:c.authors}),preflight);
		assert.deepEqual([c.sites.candidate,c.sites.profile,c.sites.report,c.producer.producerCommit,c.producer.lane,c.producer.tests],[product,"perl",c.producer.reportSha256,product,"perl",6]);
		digest(c.producer.reportSha256);digest(c.producer.acceptanceLogSha256);
		for(const list of [c.captures,c.producer.routes,c.sites.rows])assert.deepEqual(list.map(r=>r.route),routes);
		for(const [j,site] of c.sites.rows.entries()){
			const s=installs.routes[j].source,p=c.producer.routes[j],b=c.captures[j],packages=s.packages;
			assert.equal(s.route,site.route);assert.deepEqual([p.archives,p.archiveBytes,p.receiptSha256,p.path],[2,packages.reduce((n,v)=>n+v.artifacts[0].bytes,0),site.receipt,"evidence/"+s.route+"/handoff"]);
			assert.deepEqual(p.packages,packages.map(({ecosystem,name,target,version})=>({ecosystem,name,target,version})));
			assert.deepEqual(perlCandidateChecks(p),Object.fromEntries(Object.entries(site.clients.perl.matrix).map(([k,count])=>[k.replace("/","/bin/perl/"),count])));
			checkPerlOwnerBuild(b,site,reference.sites.rows[j],packages.map(v=>v.artifacts[0]),roots);
			assert.deepEqual(c.authors[b.route],{tree:b.tree,config:b.config,review:b.review});
			assert.deepEqual([controls.routes[j].source.caller,controls.routes[j].source.observations],[s.caller,s.observations]);
		}
	}
	assert.equal(roots.size,16);
	const [a,b]=trials;for(const k of ["run","job","upload","log","digest"])assert.notEqual(a.hosted[k],b.hosted[k],k);
	for(const [i,row] of a.sites.rows.entries()){
		compareNativePerlRoute("perl",row,b.sites.rows[i]);assert.deepEqual(a.producer.routes[i],b.producer.routes[i]);
		const stable=({author,output,...v})=>v;assert.deepEqual(stable(a.captures[i]),stable(b.captures[i]));
	}
	const {run,job,upload,digest:archive,log}=pins[0];checkPerlOwnerInstalls(installs,a.sites,product,{run,job,upload,digest:archive,log});
	const ids=nativePerlNewPositions("perl");
	const corroborated=["ordinary-source","reviewed-ir"].flatMap(path=>["parameter","result"].map(p=>"perl/resource/"+path+"/"+p));
	assert.deepEqual(ids.filter(k=>existing.has(k)).sort(),corroborated.sort());
	return ids.filter(k=>!existing.has(k));
}
