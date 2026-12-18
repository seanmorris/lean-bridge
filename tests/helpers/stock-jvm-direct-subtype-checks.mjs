/** @file Count only the four installed JVM scalar argument positions. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {installedStockJvmDirectSubtype,stockJvmDirectSubtypeKeys} from "../../scripts/lib/stock-jvm-direct-subtype-keys.mjs";
const bytes=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/maven-direct-subtype-installs.json",import.meta.url));
test("only the four direct, installed scalar argument positions qualify",()=>{
	const keys=["java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>h+"/subtype/"+r+"/parameter"));
	assert.deepEqual(installedStockJvmDirectSubtype(bytes,new Set()).sort(),keys.sort());
	assert.throws(()=>stockJvmDirectSubtypeKeys(JSON.parse(bytes),new Set(keys)));
});
for(const [what,change] of Object.entries({
	"missing compiler pass": v=>v.passes.pop()
	, "reused clean output": v=>v.passes[1].capture.output=v.passes[0].capture.output
	, "missing boundary": v=>v.stock.kotlin.pop()
	, "different installed JAR": v=>v.stock.java[0].resolution.closure[v.stock.java[0].resolution.paths[0]]="0".repeat(64)
	, "relocated output without the rejection": v=>v.stock.kotlin[1].relocated="1\n"
	, "another original caller": v=>v.stock.java[0].source=v.stock.java[1].source
	, "unrelated compiler upload": v=>v.upload.id=1
})){
	test("reject "+what,()=>{const r=JSON.parse(bytes);change(r.records["reviewed-ir"]);assert.throws(()=>stockJvmDirectSubtypeKeys(r,new Set()));});
}
