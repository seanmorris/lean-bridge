/** @file Reinstall one authenticated language suite by name, without rebuilding Lean or the native runtime. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {isAbsolute,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {runCopied} from "../tests/helpers/copied-fixture-install.mjs";
import {languageProofOrigin,languageProofVerifier} from "./lib/installed-language-proof-origin.mjs";
import {languageProofClients,languageProofTest} from "./lib/language-proof-acceptance.mjs";
import {namedCheckedCargo} from "./lib/successor-portable-checked-cargo.mjs";
import {languageProofRustImage,runLanguageProofRust} from "./lib/language-proof-rust-runtime.mjs";
import {languageProofBounds} from "./lib/language-proof-boundaries.mjs";
const [stage,output,...rest]=process.argv.slice(2);assert.ok(stage&&output&&!rest.length);
const root=await realpath(stage),raw=await readFile(join(root,"producer.json")),producer=JSON.parse(raw);
const {comparison,hosted,...data}=producer,{profile,product}=data,c=languageProofClients[profile];assert.ok(c);
assert.equal(raw.toString(),canonicalJson(producer));assert.equal(comparison,sha256(canonicalJson(data)));
assert.deepEqual([data.verifier,data.test],[languageProofVerifier,languageProofTest]);const origin=languageProofOrigin(product,profile);
assert.deepEqual(origin.hosted,hosted);assert.equal(origin.events.at(-1),"Language proof "+profile+" paired "+comparison);
const wrap=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrap)&&wrap.every(v=>typeof v==="string")&&(!wrap.length||isAbsolute(wrap[0])));
const env=process.env,versions=profile==="ruby"?["3.3.12"]:["3.11.18","3.12.16"],script=fileURLToPath(new URL("./reinstall-language-proof-host.mjs",import.meta.url));
const rustBounds=Buffer.from(languageProofBounds.rust);
const installs=[];
for(const [i,route] of ["ordinary","reviewed"].entries())
{
	const row=data.rows[i],dir=join(root,route),handoff=join(dir,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	const rp=await readFile(join(dir,"report.json")),report=JSON.parse(rp);
	assert.equal(row.report,sha256(rp));assert.deepEqual(report.receipt,receipt);assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages,[a]=pkg.artifacts;
	assert.deepEqual([row.route,pkg.target,pkg.name,pkg.version,receipt.source.treeSha256],[route,c.target,"directprooferasure","1.0.0",c[route]]);
	for(const b of row.builds)
	{assert.equal(b.receipt,result.receiptSha256);assert.deepEqual(b.archives,pkg.artifacts);}
	const src=await readFile(join(dir,profile,"consumer."+c.ext)),invalid=await readFile(join(dir,profile,"proof-argument-negative."+c.ext));
	assert.equal(sha256(src),c.caller);assert.equal(invalid.toString(),c.invalid);
	let applications;
	if(profile==="rust")
	{
		const rust=await realpath(env.LEAN_BRIDGE_RUSTC),cargo=await realpath(env.LEAN_BRIDGE_CARGO);
		const rustc=execFileSync(rust,["--version"],{encoding: "utf8"}).trim(),manager=execFileSync(cargo,["--version"],{encoding: "utf8"}).trim();
		assert.equal(rustc,"rustc 1.90.0 (1159e78c4 2025-09-14)");assert.match(manager,/^cargo 1\.90\.0 /u);
		const sandbox=await mkdtemp(join(tmpdir(),"proof-stock-cargo-"));
		try
		{
			const witness=await namedCheckedCargo({
				root: sandbox
				, handoff
				, pkg
				, source: src
				, bounds: rustBounds
				, env: {LEAN_BRIDGE_RUSTC: rust,LEAN_BRIDGE_CARGO: cargo}
				, deps: {record: report.dependencies,path: join(dir,"dependencies",report.dependencies.archive)}
				, runInstalled: runLanguageProofRust
				, check: (app,probe)=>{assert.deepEqual([app.stderr,probe.stderr,app.stdout,probe.stdout],["","","direct-proof-rust:1005\n","0,2147483647,4294967295\n"]);return [app.stdout,probe.stdout];}
				, /**
				 * Require the Rust compiler to reject the proof-only operation.
				 *
				 * @param app - Installed Rust application directory.
				 * @param ce - Isolated environment for the offline Cargo check.
				 */
				async checkRejected(app,ce){
					await writeFile(join(app,"src/bin/forbidden.rs"),invalid,{flag: "wx"});let reason;
					await assert.rejects(()=>runCopied(cargo,["check","--offline","--locked","--bin","forbidden","--message-format=json"],app,ce),e=>{
						assert.equal(e.details?.exitCode,101);assert.ok(e.details.signal==null);
						const messages=e.details.stdout.split("\n").filter(s=>s.startsWith("{")).map(JSON.parse);
						const hits=messages.filter(m=>m.reason==="compiler-message"&&m.message?.code?.code==="E0061"&&m.message.spans.some(s=>s.is_primary&&s.file_name==="src/bin/forbidden.rs"));
						assert.equal(hits.length,1);assert.match(hits[0].message.message,/takes 1 argument but 3 arguments were supplied/u);
						reason={source: sha256(invalid),exit: 101,code: "E0061",message: hits[0].message.message};return true;
					});return reason;
				}
			});applications=[{rustc,cargo: manager,image: languageProofRustImage,...witness}];
		}finally
		{await rm(sandbox,{recursive: true});}
	}else
	{
		const binaries=profile==="python"?[env.PY311,env.PY312]:[env.LEAN_BRIDGE_RUBY];applications=[];
		for(const [j,v] of versions.entries())
		{
			const args=[...wrap,process.execPath,script,profile,dir,v,binaries[j],...profile==="ruby"?[env.LEAN_BRIDGE_GEM]:[]];
			assert.ok(binaries[j]&&isAbsolute(binaries[j]));
			const [exe,...argv]=args,trace=JSON.parse(runCleanStockApplication(exe,argv,{
				encoding: "utf8",timeout: 600000,maxBuffer: 8<<20
				, env: {PATH: "/usr/bin:/bin",LC_ALL: "C.UTF-8",LEAN_NUM_THREADS: "1",...env.TMPDIR?{TMPDIR: env.TMPDIR}:{}}}));
			assert.deepEqual([trace.profile,trace.version,trace.archive,trace.caller,trace.negative],[profile,v,a.sha256,c.caller,sha256(invalid)]);
			applications.push(trace);
		}
	}
	installs.push({route,receipt: result.receiptSha256,archive: a,applications});console.log("Verified stock proof client",profile,product,route);
}
const bytes=canonicalJson({scope: "installed-proof-free-language-signature",product,profile,producer: sha256(raw),hosted,installs});
await writeFile(resolve(output),bytes,{flag: "wx"});console.log(profile,"completed",sha256(bytes));
