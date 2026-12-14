/** @file Exercise complete actual installed callback receipts and reject ambiguous, incomplete or inflated acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {installedStockCallbackCases} from "../scripts/lib/stock-zend-callback-keys.mjs";
import {checkStockCallbackSuite} from "../scripts/lib/stock-zend-callback-evidence.mjs";
import {checkCallbackCompilerTap,stockCallbackHostSpec} from "../scripts/lib/stock-zend-callback-hosted.mjs";
const read=file=>readFileSync(new URL("../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
test("complete original/repaired stock installs admit six Fin/Tile and four Subtype callback sites, without credit for other direct or resource contracts",async()=>{
	const ids=await installedStockCallbackCases(read,new Set());assert.equal(ids.length,10);assert.equal(ids.filter(k=>k.startsWith("php-wasm/fin/")).length,6);assert.equal(ids.filter(k=>k.startsWith("php-wasm/subtype/")).length,4);assert.ok(ids.every(k=>/\/(?:callback-parameter|callback-result|field)$/u.test(k)));assert.equal(new Set(ids).size,10);await assert.rejects(installedStockCallbackCases(read,new Set(ids)));
});
for(const suite of ["fin","subtype"])
{
	const raw=read("zend-callback-"+suite+"-installs.json");for(const [name,edit]of Object.entries({
		"wrong original compiler packet": r=>r.control.stage="0".repeat(64)
		, "wrong repaired compiler packet": r=>r.repair.stage="0".repeat(64)
		, "unrelated successful job": r=>r.repair.provenance.hosted.job=1
		, "another source review": r=>r.reference="0".repeat(64)
		, "missing repaired author": r=>delete r.repair.routes["reviewed-ir"]
		, "another compiler record": r=>r.repair.routes["ordinary-source"].compiler="0".repeat(64)
		, "reused old application observations": r=>r.repair.routes["ordinary-source"].execution=r.control.routes["ordinary-source"].execution
		, "missing browser context": r=>r.repair.routes["ordinary-source"].execution.stock.installed.original.executions.pop()
		, "wrong callback refusal": r=>r.repair.routes["reviewed-ir"].execution.stock.installed.boundary.executions[0].observation.probes[0].outcome="wrong"
		, "manual shared-runtime wiring": r=>{const stock=r.repair.routes["ordinary-source"].execution.stock;stock.npm.direct[Object.keys(stock.npm.packages).find(n=>n.includes("runtime"))]="1.0.0";}
		, "lost relocation": r=>r.control.routes["reviewed-ir"].execution.stock.relocated="0".repeat(64)
		, "different program": r=>r.repair.routes["reviewed-ir"].execution.stock.installed.original.program="0".repeat(64)
		, "missing loader phases": r=>r.repair.routes["ordinary-source"].execution.stock.installed.boundary.phases="0".repeat(64)
	}))test(suite+" rejects "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>checkStockCallbackSuite(r,suite));});
}
test("the terminal TAP parser rejects partial, duplicated, skipped and failed preflight transcripts",()=>{
	// Parser-format unit fixture only: it is never an execution receipt or installed evidence.
	const format="TAP version 13\n"+Array.from({length: 64},(_,i)=>"ok "+(i+1)+" - parser fixture\n").join("")+"1..64\n# tests 64\n# pass 64\n# fail 0\n# skipped 0\n# todo 0\n";checkCallbackCompilerTap(Buffer.from(format));for(const text of [format.replace("ok 64 - parser fixture\n",""),format.replace("ok 64 -","ok 63 -"),format.replace("# fail 0","# fail 1"),format.replace("# skipped 0","# skipped 1"),format.replace("1..64","1..65"),"preamble\n"+format])assert.throws(()=>checkCallbackCompilerTap(Buffer.from(text)));
});
test("a successful-looking one-suite hosted log cannot qualify two installed suites",()=>{
	const fin="Verified independently installed callback suite "+"1".repeat(64)+" (6 exact positions)",sub="Verified independently installed callback suite "+"2".repeat(64)+" (4 exact positions)";assert.deepEqual(stockCallbackHostSpec.checkOrder([fin,sub]).comparison,{fin: "1".repeat(64),subtype: "2".repeat(64)});for(const events of [[fin],[sub,fin],[fin,fin],[fin,sub,sub]])assert.throws(()=>stockCallbackHostSpec.checkOrder(events));
});
test("altering a pinned raw verification receipt prevents any installed credit",async()=>{
	const changed=JSON.parse(read("zend-callback-verification.json"));changed.handoffs=1;await assert.rejects(installedStockCallbackCases(name=>name==="zend-callback-verification.json"?Buffer.from(canonicalJson(changed)):read(name),new Set()));
});
