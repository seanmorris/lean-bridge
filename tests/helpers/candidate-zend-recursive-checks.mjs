/** @file Check all wasm32 loading and lexical modes before paying for a full runtime rebuild. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import test from "node:test";
import {checkZendRecursiveCalls,zendRecursiveTitle} from "../../scripts/lib/candidate-zend-recursive-build.mjs";
import {stageZendRecursiveTest} from "../../scripts/lib/candidate-zend-recursive-stage.mjs";
import {phpWasmRecursiveCallableConsumer} from "./php-wasm-recursive-callable-fixture.mjs";
const program={actualPhpBits: 32,checks: 1130,compiledLean: true,exports: 33,fiberStartAvailable: false,installedPackage: true,primitiveChecks: 0,publicApiOnly: true,rejections: 388,seeds: 6,shapes: ["array","list","option","result","tuple","record","variant","alias","recursive"]};
test("no native PHP, missing strict call, cached browser output or missing wasm library can stand in for the complete matrix",()=>{
	const files=["browser.mjs","recursive-host.mjs","consumer.php","bundled/consumer.mjs","node_modules/php-wasm/PhpWeb.mjs","node_modules/php-wasm/vm.wasm","bundled/a.so","bundled/b.so"];
	const d=Object.fromEntries(files.map((f,i)=>[f,{bytes: i+1,sha256: String(i).repeat(64)}])),requests=files.map(path=>({path,...d[path]})),libs={"a.so": d["bundled/a.so"],"b.so": d["bundled/b.so"]};
	const rows=["node/embedded","node/composer","node/bundled","chromium/bundled"].flatMap(pair=>["startup","lazy"].flatMap(loading=>["weak","strict"].map(mode=>{
		const [realm,arrangement]=pair.split("/");return {
			realm
			, arrangement
			, loading
			, mode
			, observed: program
			, invalidStayedCold: true
			, repeatedRequests: 20
			, phases: ["ready","autoload","invalid","complete"].map(stage=>({stage,libraries: stage==="complete"||loading==="startup"?Object.keys(libs):[]})),
			...realm==="chromium"?{requests}:{},...arrangement==="composer"?{documentation: {verbatim: true,stdout: "42\n20\n42\n"}}:{}};
	})));
	assert.equal(checkZendRecursiveCalls(rows,libs,d).length,16);
	for(const change of [v=>v.pop(),v=>{v[0].observed.actualPhpBits=64;},v=>{v.at(-1).requests.pop();},v=>{v.at(-1).phases[0].libraries=Object.keys(libs);}])
{
		const altered=structuredClone(rows);change(altered);assert.throws(()=>checkZendRecursiveCalls(altered,libs,d));
}
});
test("both public PHP fixtures stay intact and only the original recursive installed case is selected",async()=>{
	const root=resolve("."),dir=await mkdtemp(join(tmpdir(),"lb-zend-recursive-preflight-")),name="php-wasm-recursive-callable-packages";
	try
{
		const path=await stageZendRecursiveTest(root,join(dir,"stage"),join(dir,"unused"));
		for(const f of ["tests/"+name+".test.mjs","tests/helpers/"+name+".mjs"])assert.deepEqual(await readFile(join(dir,"stage",f)),await readFile(join(root,f)));
		const caller=await phpWasmRecursiveCallableConsumer();assert.ok(caller.includes("foreach(['alias','plain'] as $alias)"));assert.ok(caller.includes("check(equal($recursive($tree,12),$tree))"));
		const env={...process.env,LEAN_BRIDGE_PHP_WASM_RECURSIVE_PACKAGE_TEST: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+zendRecursiveTitle+"$",path],{cwd: root,encoding: "utf8",env});
		assert.ok(tap.includes("ok 1 - "+zendRecursiveTitle+" # SKIP"));assert.match(tap,/^# tests 1$/mu);assert.match(tap,/^# skipped 1$/mu);
}finally
{await rm(dir,{recursive: true});}
});
