/** @file Preserve earlier native-oracle witnesses when a Ruby suite repeats a position. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { joinCallableCorpus } from "./candidate-callable-join.mjs";
import { rubyFixtures } from "./candidate-ruby-corpus.mjs";

/**
 * Validate all overlaps before adding anything. Only an independently accepted
 * native-oracle witness may already occupy a position in this particular batch.
 *
 * @param exact - Previously accepted positions.
 * @param batch - Verified and internally deduplicated Ruby positions.
 */
export function mergeRubyPositions(exact,batch)
{
	const additions=[];
	for(const [id,obs] of batch)
	{
		assert.ok(id.startsWith("ruby/") && obs.evidence.startsWith("rubygems-"));
		if(!exact.has(id)) additions.push([id,obs]);
		else assert.equal(exact.get(id).evidence,"native-oracle-corpus","Unexpected overlap: "+id);
	}
	for(const [id,value] of additions) exact.set(id,value);
	return {previous: batch.size-additions.length,added: additions.length};
}

/**
 * Join the independently verified accepted receipt, not a green job or a map
 * calculated from test sources. Publication of a ledger pin is a separate step.
 *
 * @param exact - Accepted cells, including the earlier Ruby native oracle.
 * @param ledger - Candidate ledger with the accepted hosted ZIP and receipt pins.
 * @param read - Reader for retained compact receipts.
 */
export function addRubyCells(exact,ledger,read)
{
	const pin=ledger.rubyCorpus,bytes=read("rubygems-corpus"); assert.equal(sha256(bytes),pin.sha256);
	const r=JSON.parse(bytes),h=r.hosted; assert.equal(r.candidate,ledger.candidate);
	assert.equal(r.scope,"direct-rubygems-corpus"); assert.deepEqual(r.failures,[]);
	assert.match(r.verifier,/^[0-9a-f]{40}$/u); assert.deepEqual([r.verifier,h.runId,h.job.id],[pin.verifier,pin.run,pin.job]);
	assert.equal(h.workflow,".github/workflows/candidate-native-delivery.yml"); assert.equal(h.event,"create");
	assert.equal(h.job.name,"Installed Ruby primitive callbacks, structured callbacks and compounds");
	assert.equal(h.artifact.name,"candidate-ruby-corpus-"+r.candidate+"-"+r.verifier);
	assert.deepEqual([h.artifact.id,h.artifact.apiDigest],[pin.upload,pin.digest]);
	assert.equal(h.artifact.apiDigest,"sha256:"+h.artifact.sha256);
	assert.equal(r.ruby.version,"ruby 3.3.12 (2026-07-16 revision 0581089df9) [x86_64-linux]");
	const batch=new Map(); joinCallableCorpus(batch,r,{
		profile: "ruby", prefix: "rubygems", voComment: pin.voComment
		, unitCompared: true
		, validate: (row,fixture)=>{
			const name=rubyFixtures[fixture][1],facts=row.facts;
			assert.equal(row.archive.path,"archives/"+name+"-1.0.0-x86_64-linux.gem");
			for(const digest of [row.inner,row.archive.sha256,facts.caller,r.ruby.interpreter.sha256,r.ruby.gems.sha256]) assert.match(digest,/^[0-9a-f]{64}$/u);
			if(fixture==="callables")
			{
				const x=facts.relocation; assert.equal(x.receiptSha256,row.inner); assert.equal(x.archive,row.archive.sha256);
				assert.equal(x.interpreterSha256,r.ruby.interpreter.sha256); assert.equal(x.caller,facts.caller);
				assert.deepEqual(x.runs,[false,true].map(relocated=>({relocated,stdout: "callable-ruby-ok:"+facts.checks+"\n"})));
			}
			else
			{
				assert.equal(facts.interpreter,r.ruby.interpreter.sha256);
				if(fixture==="structured-callables") assert.ok(facts.documentation.executed && facts.public.rejected>=300 && facts.faults.faults>0);
				else assert.ok(facts.faults.checks>100);
			}
			assert.ok(facts.checks>10000);
		}
	});
	assert.equal(batch.size,220); return mergeRubyPositions(exact,batch);
}
