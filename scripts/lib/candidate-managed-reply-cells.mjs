/** @file A returned Lean closure and an application-produced optional Fin reply are different evidence. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {managedCheckedKeys} from "./candidate-managed-checked-cells.mjs";
import {optionRepliesReview,optionReplyContract} from "./candidate-fin-option-replies.mjs";
import {replyHosts,replyPins,managedReplyObserved} from "./candidate-managed-option-fin.mjs";
import {checkManagedPackageTrace} from "./candidate-managed-specialization-replay.mjs";
import {checkComposerInstallations} from "./candidate-composer-package-replay.mjs";

const hash=x=>sha256(canonicalJson(x)),hex=s=>assert.match(s,/^[a-f0-9]{64}$/u);
const keys=(o,ks)=>assert.deepEqual(Object.keys(o).sort(),[...ks].sort());
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],hosts=Object.keys(replyHosts);
const parentHash="a041100461605dec0194a4b02bd1487a12cf7cc206bbdec1a15d9ba526c817e8";
/**
 * Authenticate the original managed callback receipt before inspecting its replies.
 *
 * @param raw - Original receipt bytes.
 */
export function managedReplyParent(raw)
{
	assert.equal(sha256(raw),parentHash);const parent=JSON.parse(raw);
	const cells=new Set(managedCheckedKeys("fin",parent));
	for(const r of routes)for(const h of hosts)assert.ok(cells.has(h+"/fin/"+r+"/callback-parameter"));
	assert.ok(parent.finPositions.positions.includes("callback-result"));return parent;
}

/**
 * Do not register anything until the independent archive replay produces a pinned receipt.
 *
 * @param rawParent - Bytes of the original managed callback receipt.
 * @param r - Recorded package and application evidence for optional bounded callback replies.
 */
export function managedReplyKeys(rawParent,r)
{
	const parent=managedReplyParent(rawParent),{groups,records,contract,hosted}=r;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,hosted.run,hosted.job,hosted.attempt],
		[1,"installed-managed-option-fin",corpusCandidate,"c8fa7493a2de07b7c8973818879258d6974c614a",48348670530,148462781233,1]);
	assert.deepEqual(contract,optionReplyContract(optionRepliesReview()));hex(r.log);
	keys(groups,routes);keys(records,routes);
	keys(hosted.uploads,["control",...passes.flatMap(p=>["ordinary","reviewed"].map(k=>p+"-"+k))]);
	assert.equal(new Set(Object.values(hosted.uploads).map(u=>u.upload)).size,5);
	for(const [k,u] of Object.entries(hosted.uploads))
	{
		assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(k==="control"?16:220)*2**20);
		assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);
	}
	const ids=[],receipts=new Set();
	for(const route of routes)
	{
		const g=groups[route],both=records[route],earlier=parent.trials[0].packs[route==="ordinary-source"?"ordinary":"reviewed"];
		assert.deepEqual([g.route,g.candidate,g.verifier,hash(g.sources)],[route,r.candidate,r.verifier,replyPins.sources]);
		keys(both,passes);keys(g.bounds,hosts);assert.equal(g.trials.length,2);
		assert.deepEqual(both.first.packages,both.second.packages);assert.deepEqual(both.first.trial.release,both.second.trial.release);
		for(const [i,pass] of passes.entries())
		{
			const {packages,trial: t}=both[pass],{release,clients}=t;keys(packages,["maven","nuget","php-native"]);keys(clients,hosts);
			assert.deepEqual([t.route,t.pass,release.sourceTree,release.contract],[route,pass,replyPins.trees[route],contract]);
			assert.notEqual(release.receipt,earlier.receipt);hex(release.receipt);receipts.add(release.receipt);
			const observations={};for(const [h,{ext,target}] of Object.entries(replyHosts))
			{
				const c=clients[h],p=packages[target],src=g.sources["verifier:valid."+ext],bounds=g.sources["verifier:bounds."+ext];
				assert.equal(g.bounds[h],bounds);assert.deepEqual(c.observations.map(o=>o.source),[src,bounds]);observations[h]=managedReplyObserved(h,c);
				assert.ok(!earlier.packs[target].artifacts.some(a=>a.sha256===c.archive));
				if(h==="php-native")checkComposerInstallations(c,p,g.tools);
				else checkManagedPackageTrace(h,c,p,"org/leanbridge/finreplies/1.0.0/finreplies-1.0.0.jar",[src,bounds]);
				if(pass==="second")ids.push(h+"/fin/"+route+"/callback-result");
			}
			assert.deepEqual(g.trials[i],{original: hash(t),semantic: hash({release,observations})});
		}
		assert.equal(g.trials[0].semantic,g.trials[1].semantic);assert.notEqual(g.trials[0].original,g.trials[1].original);
	}
	assert.equal(receipts.size,2);assert.equal(new Set(ids).size,8);
	assert.equal(r.comparison,hash(Object.fromEntries(routes.map(k=>[k,hash(groups[k])]))));return ids;
}

/**
 * Register verified positions for optional bounded callback replies.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addManagedReplyCells(exact,ledger,read)
{
	const pin=ledger.managedOptionFin;if(!pin)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(pin.parent,parentHash);assert.equal(ledger.managedCallbackFin.sha256,parentHash);
	const name="managed-option-fin",raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
	assert.equal(pin.sha256,"03f00d3da66e4562d12e07af33f607effce1ec0554b93fcc7cb55bdc67669071");assert.equal(sha256(raw),pin.sha256);
	assert.deepEqual([pin.hosted,pin.log,pin.comparison,pin.voComment],[r.hosted,r.log,r.comparison,6323]);
	assert.deepEqual(pin.verification,{run: 48351993799,job: 148474784840,artifact: 16307648138});
	const ks=managedReplyKeys(read("managed-callback-fin"),r);for(const k of ks)assert.ok(!exact.has(k),k);
	for(const k of ks)exact.set(k,{evidence: name,voComment: pin.voComment});return ks.length;
}
