/** @file Follow Claim.bounded from the Lean compiler input to the installed Composer and npm APIs. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";

import {ownedModuleSource as source} from "./candidate-owned-record-model.mjs";
const once=xs=>{assert.equal(xs.length,1);return xs[0];};
const hash=v=>sha256(canonicalJson(v));

export {erasedClaimCallback} from "./candidate-owned-record-model.mjs";
import {ownedClaimContract} from "./candidate-owned-record-model.mjs";

/**
 * Require the actual public PHP class, not just its binding annotation.
 *
 * @param model - Compiled model from the package.
 * @param api - Installed PHP source containing the Claim class.
 * @param lean - Original Lean module bytes.
 * @param full - Whether the full author configuration is exposed.
 * @param layout - Expected source path layout for this package.
 */
export function erasedClaim(model,api,lean,full,layout="php-wasm")
{
	const contract=ownedClaimContract(model,lean,full,layout);
	const cls=once([...api.toString().matchAll(/^final readonly class Claim\n\{\n[\s\S]*?^\}$/gmu)])[0];
	assert.deepEqual([...cls.matchAll(/^ {4}public [^\n;(]*?\$(\w+);$/gmu)].map(m=>m[1]),["holder","quota"]);
	assert.ok(cls.includes("public function __construct(mixed $holder, mixed $quota)"));
	assert.ok(cls.includes("if (\\func_num_args() !== 2) throw new \\ArgumentCountError('Claim requires exactly 2 fields');"));
	assert.doesNotMatch(cls,/\bbounded\b|function __(?:get|set)\b/u);
	return {...contract,phpClass: sha256(cls)};
}

/**
 * Join the primary, relocated install observations to the actual API in both supported layouts.
 *
 * @param accepted - Accepted candidate receipt from the hosted run.
 * @param shapes - Installed shape projection for the same receipt.
 * @param lean - Original Lean module bytes.
 * @param read - Read a file relative to the extracted handoff.
 * @param fullCaller - Original full installed-consumer source bytes.
 */
export async function deriveOwnedPhpWasmProof(accepted,shapes,lean,read,fullCaller)
{
	assert.deepEqual([shapes.scope,shapes.candidate,shapes.accepted,shapes.originalReport],
		["owned-php-wasm-installed-shapes",accepted.candidate,hash(accepted),accepted.producer.reportSha256]);
	const rows=[];
	assert.equal(sha256(fullCaller),shapes.callers.full);
	for(const call of [
		"function(Claim $incoming) use (&$calls): Claim"
		, "return claim($incoming->holder, 10);"
		, "with_claim_callback($valid, with_recovery($reply, $valid))"
		, "$calls === 1 && $output->quota->isEqualTo(Big::of(10))"
		, "$incoming->quota->isEqualTo(Big::of(7))"
		, "with_recovery(fn(Claim $incoming) => claim($incoming->holder, 99), $valid)"
		, "late callback-result rejection releases partial output"
		, "callback exception identity survives cleanup"])
		assert.ok(fullCaller.includes(call),"Missing installed callback witness: "+call);
	assert.deepEqual(accepted.producer.routes.map(v=>v.route),["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"]);
	for(const row of accepted.producer.routes)
	{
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
			return {bytes,id: a.sha256};
		};
		const composer=await archive("composer","api"),npm=await archive("npm","component");
		const api=readClosedPackageZip(composer.bytes),component=readClosedPackageTarGz(npm.bytes,{root: "package",maxInput: 4<<20,maxBytes: 16<<20});
		const php=api.get("src/Api.php");assert.deepEqual(php,component.get("compiled/src/Api.php"));
		assert.deepEqual(JSON.parse(api.get("composer.json")).autoload.files,["src/Api.php"]);
		const model=JSON.parse(component.get("compiled/model.json"));assert.deepEqual(model.bindingIr,JSON.parse(component.get("compiled/binding-ir.json")));
		assert.equal(exchangeBindingHash(model.bindingIr),shape.binding);assert.equal(model.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);
		const evidence=erasedClaim(model,php,lean,mode==="full");
		rows.push({
			route: row.route
			, receipt: shape.receipt
			, binding: shape.binding
			, tree: receipt.source.treeSha256
			, composer: composer.id
			, npm: npm.id
			, api: sha256(php),source,caller: shapes.callers[mode],...evidence});
	}
	assert.equal(new Set(rows.map(r=>r.receipt)).size,4);
	return {schemaVersion: 1,scope: "owned-php-wasm-installed-proof-field",candidate: accepted.candidate,accepted: hash(accepted),shapes: hash(shapes),rows};
}
