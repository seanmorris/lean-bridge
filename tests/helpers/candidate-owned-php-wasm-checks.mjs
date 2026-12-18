/** @file Historical real-archive control for the current PHP-Wasm checked-record gate. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson, sha256} from "../../src/capsule/node.mjs";
import {addOwnedPhpWasmCells,ownedPhpWasmAllPositions,ownedPhpWasmPositions} from "../../scripts/lib/candidate-owned-php-wasm-positions.mjs";
import {erasedClaim,erasedClaimCallback} from "../../scripts/lib/candidate-owned-php-wasm-proof.mjs";
import {ownedPhpWasmModelSites} from "../../scripts/lib/candidate-owned-php-wasm-shapes.mjs";

const bytes = readFileSync(new URL("../../docs/evidence/candidate-95fcc027/php-wasm.json", import.meta.url));
const control = {
	candidate: "95fcc027f5b7941499d9330eaa47421b88a88175"
	, receipt: "8af4f6742f0b0072d5a54ccfa6bed3b59748416971f019b50b907fc332b961e3"
	, run: 46226399014
	, attempt: 1
	, job: 141232336307
	, upload: 15297079743
	, bytes: 15869716
	, archive: "8f08f400f9c646205b4672baf79cd1ede32c1ef6c6f64aa1219999481d562842"
	, report: "27eee3000472fe596f424541f3c718ffdd80f8442103ced1b1d4b9c0dbb66f56"
	, tap: "74d4e61f8b7ec6424469fc7c26b6049d3fbc4a2b5746146edec5d0d3c5c8d2ab"
};

test("the release ledger credits only the 24 independent PHP-Wasm cases linked from the original upload",()=>{
	const root=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=name=>readFileSync(new URL(name+".json",root)),ledger=JSON.parse(read("ledger"));
	assert.equal(ledger.ownedPhpWasm.origin.archive,"20c524faf73303bb24a4122adc3cbb65a2385e915c4ae64dbad74ba5a175a0f4");
	const exact=new Map();assert.equal(addOwnedPhpWasmCells(exact,ledger,read),24);
	for(const path of ["ordinary-source","reviewed-ir"])
{
		const at=(shape,pos)=>exact.get(["php-wasm",shape,path,pos].join("/"))?.evidence;
		assert.equal(at("checked-record","parameter"),"owned-php-wasm");assert.equal(at("subtype","field"),"owned-php-wasm-shapes");
		assert.equal(at("proof","callback-result"),"owned-php-wasm-proof");assert.equal(at("resource","callback-result"),undefined);assert.equal(at("proof","result"),undefined);
}
	assert.throws(()=>addOwnedPhpWasmCells(exact,ledger,read));assert.equal(exact.size,24);
	const stale=new Map();assert.throws(()=>addOwnedPhpWasmCells(stale,ledger,n=>n==="owned-php-wasm"?bytes:read(n)));assert.equal(stale.size,0);
});

test("a Ticket inside a Claim is not a direct Ticket parameter or a Ticket callback", () => {
	const ticket = {kind: "resource", name: "OwnedCheckedRecords.Ticket", lean: "OwnedCheckedRecords.Ticket"};
	const declaration = (name, parameters, result) => ({name: "OwnedCheckedRecords." + name, bindingId: "lean:OwnedCheckedRecords." + name, parameters, result});
	const m = {exports: [declaration("serial", [{type: ticket}], {}), declaration("newTicket", [], ticket)]};
	assert.deepEqual(ownedPhpWasmModelSites(m, false), {parameter: "serial/0", result: "newTicket/result"});
	assert.throws(() => ownedPhpWasmModelSites(m, true));
	m.exports[0].parameters[0].type = {kind: "record", fields: [{name: "holder", type: ticket}]};
	assert.throws(() => ownedPhpWasmModelSites(m, false));
	m.exports[0].parameters[0].type = ticket; m.exports[1].result = {kind: "callback", result: ticket};
	assert.throws(() => ownedPhpWasmModelSites(m, false));
});

test("the genuine prior archive covers only checked records on its own two PHP-Wasm author routes", () => {
	const keys = ownedPhpWasmPositions(bytes, control);
	assert.deepEqual(keys, ["ordinary-source", "reviewed-ir"].flatMap(path =>
		["parameter", "result", "field", "callback-parameter", "callback-result"]
			.map(position => "php-wasm/checked-record/" + path + "/" + position)));
	assert.throws(() => ownedPhpWasmPositions(bytes, {...control,
		candidate: "226b7fe8db2bfef130b0587bcfabd9b218e1f759"
		, run: 48194794341
		, job: 147931636462}));
});

test("the four real prior PHP-Wasm packages bind the erased proof and the direct resource sites, not the callbacks", () => {
	const {shapes,proof}=JSON.parse(readFileSync(new URL("../fixtures/candidate-owned-php-wasm/previous-release.json",import.meta.url)));
	const raw=x=>Buffer.from(canonicalJson(x)), pins={...control,shapes: "578805e3ea5f45a0b7087c4d44592a95e8ed05bfa87a7b4cb4f50766a54987af",proof: "bc8afa49663c89c50ea0d5f71a91b1a2b34939bdf8ecb3a002c7ccd7c9ec03de"};
	const keys=ownedPhpWasmAllPositions(bytes,raw(shapes),raw(proof),pins);
	assert.equal(new Set(keys).size,24);
	for(const author of ["ordinary-source","reviewed-ir"])
{
		assert.ok(keys.includes("php-wasm/proof/"+author+"/field"));
		for(const pos of ["callback-parameter","callback-result"]) assert.ok(keys.includes("php-wasm/proof/"+author+"/"+pos));
		assert.ok(!keys.includes("php-wasm/resource/"+author+"/callback-parameter"));
		assert.ok(!keys.includes("php-wasm/subtype/"+author+"/result"));
}
	for(const alter of [
		(s,p)=>{p.rows.pop();}
		, (s,p)=>{p.rows[0].receipt=p.rows[1].receipt;}
		, (s,p)=>{p.rows[0].erased="quota";}
		, (s,p)=>{p.rows[0].fields.push("bounded");}
		, (s,p)=>{p.rows[0].constructor=null;}
		, (s,p)=>{p.rows[0].binding="0".repeat(64);}
		, (s,p)=>{p.rows[0].caller=s.callers.contexts;}
		, (s,p)=>{p.rows[0].callback=null;}, (s,p)=>{p.rows[0].callback.reply=null;}
		, s=>{s.rows[0].sites.parameter="Claim.holder";}
		, s=>{s.rows[0].chromium=0;}
		, s=>{s.rows[0].rejections=0;}
	]) {
		const [s,p]=structuredClone([shapes,proof]); alter(s,p);
		p.shapes=sha256(raw(s));
		assert.throws(()=>ownedPhpWasmAllPositions(bytes,raw(s),raw(p),{...pins,shapes: p.shapes,proof: sha256(raw(p))}));
	}
	assert.throws(()=>ownedPhpWasmAllPositions(bytes,raw(shapes),raw(proof),{...pins,candidate: "226b7fe8db2bfef130b0587bcfabd9b218e1f759"}));
});

test("the proved callback argument does not substitute for validating the host's returned Claim",()=>{
	const type="OwnedCheckedRecords.Claim",ref={kind: "named",id: "lean:"+type},id="bridge:callback",ctor="OwnedCheckedRecords.mkClaim";
	const policy={parameters: [{ownership: "borrow"}],result: {ownership: "lease",refinement: {name: type,kind: "checked-record",constructor: ctor}}};
	const ir={declarations: [{
		id: "lean:OwnedCheckedRecords.withClaimCallback"
		, parameters: [{type: ref},{type: {kind: "named",id}}]
		, result: {type: ref}
		, source: {extensions: {"lean-lang.org/export-contract": {parameters: [{}, {callable: policy}]}}}}]
		, types: [{id,kind: "callback",callable: {parameters: [{type: ref}],result: {type: ref}}}]};
	assert.equal(erasedClaimCallback(ir).reply,ctor);
	for(const change of [
		v=>{v.types[0].callable.result.type={kind: "primitive",name: "bool"};}
		, v=>{v.types[0].callable.parameters=[];}
		, v=>{v.declarations[0].source.extensions["lean-lang.org/export-contract"].parameters[1].callable.result.refinement.constructor=null;}]) {
		const wrong=structuredClone(ir);change(wrong);assert.throws(()=>erasedClaimCallback(wrong));
		}
});

test("PHP-Wasm proof erasure needs the source module, IR annotation and a generated constructor without the proof", () => {
	const lean=readFileSync(new URL("../fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean",import.meta.url));
	const f={
		id: "lean:OwnedCheckedRecords.Claim"
		, kind: "record"
		, source: {declaration: "OwnedCheckedRecords.Claim",extensions: {"lean-lang.org/erased-proofs": {fields: ["bounded"]}}}
		, fields: [{name: "holder",type: {kind: "named",id: "lean:OwnedCheckedRecords.Ticket"}},{name: "quota",type: {kind: "primitive",name: "nat"}}]};
	const model={sourceIdentity: {modules: [{module: "OwnedCheckedRecords",source: {path: "root/OwnedCheckedRecords.lean",bytes: lean.length,sha256: sha256(lean)}}]}
		, bindingIr: {types: [f],declarations: []}};
	const api="final readonly class Claim\n{\n    public Ticket $holder;\n    public BigInteger $quota;\n    public function __construct(mixed $holder, mixed $quota) {\n        if (\\func_num_args() !== 2) throw new \\ArgumentCountError('Claim requires exactly 2 fields');\n    }\n}";
	assert.equal(erasedClaim(model,api,lean,false).erased,"bounded");
	assert.throws(()=>erasedClaim(model,api.replace("    public Ticket","    public bool $bounded;\n    public Ticket"),lean,false));
	assert.throws(()=>erasedClaim(model,api.replace("mixed $quota)","mixed $quota, mixed $bounded)"),lean,false));
	assert.throws(()=>erasedClaim(model,api,Buffer.from("unrelated module"),false));
	assert.throws(()=>erasedClaim(model,api,lean,true));
	f.source.extensions["lean-lang.org/erased-proofs"].fields=[];
	assert.throws(()=>erasedClaim(model,api,lean,false));
});

test("a passing producer, browser count or sibling handoff cannot replace missing PHP-Wasm evidence", () => {
	for(const edit of [
		r => {r.producer.routes.pop();}
		, r => {r.producer.routes[2].receiptSha256 = r.producer.routes[0].receiptSha256;}
		, r => {r.producer.routes[0].packages.pop();}
		, r => {r.producer.routes[1].packages[2].version = "0.0.0-copied1." + "f".repeat(64);}
		, r => {r.producer.routes[0].checks.node.pop();}
		, r => {r.producer.routes[1].checks.chromium = Array(8).fill(246);}
		, r => {r.producer.routes[2].path = r.producer.routes[0].path;}
		, r => {r.producer.producerCommit = "f".repeat(40);}
		, r => {r.hosted.job.id++;}
		, r => {r.hosted.artifact.apiDigest = "sha256:" + "f".repeat(64);}
		, r => {r.producer.reportSha256 = "a".repeat(64);}
	]) {
		const r = JSON.parse(bytes);
		edit(r);
		const changed = Buffer.from(canonicalJson(r));
		// Re-pin the envelope so these cases exercise the inner checks.
		assert.throws(() => ownedPhpWasmPositions(changed, {...control, receipt: sha256(changed)}));
	}
	assert.throws(() => ownedPhpWasmPositions(Buffer.concat([bytes, Buffer.from("\n")]), control));
});
