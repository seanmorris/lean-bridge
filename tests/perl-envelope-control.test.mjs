/** @file Independently replay complete actual recursive CPAN controls; source staging alone never grants repaired credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPerlEnvelopeControl} from "../scripts/lib/perl-envelope-evidence.mjs";
const bytes=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-envelope-control.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("full original recursive Envelope controls preserve both actual 18-export models and all sixteen stock installations",()=>{
	const c=JSON.parse(bytes);assert.equal(sha256(bytes),"e59743298d905772cc1ae3df9601f985bb169ca040f52ed70913ac058ff72b83");assert.equal(bytes.toString(),canonicalJson(c));checkPerlEnvelopeControl(c);assert.equal(Object.values(c.records).flatMap(r=>r.stock.executions.flatMap(e=>e.client.installs)).length,16);for(const row of Object.values(c.records))assert.equal(row.data.model.exports.length,18);
});
for(const [name,edit]of Object.entries({
	"wrong original replay": c=>{c.provenance.verification.job=1;}
	, "substituted original product": c=>{c.product="f".repeat(40);}
	, "changed full model": c=>{c.records["ordinary-source"].data.model.exports.pop();}
	, "changed native component": c=>{c.records["reviewed-ir"].data.component.modelSha256="0".repeat(64);}
	, "lost independent review": c=>{c.records["ordinary-source"].data.review.declarations.pop();}
	, "wrong archive": c=>{c.records["reviewed-ir"].opened.roles.component.manifest.files["model.json"]="0".repeat(64);}
	, "missing stock ABI": c=>{c.records["ordinary-source"].stock.executions.pop();}
	, "missing XS fallback": c=>{c.records["ordinary-source"].stock.executions[0].client.installs.pop();}
	, "changed setup": c=>{c.records["reviewed-ir"].stock.executions[0].client.installs[1].setup="0".repeat(64);}
	, "accepted cycle": c=>{const row=c.records["ordinary-source"].stock.executions[0].client.installs[0];for(const phase of ["cold","relocated"])row[phase][1].outcome.cycle="accepted";}
	, "lost recovery": c=>{const row=c.records["reviewed-ir"].stock.executions[0].client.installs[0];for(const phase of ["cold","relocated"])row[phase][1].outcome.recovered=1;}
	, "invented boundary provider": c=>{const row=c.records["ordinary-source"].stock.executions[0].client.installs[1];for(const phase of ["cold","relocated"])row[phase][1].outcome.api="foreign-arch/LeanBridge/Recursive.pm";}
	, "wrong loaded library": c=>{c.records["ordinary-source"].stock.executions[0].client.installs[0].cold[0].loaded.native[0].sha256="0".repeat(64);}
	, "rebuilt native payload": c=>{c.records["reviewed-ir"].stock.executions[0].traces[1]["runtime-trace"].nativePayloadUnchanged=false;}
	, "manual runtime resolution": c=>{c.records["ordinary-source"].stock.executions[0].resolutions[0].requested.push("LeanBridge::Runtime");}
	, "extra adapter with updated inventory digest": c=>{const e=c.records["ordinary-source"].stock.executions[0],files=e.traces[0]["installed-files"];files["lib/perl5/manual-adapter.pm"]={bytes: 1,sha256: sha256("x")};e.client.installs[0].files=hash(files);}
}))test("full recursive original controls refuse "+name,()=>{const c=JSON.parse(bytes),before=hash(c);edit(c);assert.notEqual(hash(c),before);assert.throws(()=>checkPerlEnvelopeControl(c));});
