/** @file Confirm the immediate Option field of the actual Structured.Payload passed through Perl. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
export const structuredParent = "7395303e61dcc033f4e1e6678e2ff13a6c4349e57a8cb3ffde48664a94a653e5";
const scalar = name => ({kind: "primitive",name});
const apply = (constructor,...args) => ({kind: "apply",constructor,arguments: args});
export const optionFieldSite = {
	export: "lean:Structured.callRecord"
	, record: "lean:Structured.Payload"
	, field: "nested"
	, type: apply("option",apply("result",apply("tuple",scalar("uint64"),scalar("unit")),scalar("string")))
};
/**
 * Verify the option field against the published API and client values.
 *
 * @param ir - Public binding IR for this author route.
 * @param source - Original source or archive input.
 * @param values - Application results for the public option field.
 */
export function perlOptionField(ir, source, values)
{
	assert.equal(sha256(source),"2afdd382232c4d460d4d79a03c89a5206d0a1e7f4203e2fe48fe3666a900beed");
	assert.equal(sha256(values),"57ddd786f93fc8129a327829eee959c951400f4418f1f565bc3a14a4fa9f6691");
	const site=optionFieldSite, one=xs=>{assert.equal(xs.length,1);return xs[0];};
	const record=one(ir.types.filter(x=>x.id===site.record && x.kind==="record"));
	assert.deepEqual(one(record.fields.filter(f=>f.name===site.field)).type,site.type);
	const call=one(ir.declarations.filter(d=>d.id===site.export));
	for(const pos of [call.parameters[0],call.result]) assert.deepEqual(pos.type,{kind: "named",id: site.record});
	return site;
}

/**
 * Join the field to the same two CPAN distributions and all eight installs per build and route.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read a retained input by name.
 */
export function addPerlOptionField(exact,ledger,read)
{
	const pin=ledger.perlOptionField; if(!pin) return 0;
	const name="perl-option-field", raw=read(name), r=JSON.parse(raw), old=read("perl-structured-callables"), d=JSON.parse(old);
	assert.equal(raw.toString(),canonicalJson(r));
	assert.equal(sha256(raw),pin.sha256); assert.equal(pin.sha256,"8edbe8ebe027a9f08f75922855607ece461def10b2a0edaaa2c3232aa502930a");
	assert.equal(sha256(old),structuredParent); assert.equal(ledger.perlStructuredCallbacks.sha256,structuredParent);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,ledger.candidate,r.candidate,d.candidate,r.parent,r.caller,r.hosted],
		[1,name,corpusCandidate,corpusCandidate,corpusCandidate,structuredParent,d.caller,d.hosted]);
	assert.deepEqual(r.builds.map(b=>b.pass),["first","second"]);
	const paths=["ordinary-source","reviewed-ir"];
	assert.deepEqual(d.rows.map(v=>v.path),paths); assert.notEqual(d.rows[0].receipt,d.rows[1].receipt);
	for(const b of r.builds)
	{
		assert.deepEqual(b.routes.map(v=>v.path),paths);
		for(const [i,row] of b.routes.entries())
		{
			const parent=d.rows[i];
			assert.deepEqual([row.binding,row.model,row.receipt,row.site],[parent.binding,parent.model,parent.receipt,optionFieldSite]);
			assert.equal(new Set(parent.installs.map(x=>x.configuration+"/"+x.mode)).size,8);
		}
	}
	const keys=paths.map(p=>"perl/option/"+p+"/field");
	for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});
	return keys.length;
}
