/** @file Distinguish permitted per-install CPAN bookkeeping changes from different applications. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stockPacketControlPin,unpackStockPerlPackets} from "../scripts/lib/stock-perl-packet-batch.mjs";
import {restorePacketGroup,stockPacketAudit} from "../scripts/lib/stock-perl-packet-process-audit.mjs";

const url=new URL("../docs/evidence/package-repair-f3376a0/perl-packet-stock-control.json.gz",import.meta.url);
const [original]=unpackStockPerlPackets(readFileSync(url),stockPacketControlPin).groups;
const delta=r=>({digest: sha256(canonicalJson(r)),files: r.client.installs.map(i=>i.files)});
test("a packet delta cannot conceal changes to the loaded applications, XS mode or trial",()=>{
	assert.deepEqual(restorePacketGroup(original,delta(original)),original);
	for(const change of [
		r=>{r.client.installs[0].relocated=false;}
		, r=>{r.client.installs[1].mode=r.client.installs[0].mode;}
		, r=>{r.client.installs.pop();}
		, r=>{r.trial.original="0".repeat(64);}
		, r=>{r.client.installs[0].files="1".repeat(64);}
	]) {
		const changed=structuredClone(original);change(changed);
		assert.throws(()=>restorePacketGroup(original,delta(changed)));
	}
});
test("a partial CPAN audit cannot count as both products",async()=>{
	await assert.rejects(stockPacketAudit({control: {}}));
	await assert.rejects(stockPacketAudit({control: {},repair: {}}));
});
test("all 96 installed packet applications reconstruct from the two original releases",async()=>{
	const raw=readFileSync(new URL("perl-packet-process-audit.json",url));
	assert.equal(sha256(raw),"4d8cb3de11b3a5ca1b400b81b073050139490403ab520d6679bfe831e5c48bcd");
	const {reports}=JSON.parse(raw);
	assert.equal(canonicalJson(await stockPacketAudit(reports)),raw.toString());
});
