/** @file Scripting HostNull observations must load the real relocated package, not an author's API. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkScriptingNullOutput} from "../../scripts/lib/candidate-scripting-null-clients.mjs";
import {checkScriptingLanguageReceipt} from "../../scripts/lib/candidate-scripting-null-replay.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addScriptingNullCells} from "../../scripts/lib/candidate-scripting-null-cells.mjs";
import {successorNpmProduct} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {scriptingNullProducer} from "../../scripts/lib/candidate-scripting-null-replay.mjs";
import {successorScriptingNullPositions} from "../../scripts/lib/successor-scripting-null-positions.mjs";

test("a direct-file installation cannot become a stock installation by relabeling the old receipt",()=>{
	const r=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/scripting-host-null.json",import.meta.url)));
	assert.throws(()=>successorScriptingNullPositions(r));
	r.candidate=successorNpmProduct;r.verifier=scriptingNullProducer;r.scope="successor-stock-scripting-host-null";
	for(const row of r.rows)
	{
		const {route,inputs,reviewSha,builds,runs,tools}=row;
		row.comparison=sha256(canonicalJson({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,route,inputs,reviewSha,builds,runs,tools}));
	}
	assert.throws(()=>successorScriptingNullPositions(r),/Missing named pip installation/u);
});

test("a moved scripting application must load its API from the selected venv, gem or CPAN install",()=>{
	const paths={python: "venv/lib/python3.11/site-packages/lean_host_null_demo/__init__.py",ruby: "gems/gems/host-null-demo-api-1.0.0/lib/lean_bridge/host_null_demo.rb",perl: "installed/lib/perl5/LeanBridge/HostNullDemo.pm"};
	for(const [profile,path] of Object.entries(paths))
	{
		const normalized={checks: 36,api: path,[profile]: "pinned"};if(profile==="ruby") normalized.gem_root="gems/gems/host-null-demo-api-1.0.0";
		for(const root of ["/private/original","/private/moved"])
		{
			const expected={...normalized,api: root+"/"+path};if(profile==="ruby") expected.gem_root=root+"/"+normalized.gem_root;
			const check=(o,stderr="")=>checkScriptingNullOutput(profile,{stdout: JSON.stringify(o),stderr},root,"pinned");
			assert.deepEqual(check(expected),normalized);
			for(const changes of [{checks: 35},{api: root+"-sibling/"+path},{api: root+"/dir/../"+path},{[profile]: "system"}]) assert.throws(()=>check({...expected,...changes}));
			assert.throws(()=>check(expected,"warning"));if(profile==="ruby") assert.throws(()=>check({...expected,gem_root: root+"/another-gem"}));
		}
	}
});

test("scripting evidence binds the loaded file, interpreter and moved closure to the selected language package",()=>{
	const hash="a".repeat(64),other="b".repeat(64),caller="c".repeat(64),version="3.11.18",gem="gems/gems/host-null-demo-api-1.0.0-x86_64-linux";
	for(const host of ["python","ruby"])
	{
		const python=host==="python",source=python?"lean_host_null_demo/__init__.py":"lib/lean_host_null_demo.rb",v=python?version:"ruby 3.3.12 (test)";
		const path=python?"venv/lib/python3.11/site-packages/"+source:gem+"/"+source;
		const pkg={archive: hash,inner: other,fileSet: hash,sources: {[source]: other}};
		const first={api: path,checks: 36,[host]: v,...python?{}:{gem_root: gem}};
		const closure=python?{baselineSha256: other,python: version}:{receiptSha256: other,packageFileSetSha256: hash,gemspecSha256: other};
		const run={archive: hash,caller,interpreter: hash,first,relocated: first,closure: {...closure,interpreterSha256: hash,environmentSha256: hash}};
		const check=r=>checkScriptingLanguageReceipt(host,r,pkg,caller,v);
		check(run);for(const patch of [{archive: other},{caller: other},{interpreter: other},{relocated: {...first,checks: 35}},{closure: {...run.closure,...python?{python: "3.12.16"}:{packageFileSetSha256: other}}}]) assert.throws(()=>check({...run,...patch}));
		for(const api of [path+".extra",path.replace(python?"python3.11":"demo-api",python?"python3.12":"other-gem")])
		{const x={...first,api};assert.throws(()=>check({...run,first: x,relocated: x}));}
	}
});

test("a missing interpreter, XS fallback, installed API or independent build cannot earn partial scripting credit",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),raw=read("scripting-host-null"),exact=new Map();
	assert.equal(addScriptingNullCells(exact,{},()=>assert.fail("unqualified read")),0);assert.equal(addScriptingNullCells(exact,ledger,read),30);
	assert.equal(exact.size,30);assert.deepEqual([...new Set([...exact.keys()].map(k=>k.split("/")[0]))].sort(),["perl","python","ruby"]);
	const occupied=new Map([["ruby/host-null/reviewed-ir/callback-result","existing"]]);assert.throws(()=>addScriptingNullCells(occupied,ledger,read));assert.equal(occupied.size,1);
	for(const alter of [
		v=>v.runs.python.pop()
		, v=>v.runs.perl.pop()
		, v=>{v.runs.perl[3].traces.component.operation="prebuilt-xs";}
		, v=>{v.runs.perl[0].first.api=v.runs.perl[0].relocated.api="/wrong/LeanBridge/HostNullDemo.pm";}
		, v=>{v.runs.ruby.relocated.gem_root="gems/wrong";}
		, v=>{v.builds[1].receipt="f".repeat(64);}
		, v=>{v.packages.ruby.archive=v.packages.python.archive;}
	]) {
		const r=JSON.parse(raw),row=r.rows[1];alter(row);
		const {route,inputs,reviewSha,builds,runs,tools}=row;row.comparison=sha256(canonicalJson({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,route,inputs,reviewSha,builds,runs,tools}));
		const bytes=Buffer.from(canonicalJson(r)),p=ledger.scriptingHostNull,pin={...p,sha256: sha256(bytes),comparisons: {...p.comparisons,reviewed: row.comparison}};
		const empty=new Map();assert.throws(()=>addScriptingNullCells(empty,{...ledger,scriptingHostNull: pin},()=>bytes));assert.equal(empty.size,0);
	}
});
