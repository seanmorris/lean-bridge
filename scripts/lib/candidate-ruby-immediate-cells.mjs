/** @file Count each author route once: reopening a second gem or pulling another item is not a new signature. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsRoutes,dialsOrdinaryRubyTree,checkDialsProtocols} from "./candidate-dials.mjs";
import {checkDialsInstall,rubyDialsProducer} from "./candidate-dials-replay.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
const hash=x=>sha256(canonicalJson(x)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),keys=(o,w)=>assert.deepEqual(Object.keys(o).sort(),[...w].sort());
const trees=[dialsOrdinaryRubyTree,"40ff07e33b10a3f3f1f6d810fc1c4584cdef939cde22f86aa23b6ad30f067812"];
const api="b26cf57c3b128a499fc8fa091faa4f62a968110882f133f861ad06e1609ca40e";
/**
 * Validate the installed evidence for Ruby synchronous iterators.
 *
 * @param r - Recorded package and application evidence for Ruby synchronous iterators.
 */
export function rubyImmediateKeys(r)
{
	const {run,job,verifier}=rubyDialsProducer,{hosted}=r,groups={},artifacts=new Set(),receipts=new Set();
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,hosted.run,hosted.job,hosted.attempt],[1,"installed-ruby-synchronous-iterator",corpusCandidate,verifier,run,job,1]);
	hex(r.log);for(const obj of [r.routes,r.reinstalled,hosted.uploads])keys(obj,dialsRoutes);
	const original=sha256(readFileSync(new URL("../../tests/fixtures/native-immediate-cursor/consumer.rb",import.meta.url)));
	const boundary=sha256(readFileSync(new URL("../../tests/fixtures/candidate-ruby-immediate/observations.rb",import.meta.url)));
	for(const [i,route] of dialsRoutes.entries())
	{
		const {group: g,trials}=r.routes[route],a=hosted.uploads[route];assert.equal(a.id,[16311692037,16312132076][i]);assert.ok(a.bytes>0&&a.bytes<=192*2**20);assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.equal(hash(g.sources),"7df7364557063066922db1fac28813f4d93c15082a4e438da5b51638f21dfa28");assert.equal(g.sources["tests/fixtures/native-immediate-cursor/consumer.rb"],original);assert.equal(g.sources["verifier:observations.rb"],boundary);
		const pair=[];assert.equal(trials.length,2);
		for(const [j,t] of trials.entries())
		{
			const s=t.semantic,p=s.package,install=s.install;assert.deepEqual([t.route,t.pass,t.candidate,t.verifier,t.sources],[route,["first","second"][j],corpusCandidate,verifier,g.sources]);
			assert.deepEqual([s.tree,s.ir],[trees[i],api]);checkDialsProtocols(s.sites);hex(s.elaboration);hex(s.receipt);receipts.add(s.receipt);
			assert.deepEqual([p.target,p.ecosystem,p.profile,p.role,p.name,p.version,p.requires,p.runtimeDelivery,p.artifacts.length],["rubygems","rubygems","native-ruby-io-v1","component","dials","1.0.0",[],"embedded",1]);
			const [gem]=p.artifacts;assert.equal(gem.path,"archives/dials-1.0.0-x86_64-linux.gem");assert.ok(gem.bytes>0);hex(gem.sha256);artifacts.add(gem.sha256);
			for(const v of [install.embeddedReceipt,p.runtimeIdentity,install.publicApi])hex(v);
			const expected={gem: gem.sha256,embeddedReceipt: install.embeddedReceipt,runtimeIdentity: p.runtimeIdentity,publicApi: install.publicApi,original,boundary};
			checkDialsInstall(install,expected);checkDialsInstall(r.reinstalled[route],expected);
			pair.push({original: hash(t),semantic: hash(s)});
		}
		assert.equal(pair[0].semantic,pair[1].semantic);assert.notEqual(pair[0].original,pair[1].original);
		assert.deepEqual(g,{route,candidate: corpusCandidate,verifier,sources: g.sources,trials: pair});groups[route]=hash(g);
	}
	assert.equal(artifacts.size,2);assert.equal(receipts.size,2);assert.equal(r.comparison,hash(groups));
	return dialsRoutes.map(route=>"ruby/iterator/"+route+"/signature");
}
/**
 * Register verified positions for Ruby synchronous iterators.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addRubyImmediateCells(exact,ledger,read)
{
	if(!ledger.rubyImmediate)return 0;
	assert.deepEqual(ledger.rubyImmediate.verification,{run: 48359374591,job: 148501354596,artifact: 16312302362});
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {immediate: ["rubyImmediate","03cbe5366b7de26d67cfe95b40eec76b8c4efb3e44d3bff7506bb0a10db11399"]},prefix: "ruby-",keys: rubyImmediateKeys});
}
