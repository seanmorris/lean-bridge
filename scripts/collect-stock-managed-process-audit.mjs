/** @file Require canonical installed reports for every author, product and managed profile. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedProcessAudit} from "./lib/stock-managed-process-audit.mjs";

const [family,dir,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length);
const reports=await managedProcessAudit(family,async name=>{
	const raw=await readFile(join(dir,name+".json"),"utf8"),r=JSON.parse(raw);
	assert.equal(canonicalJson(r),raw);
	if(family==="jvm-workers"||family==="clr-workers")
	{
		assert.match(r.verifier,/^[0-9a-f]{40}$/u);
		const runtime=family==="jvm-workers"?"jvm":"clr";
		for(const path of ["scripts/run-candidate-"+runtime+"-worker-delivery.mjs","scripts/lib/stock-clean-exec.mjs"])
		{
			const bytes=execFileSync("git",["show",r.verifier+":"+path],{cwd: new URL("../",import.meta.url)});
			assert.equal(sha256(bytes),sha256(await readFile(new URL("../"+path,import.meta.url))),path);
		}
	}
	return r;
});
const bytes=canonicalJson(await managedProcessAudit(family,reports));
await writeFile(out,bytes,{flag: "wx"});console.log(family,reports.positions.length,"existing positions",sha256(bytes));
