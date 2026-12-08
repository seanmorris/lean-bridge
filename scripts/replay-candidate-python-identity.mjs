/** @file Recover the exact callable model and installed two-version Python traces without extracting the wheels again. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,writeFile } from "node:fs/promises";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { callbackSubtypeHostedDigest as hashFile } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { directIdentitySource,directIdentityContract,directIdentityPositions,identityRoutes } from "./lib/candidate-callable-identity.mjs";
import { assertPythonCorpusRoute } from "./lib/candidate-python-cells.mjs";

const [zip,out,...extra]=process.argv.slice(2); assert.ok(out && !extra.length,"Expected original Python ZIP and new output path");
const dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFile(new URL(n+".json",dir));
const ledger=JSON.parse(await read("ledger")),original=await read("pypi-corpus"),base=JSON.parse(original);
assert.equal(sha256(original),ledger.pythonCorpus.sha256); assert.equal(base.candidate,ledger.candidate);
const digest=await hashFile(zip); assert.equal("sha256:"+digest,ledger.pythonCorpus.digest);
const source=p=>execFileSync("git",["show",ledger.candidate+":"+p],{encoding: "utf8"});
const caller=directIdentitySource("python",source("tests/fixtures/callable-consumers/python.py"));
const leanSource=sha256(source("tests/fixtures/onboarding/callables/Callables.lean"));
const member=p=>execFileSync("unzip",["-p",zip,p],{maxBuffer: 8<<20});
assert.deepEqual(base.results.callables.map(row=>row.path),identityRoutes);
const routes=[];
for(const row of base.results.callables)
{
	assertPythonCorpusRoute(row,"callables",base.python); assert.equal(caller,row.facts.caller);
	const passes=[];
	for(const pass of ["first","second"])
	{
		const path=["callables",pass,row.path].join("/"),raw=member(path+"/model.json"),model=JSON.parse(raw);
		assert.equal(sha256(raw),row.model); assert.equal(hashBindingIr(model.bindingIr),row.bindingIr);
		assert.equal(model.bindingIrSha256,row.bindingIr); const contract=directIdentityContract(model.bindingIr);
		assert.deepEqual(contract,directIdentityPositions);
		const bytes=member(path+"/two-floor-callers.json"),trace=JSON.parse(bytes);
		assert.equal(sha256(bytes),base.relocations[path]); assert.equal(trace.caller,caller); assert.equal(trace.archive,row.archive.sha256);
		assert.deepEqual(trace.floors.map(({version,inner,interpreter,runs})=>({version,inner,interpreter,runs})),row.facts.floors);
		assert.equal(sha256(member(path+"/handoff/package-set-receipt.json")),row.receipt);
		passes.push({pass,model: sha256(raw),binding: model.bindingIrSha256,contract,trace: sha256(bytes)});
	}
	routes.push({path: row.path,archive: row.archive.sha256,receipt: row.receipt,passes});
}
const compact=canonicalJson({
	schemaVersion: 1,scope: "installed-python-direct-callable-identity"
	, candidate: ledger.candidate,source: sha256(original),zip: digest
	, caller,leanSource,routes
});
await writeFile(out,compact,{flag: "wx"}); console.log("Python direct identity: "+sha256(compact));
