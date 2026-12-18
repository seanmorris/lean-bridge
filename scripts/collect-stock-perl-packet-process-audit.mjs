/** @file Require all 96 fresh CPAN installations before writing a compact guarded packet receipt. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {packetRoutes} from "./lib/stock-perl-packet-batch.mjs";
import {stockPacketAudit} from "./lib/stock-perl-packet-process-audit.mjs";

const [root,out,...extra]=process.argv.slice(2),reports={};
assert.ok(out&&!extra.length);
for(const mode of ["control","repair"])
{
	const dir=join(root,"packets-"+mode);
	assert.deepEqual((await readdir(dir)).sort(),packetRoutes.map(parts=>parts.join("-")+".json").sort());
	reports[mode]={};
	for(const parts of packetRoutes)
	{
		const raw=await readFile(join(dir,parts.join("-")+".json"),"utf8"),r=JSON.parse(raw);
		assert.equal(canonicalJson(r),raw);reports[mode][parts.join("/")]=r;
	}
}
const receipt=await stockPacketAudit(reports,true);
assert.deepEqual(await stockPacketAudit(receipt.reports),receipt);
const bytes=canonicalJson(receipt);await writeFile(out,bytes,{flag: "wx"});
console.log("Verified and reconstructed 96 guarded offline CPAN installations",sha256(bytes));
