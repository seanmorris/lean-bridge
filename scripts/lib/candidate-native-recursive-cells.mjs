/** @file Treat four C/C++ archives as two distinct public programs on two author routes, never as a recursive record-field test. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {aliasPositions} from "./candidate-nested-alias.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";
const name="native-recursive",routes=["ordinary-source","reviewed-ir"],hosts=["c","cpp"];
const sources={c: "6326378d4806070281cbd1f2dd412b35ca78ae2d2eef7882fcc5d0fd86ed0f99",cpp: "79a8f19100733d6b46e5aa668144bcfe386625f2f79b22c2c01291048a7070bb"};
const stdout={c: "bc287ceaef6b567f414905a48360f2a192d42bd6b1afc7ccdad1a1f6a7dfce0d",cpp: "3db0e6c8f4b998840115f9af3a639e08244971a75029ba6bd15475c52839e56b"};
const trees={"ordinary-source": "99b14da7a97fcec0cfb8dda140107ce9cba32fcdba57b3c85e1806ece7fffce9","reviewed-ir": "4c7d94db73b8debbf42a545f84a86371b9c8440ba1e811831e83b4bbc1aa0682"};
const hash=v=>sha256(canonicalJson(v)),hex=x=>assert.match(x,/^[0-9a-f]{64}$/u),positive=x=>Number.isSafeInteger(x)&&x>0;
/**
 * Register verified positions for native recursive record boundaries.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addNativeRecursiveCells(exact,ledger,read)
{
	const pin=ledger.nativeRecursive;if(!pin)return 0;const raw=read(name),r=JSON.parse(raw),a=r.hosted;
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(positive(pin.voComment));
	assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier,r.suite,r.test],[corpusCandidate,corpusCandidate,1,"installed-native-recursive-and-nested-alias","1815812c01aebebae57d866f8144ead8fcbc2cb9","cpp-recursive-callable-package","14d5fb187bef90882f8c60c9c541709dc4ae6235d84fad8e305bcbbd97ccaa25"]);
	assert.deepEqual(a,pin.hosted);assert.deepEqual([a.run,a.job,a.attempt,a.upload],[48242569201,148092992274,1,16256330989]);assert.ok(positive(a.bytes)&&a.bytes<=285*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.equal(r.log,pin.log);hex(r.log);const {candidate,verifier,suite,test,rows}=r;assert.equal(hash({candidate,verifier,suite,test,rows}),r.comparison);assert.equal(r.comparison,pin.comparison);
	assert.deepEqual(r.sources,sources);assert.deepEqual(r.trees,trees);assert.equal(hash(r.originals),pin.originals);assert.deepEqual(Object.keys(r.originals),["first","second"]);
	const pairs=routes.flatMap(route=>hosts.map(h=>route+"/"+h));assert.deepEqual(rows.map(v=>v.path+"/"+v.profile),pairs);
	for(const o of Object.values(r.originals))
	{hex(o.report);hex(o.tap);assert.deepEqual(Object.keys(o.runs).sort(),pairs);Object.values(o.runs).forEach(hex);}
	assert.notEqual(r.originals.first.report,r.originals.second.report);assert.notEqual(r.originals.first.tap,r.originals.second.tap);
	assert.equal(new Set(rows.map(x=>x.archive.sha256)).size,4);assert.equal(new Set(rows.map(x=>x.runtime)).size,1);
	const contract=portableRecursiveContract(nativeRecursiveCallableReviewedIr()),keys=[];
	for(const route of routes)
	{
		const [c,cpp]=rows.filter(x=>x.path===route);
		for(const k of ["binding","model","receipt","runtime"])assert.equal(c[k],cpp[k]);assert.deepEqual(c.libraries,cpp.libraries);assert.notEqual(c.header,cpp.header);
		for(const s of [c,cpp])
		{
			const h=s.profile;assert.equal(s.tree,trees[route]);assert.deepEqual(s.contract,contract);
			assert.deepEqual([s.source,s.stdout,s.checks],[sources[h],stdout[h],h==="c"?10207:14073]);assert.equal(s.archive.path,"archives/structured-1.0.0-"+h+".tar.gz");assert.ok(positive(s.archive.bytes));
			assert.equal(Object.keys(s.libraries).length,6);for(const k of ["libleanshared.so","libstructured.so","libstructured_gmp.so","libgmp.so.10"])hex(s.libraries[k]);
			assert.match(s.compiler.version,/^\d+\.\d+\.\d+$/u);for(const d of [s.header,s.model,s.binding,s.receipt,s.runtime,s.manifest,s.files,s.compiler.sha256,s.archive.sha256,...Object.values(s.libraries)])hex(d);
			for(const [shape,positions] of [["recursive",contract.recursive],["alias",aliasPositions]])for(const p of positions)keys.push([h,shape,route,p].join("/"));
		}
	}
	assert.equal(keys.length,24);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
