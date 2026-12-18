/** @file Compare independent by-name RubyGems installs without requiring identical locally built MRI executables. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {rubyFixtures} from "./candidate-ruby-corpus.mjs";

const digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Check the package selected by stock RubyGems, all consumer inputs, relocation and observed outcomes.
 * The locally generated gemspec can differ between RubyGems versions, but the payload cannot.
 *
 * @param suite - Selected original package.
 * @param row - Authenticated facts from both original clean builds.
 * @param hosted - Original first-attempt named install.
 * @param local - Independent reinstall from the same archived gem.
 * @param interpreter - MRI binary verified against the original hosted job.
 */
export function compareRubyInstalls(suite,row,hosted,local,interpreter)
{
	const [,name]=rubyFixtures[suite],file=basename(row.archive.path),full=file.slice(0,-4),sha=row.archive.sha256;
	assert.equal(file,name+"-1.0.0-x86_64-linux.gem");
	const structured=suite==="structured-callables",compound=suite==="compounds";
	const sources=structured?{...row.facts.sourceHashes,"documented.rb": row.facts.documentation.sourceSha256}:{"ruby.rb": row.facts.caller,...compound?{"ruby-faults.rb": row.facts.probe}:{}};
	const summarize=t=>{
		const {toolVersion,...resolution}=t.resolution;assert.match(toolVersion,/^\d+(?:\.\d+)+$/u);assert.deepEqual(resolution,{
			requested: [name+"=1.0.0"]
			, selected: name,version: "1.0.0",file,archive: sha,manager: "gem"
			, stdout: "Successfully installed "+full+"\n1 gem installed\n"
			, specs: [full+".gemspec"]
		});
		assert.deepEqual([t.archive,t.inner,t.sources],[sha,row.inner,sources]);for(const h of Object.values(t.sources))digest(h);
		const {interpreterSha256,environmentSha256,gemspecSha256,...payload}=t.closure;[interpreterSha256,environmentSha256,gemspecSha256,payload.packageFileSetSha256].forEach(digest);
		assert.deepEqual(payload,{receiptSha256: row.inner,packageFileSetSha256: payload.packageFileSetSha256});
		assert.deepEqual(t.observations.map(o=>o.relocated),[false,true]);
		for(const o of t.observations)
		{
			const pub=structured?row.facts.public:compound?{checks: row.facts.checks,libraries: o.public.libraries}:{checks: row.facts.checks};
			if(compound)
			{
				const names=Object.keys(pub.libraries);assert.ok(names.length>=3&&names.every(n=>n.endsWith(".so")));
				Object.values(pub.libraries).forEach(digest);
			}
			assert.deepEqual(o,{relocated: o.relocated,public: pub,...structured||compound?{faults: row.facts.faults}:{},...structured?{documented: true}:{}});
		}
		assert.deepEqual(t.observations[1],{...t.observations[0],relocated: true});
		return {payload,resolution,observations: t.observations};
	};
	digest(interpreter);assert.equal(hosted.closure.interpreterSha256,interpreter);
	assert.deepEqual(summarize(hosted),summarize(local));
	if(hosted.resolution.toolVersion===local.resolution.toolVersion)
		for(const k of ["gemspecSha256","environmentSha256"])assert.equal(hosted.closure[k],local.closure[k],k);
}
