import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readStockPerlFinControl,stockPerlFinKeys} from "../scripts/lib/stock-perl-direct-fin-keys.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
const history=JSON.parse(read("candidate-226b7fe8/perl-direct-fin.json")),raw=read("package-repair-f3376a0/perl-direct-fin-control.json");
test("historical scalar Fin installs resolve both CPAN distributions and run both programs on every ABI and XS mode",()=>{
	assert.equal(sha256(raw),"9cb20fddf8997b8f7277e0f2432f85827d34e8e40fd208c916db8a062b3ce420");
	const r=readStockPerlFinControl(history,raw);assert.throws(()=>stockPerlFinKeys(history,r,new Set()));
	for(const v of Object.values(r.records)){assert.equal(v.stock.executions.length,4);assert.equal(v.stock.client.installs.length,8);}
});
for(const [name,edit] of Object.entries({
	"missing ABI":s=>s.executions.pop(),
	"repeated ABI":s=>s.executions[1]=s.executions[0],
	"missing XS fallback":s=>s.executions[0].client.installs.pop(),
	"missing CPAN resolution":s=>s.executions[2].resolutions.pop(),
	"same interpreter for different ABIs":s=>s.interpreters["5.38.2-unthreaded"]=s.interpreters["5.36.3-threaded"],
	"wrong archive host":s=>s.entries[0].target="c",
	"wrong runtime dependency":s=>s.entries.find(p=>p.role==="component").requires=[],
	"wrong boundary source":s=>s.executions[0].client.installs[0].probe="0".repeat(64),
	"missing relocated result":s=>s.executions[0].client.installs[1].relocated.pop(),
	"wrong XS operation":s=>s.executions[1].client.installs[0].traces.runtime.operation="generated-xs-only",
	"another module's caller":s=>s.executions[2].client.installs[1].caller="0".repeat(64)
}))test("reject independent scalar Fin control with "+name,()=>{
	const r=JSON.parse(raw),s=r.records["ordinary-source"].stock;edit(s);
	s.client.installs=s.executions.flatMap(p=>p.client.installs);
	assert.throws(()=>readStockPerlFinControl(history,Buffer.from(canonicalJson(r))));
});
