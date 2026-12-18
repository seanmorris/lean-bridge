/** @file Exercise the independently checked archive, profile, author and authenticated job bindings. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockSignatureAudit} from "../scripts/lib/stock-npm-signature-audit.mjs";
const url=new URL("../docs/evidence/package-repair-f3376a0/npm-signature-process-audit.json.gz",import.meta.url);
const bytes=readFileSync(url),raw=gunzipSync(bytes,{maxOutputLength: 4<<20});
const accepted=JSON.parse(raw);

test("all six guarded signature jobs reproduce the pinned public clients, runtime and browser phases",async()=>{
	assert.equal(sha256(bytes),"51702e28ba191774fbb6376a3ffc5be1820b2ab4b4a2a67befa1642d9384e8cc");
	assert.equal(raw.toString(),canonicalJson(accepted));
	await checkStockSignatureAudit(accepted);
});

test("missing phases, false identities and swapped uploads cannot pass the signature audit",async()=>{
	for(const change of [
		r=>{delete r.reports["optional-parameter"];}
		, r=>{r.reports["host-null"].records.repair.rows.reverse();}
		, r=>{r.reports["direct-dependent"].records.control.rows[0].facts.core="";}
		, r=>{r.supplement["fin-callbacks"]["reviewed-ir"].profiles["browser-react"].phases.pop();}
		, r=>{r.reports.specializations.hosted=r.reports["fin-callbacks"].hosted;}
		, r=>{delete r.reports["structural-subtype"].records.traces.reviewed;}
	]) {
		const invalid=structuredClone(accepted);change(invalid);
		await assert.rejects(checkStockSignatureAudit(invalid));
	}
});
