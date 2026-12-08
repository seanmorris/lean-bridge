/** @file Match installed CPAN array and record inputs and outputs, independently of nested fields. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {addPerlRecordCells} from "./candidate-perl-callable-cells.mjs";

const signatures={array: "lean:Collections.arrayReverseUInt32",record: "lean:Collections.recordSingle"};
/**
 * Check only the called top-level shapes; reject an array or record occurring solely inside a field.
 *
 * @param ir - Original packaged binding model for this build.
 * @param source - Public Perl caller executed by every reported installation.
 */
export function perlCollectionExports(ir,source)
{
	const uint=name=>({kind: "primitive",name}),nested=t=>({kind: "apply",constructor: "array",arguments: [t]});
	const single={kind: "named",id: "lean:Records.Single"};
	assert.deepEqual(ir.types.filter(x=>x.kind==="record" && x.id===single.id).map(x=>x.fields.map(f=>[f.name,f.type])),[[["value",uint("uint64")]]]);
	for(const [kind,id] of Object.entries(signatures))
	{
		const ds=ir.declarations.filter(d=>d.id===id);assert.equal(ds.length,1);const [d]=ds;
		const type=kind==="array"?nested(nested(uint("uint32"))):single;
		assert.deepEqual(d.parameters.map(p=>p.type),[type],id);assert.deepEqual(d.result.type,type,id);
	}
	for(const term of [
		"use LeanBridge::Collections;"
		, "LeanBridge::Collections->can($name)"
		, "return $function->(@_);"
		, 'same(call("array_reverse_$type", []), []);'
		, 'my $actual = call("array_reverse_$type", $input);'
		, "leaf($type, $actual->[$i][$_], $expected->[$#$expected - $_])"
		, "my $out = call('array_reverse_uint32', [[1, 2, 3]]);"
		, "eq '3,2,1', 'public API recovers after errors'"
		, "rejected(sub { call('array_reverse_uint32', [$sparse]) }, qr/sparse/);"
		, "same(call('record_single', LeanBridge::Collections::Single->new(value => 18446744073709551615)), LeanBridge::Collections::Single->new(value => 0));"
		, "rejected(sub { call('record_single', {value => 1}) }, qr/expected LeanBridge::Collections::Single/);"
	]) assert.ok(source.includes(term),term);
	return signatures;
}

/**
 * Require the already qualified 32 installations and a separate signature projection from both builds.
 *
 * @param exact - Accepted candidate cells.
 * @param ledger - Verified base and projection pins.
 * @param read - Original compact evidence reader.
 */
export function addPerlCollectionExports(exact,ledger,read)
{
	const pin=ledger.perlCollectionExports;if(!pin) return 0;
	const baseBytes=read("perl-collections"),base=JSON.parse(baseBytes),prior=new Map();
	assert.equal(addPerlRecordCells(prior,ledger,read),42);
	const name="perl-collection-exports",raw=read(name),s=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(s));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([s.schemaVersion,s.scope,s.candidate,s.parent,s.caller],[1,name,corpusCandidate,sha256(baseBytes),base.caller]);
	assert.deepEqual(s.hosted,base.hosted);assert.deepEqual(s.builds.map(b=>b.pass),["first","second"]);
	for(const b of s.builds)
	{
		assert.deepEqual(b.routes,base.rows.map(r=>({path: r.path,binding: r.binding,model: r.model,receipt: r.receipt,signatures})));
	}
	const ids=base.rows.flatMap(r=>Object.keys(signatures).flatMap(shape=>["parameter","result"].map(p=>["perl",shape,r.path,p].join("/"))));
	assert.ok(ids.every(k=>!exact.has(k)));for(const id of ids) exact.set(id,{evidence: name,voComment: pin.voComment});return ids.length;
}
