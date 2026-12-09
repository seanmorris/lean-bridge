/** @file Follow Claim.bounded from the Lean compiler input to the installed Composer and npm APIs. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";

const moduleName="OwnedCheckedRecords", type=moduleName+".Claim", source="65226b9f8cafb1ff9e5c54dd680efc2939158fd9c4be1da2aaf8c069c1e1eb89";
const once=xs=>{assert.equal(xs.length,1);return xs[0];};
const hash=v=>sha256(canonicalJson(v));

/** A proved Claim enters the host; its reply goes through mkClaim on the way back to Lean. */
export function erasedClaimCallback(ir) {
	const fn=once(ir.declarations.filter(d=>d.id==="lean:OwnedCheckedRecords.withClaimCallback")),ref={kind:"named",id:"lean:"+type};
	assert.equal(fn.parameters.length,2);assert.deepEqual([fn.parameters[0].type,fn.result.type],[ref,ref]);
	const declared=fn.parameters[1].type;assert.equal(declared.kind,"named");
	const cb=once(ir.types.filter(t=>t.id===declared.id && t.kind==="callback"));
	assert.deepEqual([cb.callable.parameters.map(p=>p.type),cb.callable.result.type],[[ref],ref]);
	const policy=fn.source.extensions["lean-lang.org/export-contract"].parameters[1].callable;
	const incoming=once(policy.parameters);assert.equal(incoming.ownership,"borrow");assert.equal(incoming.refinement,undefined);
	const reply=policy.result;assert.deepEqual([reply.ownership,reply.refinement.name,reply.refinement.kind,reply.refinement.constructor],
		["lease",type,"checked-record",moduleName+".mkClaim"]);
	return {export:fn.id,callback:cb.id,argument:"proved Claim",reply:reply.refinement.constructor};
}

