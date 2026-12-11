/** @file Count only primary IDs directly exercised on an immutable product by the matching public value caller. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {valuesProduct} from "./lib/successor-native-values.mjs";

const [dir,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const cwd=fileURLToPath(new URL("..",import.meta.url)),baseline="226b7fe8db2bfef130b0587bcfabd9b218e1f759",verifier="b1d4094c311b229a27bd3c75ed7a060b9152308f",run=48874426941;
const scopes={},all=new Set(),uploads=new Set();
for(const [suite,group] of [["collections","native-collections"],["compounds","c-family-native-compounds"]])
{
	const raw=await readFile(join(dir,suite+"-hosted.json")),r=JSON.parse(raw);
	assert.deepEqual([r.product,r.verifier,r.hosted.run,r.suite],[valuesProduct,verifier,run,suite]);
	assert.ok(!uploads.has(r.hosted.upload));uploads.add(r.hosted.upload);
	const witnessed=new Set(r.rows.flatMap(s=>s.positions));assert.deepEqual([...witnessed].sort(),r.observedPositions);
	const w=JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--relocation-worklist",group],{cwd,encoding: "utf8",maxBuffer: 8<<20}));
	assert.equal(w.candidate,baseline);assert.deepEqual(w.entry.receipts,[group]);
	const attributed=w.rows.map(x=>x.id).sort();
	for(const id of attributed)
	{
		assert.ok(witnessed.has(id),"No public caller for "+id);assert.ok(!all.has(id));all.add(id);
	}
	scopes[suite]={receipt: sha256(raw),attributed};
}
await writeFile(resolve(out),canonicalJson({product: valuesProduct,baseline,run,verifier,scopes,attributed: [...all].sort()}),{flag: "wx"});
console.log(all.size+" primary frozen deployment IDs verified on this successor");
