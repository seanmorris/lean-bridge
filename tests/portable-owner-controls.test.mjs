/** @file Preserve actual stock historical field executions without mistaking them for the repaired release. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPortableOwnerControls} from "../scripts/lib/portable-owner-controls.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/portable-owner-controls.json",import.meta.url));
test("all four Claim API modes pass actual named stock installs on both Python floors, Ruby and Rust",()=>{
	assert.equal(sha256(raw),"eb97c5aba0e3facde5721905c547023ed48abd194a0f3c05eb37c6d0b1dc2709");const r=checkPortableOwnerControls(JSON.parse(raw));assert.equal(raw.toString(),canonicalJson(r));
	assert.equal(Object.values(r.routes).flatMap(v=>Object.values(v.hosts)).reduce((n,h)=>n+h.trials.length,0),16);
});
for(const [name,edit] of Object.entries({
	"repaired-product credit": r=>{r.product="f3376a057d6bef9e0a88ea157d7e21c4245dfcf9";}
	, "an unrelated hosted job": r=>{r.origin.job=1;}
	, "a substituted archive": r=>{r.routes["ordinary-full"].opened.python.archive="0".repeat(64);}
	, "a missing API mode": r=>{delete r.routes["ordinary-result-only"];}
	, "a missing Python floor": r=>{r.routes["reviewed-full"].hosts.python.trials.pop();}
	, "wrong interpreter identity": r=>{r.routes["ordinary-full"].hosts.python.trials[0].interpreter="0".repeat(64);}
	, "an unrequested component": r=>{r.routes["ordinary-full"].hosts.ruby.trials[0].resolution.requested=["foreign=1.0.0"];}
	, "manual Python dependency wiring": r=>{r.routes["ordinary-full"].hosts.python.trials[0].resolution.requested.push("typing-extensions==4.16.0");}
	, "a missing Python dependency": r=>{r.routes["ordinary-full"].hosts.python.trials[0].dependency=null;}
	, "a wrong Cargo registry": r=>{r.routes["ordinary-full"].hosts.rust.trials[0].registry="0".repeat(64);}
	, "an unremoved Rust source": r=>{r.routes["reviewed-full"].hosts.rust.trials[0].sourceRemoved=false;}
	, "a changed source caller": r=>{r.routes["reviewed-full"].hosts.ruby.trials[0].source="0".repeat(64);}
	, "an absent relocation": r=>{r.routes["reviewed-result-only"].hosts.ruby.trials[0].observations.pop();}
	, "a changed lifetime or field result": r=>{r.routes["ordinary-full"].hosts.python.trials[1].observations[1].outputs[0]="0\n";}
	, "a changed closed dependency feed": r=>{r.routes["ordinary-result-only"].dependencies.packages.pop();}
	, "a wrong source-free guest": r=>{r.routes["reviewed-full"].hosts.rust.image="sha256:"+"0".repeat(64);}
}))test("reject historical portable Claim control with "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>checkPortableOwnerControls(r));});