/** An erased-proof annotation alone says nothing about the installed PHP constructor. */
export function erasedClaim(model,api,lean,full) {
	assert.equal(sha256(lean),source);
	const original=once(model.sourceIdentity.modules.filter(m=>m.module===moduleName)).source;
	assert.deepEqual([original.path,original.bytes,original.sha256],["root/OwnedCheckedRecords.lean",lean.length,source]);
	const ir=model.bindingIr, record=once(ir.types.filter(t=>t.id==="lean:"+type));
	assert.deepEqual([record.kind,record.source.declaration,record.source.extensions["lean-lang.org/erased-proofs"]],
		["record",type,{fields:["bounded"]}]);
	assert.deepEqual(record.fields.map(f=>[f.name,f.type]),[["holder",{kind:"named",id:"lean:OwnedCheckedRecords.Ticket"}],["quota",{kind:"primitive",name:"nat"}]]);
	const echo=ir.declarations.filter(d=>d.id==="lean:OwnedCheckedRecords.echoClaim");
	assert.equal(echo.length,full?1:0);
	if(full) {
		const [f]=echo, ref={kind:"named",id:record.id};
		assert.deepEqual([f.parameters.map(p=>p.type),f.result.type],[[ref],ref]);
		const ctor=once(f.source.extensions["lean-lang.org/export-contract"].parameters).refinement;
		assert.deepEqual([ctor.kind,ctor.constructor],["checked-record",moduleName+".mkClaim"]);
	}
	const cls=once([...api.toString().matchAll(/^final readonly class Claim\n\{\n[\s\S]*?^\}$/gmu)])[0];
	assert.deepEqual([...cls.matchAll(/^    public [^\n;(]*?\$(\w+);$/gmu)].map(m=>m[1]),["holder","quota"]);
	assert.ok(cls.includes("public function __construct(mixed $holder, mixed $quota)"));
	assert.ok(cls.includes("if (\\func_num_args() !== 2) throw new \\ArgumentCountError('Claim requires exactly 2 fields');"));
	assert.doesNotMatch(cls,/\bbounded\b|function __(?:get|set)\b/u);
	const callback=full?erasedClaimCallback(ir):null;
	if(!full) assert.equal(ir.declarations.some(d=>d.id==="lean:OwnedCheckedRecords.withClaimCallback"),false);
	return {record:record.id,erased:"bounded",fields:["holder","quota"],constructor:full?moduleName+".mkClaim":null,phpClass:sha256(cls),callback};
}

/** Join the primary, relocated install observations to the actual API in both supported layouts. */
export async function deriveOwnedPhpWasmProof(accepted,shapes,lean,read,fullCaller) {
	assert.deepEqual([shapes.scope,shapes.candidate,shapes.accepted,shapes.originalReport],
		["owned-php-wasm-installed-shapes",accepted.candidate,hash(accepted),accepted.producer.reportSha256]);
	const rows=[];
	assert.equal(sha256(fullCaller),shapes.callers.full);
	for(const call of ["function(Claim $incoming) use (&$calls): Claim","return claim($incoming->holder, 10);",
		"with_claim_callback($valid, with_recovery($reply, $valid))","$calls === 1 && $output->quota->isEqualTo(Big::of(10))",
		"$incoming->quota->isEqualTo(Big::of(7))","with_recovery(fn(Claim $incoming) => claim($incoming->holder, 99), $valid)",
		"late callback-result rejection releases partial output","callback exception identity survives cleanup"])
		assert.ok(fullCaller.includes(call),"Missing installed callback witness: "+call);
	assert.deepEqual(accepted.producer.routes.map(v=>v.route),["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"]);
	for(const row of accepted.producer.routes) {
		const shape=once(shapes.rows.filter(s=>s.route===row.route));
		const [author,...rest]=row.route.split("-"),mode=rest.join("-");
		assert.ok(["ordinary","reviewed"].includes(author) && ["full","result-only"].includes(mode));
		assert.equal(row.path,"evidence/"+mode+"/"+author+"/handoff");
		const readAt=p=>read(join(row.path,p));
		const raw=await readAt("package-set-receipt.json"), receipt=JSON.parse(raw);
		assert.equal(raw.toString(),canonicalJson(receipt)); assert.equal(sha256(raw),row.receiptSha256); assert.equal(shape.receipt,row.receiptSha256);
		const archive=async (ecosystem,role)=>{
			const a=once(once(receipt.packages.filter(p=>p.ecosystem===ecosystem && p.role===role)).artifacts);
			assert.match(a.path,/^packages\/php-wasm\/archives\/[\w.-]+$/u);
			const bytes=await readAt(a.path); assert.equal(bytes.length,a.bytes); assert.equal(sha256(bytes),a.sha256);
			return {bytes,id:a.sha256};
		};
		const composer=await archive("composer","api"),npm=await archive("npm","component");
		const api=readClosedPackageZip(composer.bytes),component=readClosedPackageTarGz(npm.bytes,{root:"package",maxInput:4<<20,maxBytes:16<<20});
		const php=api.get("src/Api.php");assert.deepEqual(php,component.get("compiled/src/Api.php"));
		assert.deepEqual(JSON.parse(api.get("composer.json")).autoload.files,["src/Api.php"]);
		const model=JSON.parse(component.get("compiled/model.json"));assert.deepEqual(model.bindingIr,JSON.parse(component.get("compiled/binding-ir.json")));
		assert.equal(exchangeBindingHash(model.bindingIr),shape.binding);assert.equal(model.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);
		const evidence=erasedClaim(model,php,lean,mode==="full");
		rows.push({route:row.route,receipt:shape.receipt,binding:shape.binding,tree:receipt.source.treeSha256,composer:composer.id,npm:npm.id,
			api:sha256(php),source,caller:shapes.callers[mode],...evidence});
	}
	assert.equal(new Set(rows.map(r=>r.receipt)).size,4);
	return {schemaVersion:1,scope:"owned-php-wasm-installed-proof-field",candidate:accepted.candidate,accepted:hash(accepted),shapes:hash(shapes),rows};
}
