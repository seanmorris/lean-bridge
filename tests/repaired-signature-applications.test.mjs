/** @file Check callable signatures in downstream applications. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkSignatureApplication} from "../scripts/lib/repaired-signature-applications.mjs";
import {signatureControl} from "../scripts/lib/repaired-signature-builds.mjs";
import {dependentSdkControl} from "../scripts/lib/repaired-dependent-builds.mjs";
import {checkStockSdkProducer,signatureTestPath} from "../scripts/lib/repaired-stock-sdk-origin.mjs";
for(const [family,stem,pin] of [
	["optional-parameter","optional","eea510ba43c067b2e5352b12322c380e675740f69ec2fa15ed6fa9106bb29f23"]
	, ["direct-proof-erasure","proof","948d40d97350c0be4d73c83d542705139336e924c9c54ecf13e28aaa713cbb66"]
	, ["dependent-fin","dependent","c9d45b90743014e5773516071b66e0699879dfd5e6d305f9fefd958c0010de7d"]
])test(family+" detects a foreign loader, missing install interface, bad probe or inflated per-client count",async()=>{
	const cert=family==="dependent-fin"?await dependentSdkControl():await signatureControl(family),b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-"+stem+"-signature-control.json",import.meta.url));
	assert.deepEqual(await checkStockSdkProducer(family,cert),cert);
	assert.equal(sha256(b),pin);const {records,...shared}=JSON.parse(b);assert.equal(b.toString(),canonicalJson({...shared,records}));assert.equal(records.length,6);
	for(const [i,app] of records.entries())
{
		const row=cert.rows[i],kind=row.profile==="wit-wasi"?"wit":"native",src=signatureTestPath(family,kind),cached=execFileSync("git",["show",cert.harness+":"+src]);
		const check=a=>checkSignatureApplication(family,cert,row,{...shared,application: a},cached);check(app);
		for(const edit of [
			a=>a.stages.reoccupied.pkg.providers[Object.keys(row.providers)[0]]="installed/lib/other.so"
			, a=>a.stages.moved.pkg.checks++
			, a=>delete a.stages.installed[kind==="wit"?"pkg":"config"]
			, a=>a.stages.moved.pkg.search[0].paths=["/producer/lib"]
			, a=>a.archive.bytes--
			, a=>a.rejection===null?a.rejection={kind: "compiler"}:a.rejection.source="0".repeat(64)
		]){const bad=structuredClone(app);edit(bad);assert.throws(()=>check(bad),undefined,String(edit));}
}
});
