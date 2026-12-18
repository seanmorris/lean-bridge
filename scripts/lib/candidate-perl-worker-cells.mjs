/** @file Qualify observable worker positions only; the independent peer and ABI repetitions add no cells. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {perlWorkerLane,primaryRoutes,workerRoutes} from "./candidate-perl-worker-replay.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkPerlWorkerOutput} from "./candidate-perl-worker-contract.mjs";
const hash=x=>sha256(canonicalJson(x)),hex=x=>assert.match(x,/^[a-f0-9]{64}$/u),passes=["first","second"];
const keys=(o,k)=>assert.deepEqual(Object.keys(o).sort(),[...k].sort());
const stamps=(x,ks)=>ks.forEach(k=>hex(x[k]));
/**
 * Validate the installed evidence for Perl worker object and effect positions.
 *
 * @param r - Recorded package and application evidence for Perl worker object and effect positions.
 */
export function perlWorkerKeys(r)
{
	const h=r.hosted;
	assert.deepEqual([r.scope,r.schemaVersion,r.candidate,r.verifier,h.run,h.job,h.attempt],["installed-cpan-workers",1,corpusCandidate,perlWorkerLane.verifier,perlWorkerLane.run,perlWorkerLane.job,1]);
	assert.deepEqual([hash(r.inputs),r.dependencySet],["c4b3f007a9a69bf78164397023706470a16b08fc9f7e0e1df37d4912b6ec06ca","3e04805a43db0ef7b7aa57ec85e1057e84face379a990b578d7068010a2a4ffa"]);stamps(r,["comparison","log"]);
	keys(h.uploads,["control",...passes.flatMap(p=>workerRoutes.map(route=>p+"-"+route))]);
	assert.equal(new Set(Object.values(h.uploads).map(v=>v.upload)).size,7);
	for(const [k,u] of Object.entries(h.uploads))
	{assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(k==="control"?16:220)*2**20);assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);}
	keys(r.tools,perlProofConfigs);assert.equal(new Set(Object.values(r.tools).map(v=>v.binary)).size,4);
	for(const t of Object.values(r.tools))
	{hex(t.binary);keys(t.modules,["Future.pm","IO/Async/Loop.pm","IO/Async/Loop/Poll.pm","Struct/Dumb.pm"]);Object.values(t.modules).forEach(hex);assert.deepEqual(t.modules,r.tools[perlProofConfigs[0]].modules);}
	keys(r.packages,workerRoutes);const packs=r.packages;checkPerlWorkerOutput(r.observation);
	for(const route of workerRoutes)
	{
		const p=packs[route],peer=route==="peer",ns=peer?"PeerJobs":"Jobs";stamps(p,["receipt","tree","review","elaboration"]);
		assert.deepEqual(p.packs.runtime,packs.ordinary.packs.runtime);assert.deepEqual(p.ledger,packs.ordinary.ledger);
		for(const [role,expected] of [["runtime","Runtime"],["component",peer?"Peer":"Workshop"]])
		{
			const a=p.packs[role];assert.equal(a.module,"LeanBridge::"+expected);assert.equal(a.name,"LeanBridge-"+expected);stamps(a,["manifest","files","archive","native","runtime"]);
			assert.equal(a.artifact.path,"archives/"+a.name+"-"+a.version+".tar.gz");assert.equal(a.archive,a.artifact.sha256);assert.ok(a.artifact.bytes>0);assert.equal(a.variants.length,4);
			const config=v=>[v.abi.api_version,v.abi.useithreads].join(":");assert.deepEqual(a.variants.map(config).sort(),["36:","36:define","38:","38:define"]);a.variants.forEach(v=>hex(v.sha256));
		}
		keys(p.sites,["Workshop.read",...["relay","refuse","outcome","boxes","ioBoxes"].map(n=>ns+"."+n)]);
		for(const [name,mode,effect] of [["Workshop.read","value","IO"],[ns+".relay","promise","BaseIO"],[ns+".refuse","promise","EIO"],[ns+".outcome","promise","pure"],[ns+".boxes","async-iterator","BaseIO"],[ns+".ioBoxes","async-iterator","BaseIO"]])
		{
			const s=p.sites[name];assert.deepEqual([s.mode,s.effect],[mode,effect]);if(name.endsWith(".refuse"))assert.deepEqual(s.errors,["error:EIO."+name]);
			if(mode==="async-iterator")
			{const io=name.endsWith(".ioBoxes");assert.deepEqual(s.protocol,{open: name,next: ns+(io?".ioNext":".next"),close: ns+(io?".ioClose":".close")});}
		}
	}
	for(const f of ["tree","elaboration","receipt"])assert.equal(new Set(workerRoutes.map(r=>packs[r][f])).size,3);
	assert.equal(new Set(workerRoutes.map(r=>packs[r].packs.component.archive)).size,3);
	assert.equal(packs.ordinary.review,packs.reviewed.review);assert.notEqual(packs.ordinary.review,packs.peer.review);
	assert.deepEqual(r.builds.map(t=>t.pass),passes);for(const t of r.builds)
	{assert.equal(t.facts,hash(packs));hex(t.installs);}
	const locs=passes.flatMap(p=>primaryRoutes.flatMap(rt=>perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[p,rt,c,m].join("/")))));
	assert.deepEqual(r.installs.map(x=>x.loc),locs);
	for(const x of r.installs)
	{
		const [,route,c,mode]=x.loc.split("/");assert.equal(x.interpreter,r.tools[c].binary);stamps(x,["files","original","traces"]);assert.equal(x.observation,hash(r.observation));
		keys(x.evidence,["Runtime","Workshop","Peer"]);
		for(const [role,p] of [["Runtime",packs[route].packs.runtime],["Workshop",packs[route].packs.component],["Peer",packs.peer.packs.component]])
		{
			const e=x.evidence[role];assert.equal(e.archive,p.archive);stamps(e,["receipt","trace","xs"]);
			assert.equal(e.operation,mode==="build-xs"?"generated-xs-only":"prebuilt-xs");
			if(mode==="prebuilt-only")assert.equal(e.xs,p.variants.find(v=>v.abi.api_version===c.split(".")[1]&&v.abi.useithreads===(c.endsWith("-threaded")?"define":"")).sha256);
		}
	}
	return ["ordinary-source","reviewed-ir"].flatMap(route=>[
		...["parameter","result","callback-parameter","callback-result"].map(pos=>"perl/host-object/"+route+"/"+pos)
		, ...["io","eio","declared-error","task","cancellation","async-iterator"].map(s=>"perl/"+s+"/"+route+"/signature")]);
}
/**
 * Register verified positions for Perl worker object and effect positions.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPerlWorkerCells(exact,ledger,read)
{
	const p=ledger.perlWorkers;if(!p)return 0;const name="perl-workers",b=read(name),r=JSON.parse(b);assert.equal(ledger.candidate,corpusCandidate);assert.equal(b.toString(),canonicalJson(r));
	assert.equal(p.sha256,"9a3c7a673d9ad72b1eef3e1cf76a8be566f981d74d7b0124997f6c085ecffd6e");assert.equal(sha256(b),p.sha256);
	assert.deepEqual([p.voComment,p.hosted,p.comparison,p.log],[6301,r.hosted,r.comparison,r.log]);
	const ks=perlWorkerKeys(r);for(const k of ks)assert.ok(!exact.has(k),k);for(const k of ks)exact.set(k,{evidence: name,voComment: p.voComment});return ks.length;
}
