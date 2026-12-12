/** @file Attribute only the public Perl calls made by all 32 stock installs of the exact suite. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {primitiveFields} from "../../tests/helpers/record-fixture.mjs";
import {expectedCallableScopes} from "./candidate-callable-join.mjs";
import {optionFieldSite} from "./candidate-perl-option-field.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {successorPerlCorpusLane} from "./successor-perl-corpus.mjs";

export const perlCorpusReceipts={
	"perl-callables": ["f5ddc0565d7e56a8e5b195db4076deefa10b86cc40c8e5bdc30b47587dee74dd",16600422282,"c8b589757f0bb6177369dfe7c11fc619504ce33138ecc19118063190daf83739"]
	, "perl-collections": ["a211ef368552b1cce44d0cf634943bd3a5c15710ed7ad96a267b051231e23bf5",16600467263,"5e92ead9cfa0ef6c52d034d51530b24dae36114348dbfe9a484ac4a5dd352bbc"]
	, "perl-structured-callables": ["3a1d53fbd4d38f03d27b2b07fb89f05c2c0949dd861235ceae4b07451347fb9f",16600557033,"710539307157c415eb334245fc14a3b59ba874c3654300156093007f4cd7a549"]
};
const paths=["ordinary-source","reviewed-ir"],passes=["first","second"],hash=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * The original archive checker authenticates each cpanm request, both resulting distributions,
 * tied XS logs and relocated positive and negative calls. Refuse missing or unrelated witnesses.
 *
 * @param suite - Exact original suite.
 * @param r - Compact receipt replayed from the Actions upload.
 */
export function perlCorpusObservations(suite,r)
{
	const lane=successorPerlCorpusLane(suite,48931496963,150494614176),[,upload,zip]=perlCorpusReceipts[suite];
	assert.deepEqual([r.schemaVersion,r.scope,r.suite,r.candidate,r.verifier],[1,lane.scope,suite,lane.artifactProduct,lane.verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.upload,r.hosted.digest],[lane.run,lane.job,1,upload,"sha256:"+zip]);
	return cpanPublicPositions(suite,r);
}
/**
 * Inventory the actual public calls from both builds after the caller authenticates their producer.
 *
 * @param suite - Immutable CPAN caller suite.
 * @param r - Independently checked original installs and projections.
 */
export function cpanPublicPositions(suite,r)
{
	assert.ok(Object.hasOwn(perlCorpusReceipts,suite));assert.equal(r.suite,suite);
	const {candidate,verifier,test,caller,originals,rows}=r,collections=suite==="perl-collections",structured=suite==="perl-structured-callables";
	assert.equal(r.comparison,sha256(canonicalJson({candidate,verifier,test,caller,originals,rows})));
	assert.deepEqual(rows.map(v=>v.path),paths);assert.notEqual(rows[0].receipt,rows[1].receipt);
	const observations=new Set(),required=[],configs=perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m]));
	for(const row of rows)
	{
		const coordinate=(s,p)=>observations.add(["perl",s,row.path,p].join("/"));
		assert.deepEqual(row.installs.map(i=>[i.configuration,i.mode]),configs);
		for(const pass of passes)
		{
			hash(originals[pass].tap);hash(originals[pass].report);
			assert.equal(new Set(r.evidence[pass][row.path]).size,8);assert.equal(r.evidence[pass][row.path].length,8);
			r.evidence[pass][row.path].forEach(hash);
			for(const [c,m] of configs)
			{
				const id=[pass,row.path,c,m].join("/");hash(r.resolutions[id]);required.push(id);
			}
		}
		if(collections)
		{
			assert.deepEqual(row.positions,[...Object.values(primitiveFields),"array","record"]);
			for(const s of row.positions)coordinate(s,"field");
		}
		else
		{
			const scope=row.positions.map(p=>[p.shape,p.positions]);assert.deepEqual(scope,expectedCallableScopes(true)[suite.slice(5)]);
			for(const [s,ps] of scope)for(const p of ps)coordinate(s,p);
		}
	}
	assert.deepEqual(Object.keys(r.resolutions).sort(),required.sort());
	if(collections||structured)
	{
		const projection=structured?{site: optionFieldSite}:{signatures: {array: "lean:Collections.arrayReverseUInt32",record: "lean:Collections.recordSingle"}};
		assert.deepEqual(r.projections,passes.map(pass=>({pass,routes: rows.map(({path,binding,model,receipt})=>({path,binding,model,receipt,...projection}))})));
		for(const path of paths)
		{
			if(structured)observations.add(["perl","option",path,"field"].join("/"));
			else for(const s of Object.keys(projection.signatures))for(const p of ["parameter","result"])observations.add(["perl",s,path,p].join("/"));
		}
	}
	else assert.deepEqual(r.projections,[]);
	return [...observations].sort();
}
