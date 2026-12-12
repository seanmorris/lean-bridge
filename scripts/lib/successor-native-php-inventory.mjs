/** @file Count unique installed PHP positions across the six original Composer suites. */
import assert from "node:assert/strict";
import {primitiveFields} from "../../tests/helpers/record-fixture.mjs";
import {expectedCallableScopes} from "./candidate-callable-join.mjs";
import {directIdentityPositions} from "./candidate-callable-identity.mjs";
import {payloadFields} from "./candidate-structured-payload-fields.mjs";
import {nativePhpCorpusLane} from "./successor-native-php-corpus.mjs";

export const composerUploads={callables: 16601404289,compounds: 16601632746,"structured-callables": 16601553012,collections: 16601354315,aliases: 16601637724,variants: 16601523262};
const paths=["ordinary-source","reviewed-ir"],hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);

/**
 * Require the complete terminal job, independent installations for each author
 * route, and exact membership of the positions supported by that suite's calls.
 *
 * @param suites - Succinct independent replays keyed by original suite.
 */
export function nativePhpInventory(suites)
{
	assert.deepEqual(Object.keys(suites).sort(),Object.keys(composerUploads).sort());
	const all=new Set(),logs=new Set(),runtime=new Set();
	for(const [slug,upload] of Object.entries(composerUploads))
	{
		const s=suites[slug],suite="php-"+slug,lane=nativePhpCorpusLane(suite,48936612221,150511335068),claims=new Set();
		assert.deepEqual([s.schemaVersion,s.suite,s.scope,s.candidate,s.verifier,s.run,s.job],[1,suite,lane.scope,lane.artifactProduct,lane.verifier,lane.run,lane.job]);
		assert.deepEqual([s.hosted.upload,s.hosted.attempt,s.hosted.conclusion],[upload,1,"success"]);
		assert.match(s.hosted.digest,/^sha256:[0-9a-f]{64}$/u);assert.ok(s.hosted.bytes>0&&s.hosted.bytes<=lane.maxMiB*2**20);
		for(const k of ["source","test","comparison","log"])hex(s[k]);logs.add(s.log);
		assert.deepEqual(Object.keys(s.originals).sort(),["first","second"]);
		for(const o of Object.values(s.originals))
		{hex(o.tap);hex(o.report);}
		assert.deepEqual(Object.keys(s.installs).sort(),paths);assert.deepEqual(s.rows.map(r=>r.path),paths);
		assert.notEqual(s.rows[0].archive.sha256,s.rows[1].archive.sha256);assert.notEqual(s.rows[0].receipt,s.rows[1].receipt);
		for(const row of s.rows)
		{
			const name="lean-bridge-"+(slug==="structured-callables"?"structured":slug)+"/api",g=s.installs[row.path],add=(shape,p)=>claims.add(["php-native",shape,row.path,p].join("/"));
			assert.deepEqual(g.direct,{[name]: "1.0.0"});assert.deepEqual(g.resolved,{[name]: "1.0.0","brick/math": "1.0.0"});
			assert.equal(g.archive,row.archive.sha256);hex(g.archive);hex(g.runtime);runtime.add(g.runtime);assert.match(g.dist,/^[0-9a-f]{40}$/u);
			for(const mode of ["weak","strict"])
			{assert.ok(row.facts.counts[mode]>0);hex(row.facts.sources[mode]);}
			assert.notEqual(row.facts.sources.weak,row.facts.sources.strict);
			if(slug==="collections")
			{
				assert.deepEqual(row.facts.fields,[...Object.values(primitiveFields),"array","record"]);
				for(const f of row.facts.fields)add(f,"field");
				add("bool","result");for(const f of ["record","array"])for(const p of ["parameter","result"])add(f,p);
			}
			else if(slug==="aliases"||slug==="variants")
			{
				const members=slug==="aliases"?[["alias","count"]]:[["variant","current"],["list","events"]];
				assert.deepEqual(row.facts.members.map(f=>[f.shape,f.member,f.position]),members.map(([f,m])=>[f,m,"field"]));
				for(const [f] of members)add(f,"field");
			}
			else
			{
				for(const [shape,positions] of expectedCallableScopes(true)[slug])for(const p of positions)add(shape,p);
				if(slug==="callables")for(const [f,v] of Object.entries(directIdentityPositions))add(f,v.position);
				if(slug==="structured-callables")for(const {shape} of payloadFields)add(shape,"field");
			}
		}
		assert.deepEqual(s.positions,[...claims].sort());for(const id of claims)all.add(id);
	}
	assert.equal(logs.size,1);assert.equal(runtime.size,1);return [...all].sort();
}
