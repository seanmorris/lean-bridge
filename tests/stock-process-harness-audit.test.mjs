/** @file Exercise real terminal process failures and keep stock-runtime boundary discovery separate from installed acceptance. */
import assert from "node:assert/strict";
import {copyFile,mkdtemp,mkdir,open,readFile,readdir,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import "./helpers/stock-direct-process-audit-tests.mjs";
import "./helpers/stock-exact-install-audit-tests.mjs";
import {runCleanStockApplication} from "../scripts/lib/stock-clean-exec.mjs";
import {runInstalledJvm} from "../scripts/lib/stock-jvm-application.mjs";
import {runTicketJvm} from "../scripts/lib/repaired-jvm-recursive-installs.mjs";
import {checkTicketTap} from "../scripts/lib/stock-ticket-tap.mjs";
import {runCorpusApplication,runSdkApplication} from "./helpers/installed-sdk-application.mjs";
import {runNativeApplication,runNativeTool,runPythonEffectClient} from "./helpers/native-effect-consumers.mjs";
import {pythonWorkerBehavior,runPythonWorkerClient} from "../scripts/lib/candidate-python-worker-client.mjs";
import {runOfflineLinuxConsumer} from "../scripts/lib/repaired-perl-tariff-container.mjs";
import {runCpanConsumer,runTariffConsumer} from "../scripts/lib/repaired-perl-corpus-worker.mjs";
import {inspectStockHarnessSource,inventoryStockHarness,packageRepairHarnessRoots} from "../scripts/lib/stock-harness-inventory.mjs";
import {reconcileProcessGroups,requireCompleteProcessAudit,verifiedProcessCases} from "../scripts/lib/stock-process-reconciliation.mjs";
import {originalProcessGroups} from "../scripts/lib/stock-original-process-groups.mjs";
import {assertRelocatedPackageSet,checkedPackageSetVerification,createPackageSetHandoff} from "./helpers/package-set.mjs";

test("a relocated receipt cannot hide a diagnostic after the real verifier prints success",async t=>{
	const {root,receipt}=await createPackageSetHandoff(t);
	assert.deepEqual(await assertRelocatedPackageSet(t,root),receipt);
	const dir=await mkdtemp(join(tmpdir(),"late-verifier-"));
	t.after(()=>rm(dir,{recursive: true,force: true}));
	const wrapper=join(dir,"verify.mjs"),cli=new URL("../scripts/lean-bridge.mjs",import.meta.url);
	await writeFile(wrapper,'import '+JSON.stringify(cli.href)+';process.on("exit",()=>console.error("late verifier failure"));');
	await assert.rejects(assertRelocatedPackageSet(t,root,wrapper),/Unexpected verifier diagnostic: late verifier failure/u);
});

test("a verification response must confirm local verification without claiming signed provenance",()=>{
	const result={verificationType: "local-package-set",verified: true,authenticated: false};
	const ok={command: "verify",status: "ok",exitCode: 0,diagnostics: [],result};
	const read=response=>checkedPackageSetVerification({stdout: JSON.stringify(response),stderr: ""});
	assert.deepEqual(read(ok),ok);
	for(const bad of [{command: "build"},{status: "error"},{exitCode: 1},{diagnostics: ["ignored"]}])
		assert.throws(()=>read({...ok,...bad}),assert.AssertionError);
	for(const bad of [{verified: false},{authenticated: true},{verificationType: "signed-archive"}])
		assert.throws(()=>read({...ok,result: {...result,...bad}}),assert.AssertionError);
});

test("process receipts index installed cases once without claiming the remainder",()=>{
	const installed=["node/a","node/b","php/c"];
	const groups=new Map([["first",["node/a"]],["second",["node/a","php/c"]]]);
	const sources={groups,original: new Map([["strict",["node/b"]]])};
	const report=reconcileProcessGroups(installed,sources,true);
	assert.deepEqual(report.overlaps,{"node/a": ["first","second"]});
	assert.deepEqual([report.indexed,report.notIndexed,report.other],[2,1,["node/b"]]);
	assert.deepEqual(report.profiles.node,{indexed: 1,notIndexed: 1,original: 1,unclassified: 0});
	assert.deepEqual([report.original,report.remaining,report.originalCases], [1,[],{strict: ["node/b"]}]);
	assert.equal(reconcileProcessGroups(installed,sources).other,undefined);
	const original=new Map();
	assert.deepEqual(reconcileProcessGroups(installed,{groups,original},true).remaining,["node/b"]);
	for(const ids of [[],["node/a","node/a"],["node/proof/ordinary-source/result"],"a".repeat(64)])
		assert.throws(()=>reconcileProcessGroups(installed,{groups: new Map([["bad",ids]]),original}),assert.AssertionError);
	for(const ids of [[],["node/a"],["node/b","node/b"],["unknown"]])
		assert.throws(()=>reconcileProcessGroups(installed,{groups,original: new Map([["bad",ids]])}),assert.AssertionError);
});
test("an arbitrary list cannot claim installed cases without the matching process evidence",async()=>{
	const forged={positions: ["perl/fin/ordinary-source/parameter"]};
	for(const name of ["invented","constructor","__proto__"])
		await assert.rejects(verifiedProcessCases(name,forged),/Unknown process audit/u);
	for(const name of [
		"portable-direct-fin","managed-envelope","zend-gauge","perl-packet"
		, "composer","npm-corpus","npm-signature","npm-exchange","nuget-path"
		, "oracle","perl-worker","rust","wit"
	])
		await assert.rejects(verifiedProcessCases(name,forged));
});

test("release process coverage rejects gaps, overlaps and a different installed matrix size",()=>{
	const installed=["node/a","python/b","php/c"];
	const groups=new Map([["current",["node/a","php/c"]]]);
	const original=new Map([["strict",["python/b"]]]);
	const report=()=>reconcileProcessGroups(installed,{groups,original});
	requireCompleteProcessAudit(report(),3);
	assert.throws(()=>requireCompleteProcessAudit(report(),4),/installed matrix/u);
	groups.set("duplicate",["php/c"]);
	assert.throws(()=>requireCompleteProcessAudit(report(),3),/Overlapping process audits: php\/c/u);
	groups.delete("duplicate");
	original.clear();
	assert.throws(()=>requireCompleteProcessAudit(report(),3),/Missing process evidence: python=1/u);
});

test("original process groups use verified receipts without double-counting Cargo array fields",async()=>{
	const read=name=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
	const original=await originalProcessGroups(read);
	assert.deepEqual([...original].map(([name,ids])=>[name,ids.length]),[
		["cargo-corpus",220]
		, ["cargo-direct",4]
		, ["rust-collections",40]
		, ["rust-proof",4]
		, ["rust-direct-subtype",2]
		, ["systems-host-null",40]
	]);
	assert.equal(new Set([...original.values()].flat()).size,310);
	assert.ok(original.get("rust-direct-subtype").every(id=>id.startsWith("rust/subtype/")&&id.endsWith("/parameter")));
	await assert.rejects(originalProcessGroups(file=>read(file==="rust-collections.json"?"rust-collections-control.json":file)),assert.AssertionError);
});
const run=(source,options={})=>runCleanStockApplication(process.execPath,["-e",source],{env: {PATH: "/no-author-tools"},...options});
test("a clean real child returns unchanged stdout",()=>assert.equal(run('process.stdout.write("application output\\n")'),"application output\n"));
test("a real zero-exit shutdown diagnostic cannot hide behind correct-looking stdout",()=>assert.throws(()=>run('process.on("exit",()=>process.stderr.write("ignored shutdown error\\n"));process.stdout.write("ok")'),/stock application emitted diagnostics/u));
test("installed JVM applications reject even whitespace at shutdown and keep the original stream budgets",async()=>{
	const execute=(end,limit)=>runInstalledJvm(process.execPath,["-e",'console.log("complete");'+end],process.cwd(),{PATH: "/no-tools"},limit);
	assert.equal(await execute(""),"complete");
	for(const line of ["late failure","\n"," "])
		await assert.rejects(execute('process.on("exit",()=>process.stderr.write('+JSON.stringify(line)+'))'),/Unexpected JVM diagnostic/u);
	await assert.rejects(execute("process.exitCode=3"),{code: 3});
	await assert.rejects(execute("",4),{code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER"});
	for(const [path,count] of [["tests/helpers/jvm-host-installed.mjs",3],["scripts/lib/candidate-jvm-field-observer.mjs",1]])
	{
		const {guardCalls}=inspectStockHarnessSource(path,await readFile(path,"utf8"));
		assert.equal(guardCalls.filter(site=>site.api==="runInstalledJvm"&&site.stderr==="require-empty").length,count,path);
	}
});

test("installed corpus output cannot hide diagnostics at exit, even without recording a receipt",async()=>{
	const source='console.log(JSON.stringify([process.argv[1],process.env.PATH]));';
	const run=end=>runCorpusApplication(process.execPath,["-e",source+end,"request.json"],process.cwd(),{PATH: "/no-tools"});
	assert.deepEqual(await run(""),{code: 0,stdout: '["request.json","/no-tools"]\n',stderr: ""});
	for(const late of ["late failure"," ","\n"])
		await assert.rejects(run('process.on("exit",()=>process.stderr.write('+JSON.stringify(late)+'))'),/Unexpected diagnostic/u);
	await assert.rejects(run("process.exitCode=2"),/exited with status 2/u);
});
test("an installed Fin preload cannot hide shutdown diagnostics behind valid output",async t=>{
	const {runReviewedFinWasmEntryNodeOutput}=await import("./helpers/reviewed-fin-wasm-entry-producer.mjs");
	const dir=await mkdtemp(join(tmpdir(),"fin-preload-"));
	t.after(()=>rm(dir,{recursive: true,force: true}));
	await writeFile(join(dir,"consumer.mjs"),'console.log(JSON.stringify({checks: 42}));');
	const preload=join(dir,"entry-preload.mjs");
	await writeFile(preload,"");
	assert.equal(await runReviewedFinWasmEntryNodeOutput(dir,"consumer.mjs"),'{"checks":42}\n');
	await writeFile(preload,'process.on("exit",()=>console.error("late failure"));');
	await assert.rejects(runReviewedFinWasmEntryNodeOutput(dir,"consumer.mjs"),/Unexpected diagnostic.*late failure/u);
	await assert.rejects(runCorpusApplication(process.execPath,["-e","setInterval(()=>{},1000)"],dir,{},100),{code: "build-timeout"});
});
test("npm application checks cover both load orders, workers and emitted TypeScript",async()=>{
	for(const [name,entries] of [
		["javascript-wasm-task-cli-harness",["run.mjs","worker.mjs"]]
		, ["javascript-host-package-flow",["run.mjs","reverse.mjs"]]
		, ["component-scalar-install",["run.mjs","index.js"]]
		, ["dependent-fin-javascript-install",["index.mjs","dist/index.js"]]
	]) {
		const path="tests/helpers/"+name+".mjs";
		const {guardCalls}=inspectStockHarnessSource(path,await readFile(path,"utf8"));
		for(const file of entries)
			assert.ok(guardCalls.some(site=>site.api==="runCorpusApplication"&&site.stderr==="require-empty"
				&&site.call.includes(JSON.stringify(file))),path+" "+file);
	}
	const path="tests/helpers/reviewed-fin-wasm-install.mjs";
	const source=await readFile(path,"utf8");
	const {guardCalls}=inspectStockHarnessSource(path,source);
	assert.match(source,/for\(const \[profile, entry\] of \[\["node-javascript", "index.mjs"\], \["node-typescript", "dist\/index.js"\]\]\)/);
	assert.ok(guardCalls.some(site=>site.api==="runCorpusApplication"&&site.stderr==="require-empty"
		&&site.call.includes("process.execPath, [entry]")),path);
});
test("corpus applications use the checked launcher for initial and repeated observations",async()=>{
	for(const [profile,commands] of [
		["node",["process.execPath, [program"]]
		, ["native",["interpreter","ruby","perl","perl"]]
		, ["c-family",["executable","executable"]]
		, ["rust",["executable","executable"]]
		, ["dotnet",["runtimeHost"]],["wit",["executable"]],["jvm",["runtimeJava"]]
	]) {
		const path="tests/helpers/type-corpus-"+profile+".mjs";
		const {guardCalls}=inspectStockHarnessSource(path,await readFile(path,"utf8"));
		const sites=guardCalls.filter(site=>site.api==="runCorpusApplication"&&site.stderr==="require-empty");
		assert.equal(sites.length,commands.length,path);
		for(const [index,command] of commands.entries())
			assert.ok(sites[index].call.startsWith("runCorpusApplication("+command),path+": "+sites[index].call);
	}
});
test("native SDK programs reject shutdown diagnostics after successful public output",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"stock-sdk-terminal-"));
	t.after(()=>rm(dir,{recursive: true,force: true}));
	const program=join(dir,"application");
	await writeFile(program,`#!/bin/sh
trap 'printf "%s" "$LATE" >&2' EXIT
printf 'passed\\n'
exit "$STATUS"
`,{mode: 0o700});
	const env={PATH: "/no-build-tools",STATUS: "0"};
	assert.equal(await runSdkApplication(program,dir,env),"passed\n");
	for(const LATE of ["late failure"," ","\n"])
		await assert.rejects(runSdkApplication(program,dir,{...env,LATE}),/Unexpected diagnostic/u);
	await assert.rejects(runSdkApplication(program,dir,{...env,STATUS: "2"}),/exited with status 2/u);
	await assert.rejects(runSdkApplication(program,dir,env,4),/exceeded the 4-byte/u);
});
test("documented C and C++ consumer tests expose each SDK check to process discovery",async()=>{
	const roots=await packageRepairHarnessRoots(process.cwd());
	for(const [file,count] of [
		["helpers/c-task-consumer",2],["helpers/cpp-task-installed",1]
		, ["helpers/task-integer-installed",2],["helpers/resource-task-installed",1]
		, ["native-c-family.test",2],["native-c-copied.test",3]
		, ["helpers/c-gmp-faults",1]
	]) {
		const path="tests/"+file+".mjs";
		const entry=file==="helpers/c-task-consumer"?"tests/helpers/c-task-installed.mjs"
			: file==="helpers/c-gmp-faults"?"tests/native-c-copied.test.mjs":path;
		assert.ok(roots.includes(entry),entry);
		const {guardCalls}=inspectStockHarnessSource(path,await readFile(path,"utf8"));
		assert.equal(guardCalls.filter(site=>site.api==="runSdkApplication"&&site.stderr==="require-empty").length,count,path);
	}
});
test("tool progress never authorizes a diagnostic from an installed client",async()=>{
	const call=(launch,source,limit)=>launch(process.execPath,["-e",source],process.cwd(),{PATH: "/no-tools"},limit);
	const clean='console.log("complete")',late=clean+';process.on("exit",()=>process.stderr.write("late failure"))';
	assert.equal(await call(runNativeTool,late),"complete");
	assert.equal(await call(runNativeApplication,clean),"complete");
	await assert.rejects(call(runNativeApplication,late),/late failure/u);
	await assert.rejects(call(runNativeApplication,clean+';process.exitCode=3'),error=>error.cause.code===3);
	await assert.rejects(call(runNativeApplication,'setInterval(()=>{},1000)',100),/wall-clock limit 100 ms/u);
});

test("stock discovery separates imported and historical tool calls from checked clients",()=>{
	const code=[
		'import {runNativeTool as build,runNativeApplication as app} from "./native-effect-consumers.mjs";'
		, 'import * as tools from "./native-effect-consumers.mjs";'
		, 'import {runNativeTool as fake} from "./other/native-effect-consumers.mjs";'
		, 'const {runNativeTool: prior}=await inputs.load("tests/helpers/native-effect-consumers.mjs");'
		, 'build("cc",[]); tools.runNativeTool("npm",[]); prior("mvn",[]); fake("bad",[]); app("client",[]);'
	].join("\n");
	const report=inspectStockHarnessSource("tests/helpers/test.mjs",code);
	assert.deepEqual(report.toolCalls.map(site=>site.executable),["cc","npm","mvn"]);
	assert.deepEqual(report.guardCalls.map(site=>site.executable),["client"]);
	assert.deepEqual(report.launches,[]);
});

test("Ticket rejects a zero-exit test worker diagnostic even when Node moves it to TAP stdout",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"ticket-tap-"));
	t.after(()=>rm(dir,{recursive: true,force: true}));
	const file=join(dir,"example.mjs");
	await writeFile(file,'import test from "node:test";test("ticket",()=>{});if(process.env.NOISY)process.on("exit",()=>console.error("shutdown warning"));');
	const launch=env=>runCleanStockApplication(process.execPath,["--test","--test-reporter=tap",file],{env});
	const clean=launch({});
	checkTicketTap(clean,"ticket");
	const noisy=launch({NOISY: "1"});
	assert.match(noisy,/^# shutdown warning$/mu);
	assert.throws(()=>checkTicketTap(noisy,"ticket"),/unexpected Ticket test diagnostic/u);
	const jvm={ordinary: "0".repeat(64),reviewed: "1".repeat(64),handoffs: dir};
	const reports=clean.replace("\n1..1\n","\n# ordinary: "+jvm.ordinary+"\n# reviewed: "+jvm.reviewed+"\n# Handoffs: "+dir+"\n1..1\n");
	checkTicketTap(reports,"ticket",jvm);
	assert.throws(()=>checkTicketTap(reports,"ticket",{...jvm,reviewed: jvm.ordinary}),/unexpected Ticket test diagnostic/u);
});

test("Ticket runtime transport cannot replace a class, switch route or inject a JAR",()=>{
	const jars=["tariff-quotes-1.0.0.jar","kotlin-stdlib-2.2.0.jar","annotations-13.0.jar"];
	const invalid=(route,files,main)=>assert.throws(()=>runTicketJvm("unused","unused",route,files,main),assert.AssertionError);
	invalid("../ordinary",jars,"JavaApplication");
	invalid("reviewed",[...jars,"extra.jar"],"JavaApplication");
	invalid("ordinary",jars,"Other");
});

test("Ticket Docker diagnostics stop the rehearsal before a successful reply can advance it",async t=>{
	const root=await mkdtemp(join(tmpdir(),"ticket-docker-guard-"));
	t.after(()=>rm(root,{recursive: true,force: true}));
	const container="a".repeat(64),dest=join(root,"ticket.json");
	await writeFile(join(root,"docker"),`#!${process.execPath}
const fs=process.getBuiltinModule("node:fs");
fs.appendFileSync(process.env.LOG, process.argv[2]+"\\n");
console.log(JSON.stringify([{Id:process.argv[3],State:{Running:true},HostConfig:{NetworkMode:"none",Privileged:false,NanoCpus:1e9},
Mounts:[],Config:{Labels:{"leanbridge.suite":"vo1224-managed-ticket"}}}]));
process.on("exit",()=>console.error("shutdown"));
`,{mode: 0o700});
	const env={PATH: root,LOG: join(root,"commands"),LEAN_BRIDGE_TICKET_REPLAY_CONTAINER: container};
	assert.throws(()=>runCleanStockApplication(process.execPath,["scripts/rehearse-managed-ticket-installs.mjs",root,dest],{env}),/stock application emitted diagnostics/u);
	assert.equal(await readFile(env.LOG,"utf8"),"inspect\n");
	await assert.rejects(readFile(dest),{code: "ENOENT"});
});

test("Ticket exchange distinguishes JVM build progress from public JVM and PHP executions",async()=>{
	for(const [name,command] of [["jvm-function-fields-installed","java"],["php-application-client","php"]])
	{
		const file="tests/helpers/"+name+".mjs";
		const {guardCalls,toolCalls}=inspectStockHarnessSource(file,await readFile(file,"utf8"));
		assert.equal(guardCalls.filter(site=>site.stderr==="require-empty"&&site.call.includes("("+command+",")).length,2,name);
		assert.ok(!toolCalls.some(site=>site.call.includes("("+command+",")),name);
		if(command==="java")assert.ok(toolCalls.some(site=>site.call.includes("K2JVMCompiler")));
	}
});

test("shared captures are review sites, not checked applications or raw launches",()=>{
	const code=[
		'import {runCopied as execute} from "./copied-fixture-install.mjs";'
		, 'import * as copied from "./copied-fixture-install.mjs";'
		, 'import {processBuildRunner as runner} from "../../src/build/process-runner.mjs";'
		, 'import * as build from "../../src/build/process-runner.mjs";'
		, 'const {runCopied: replay}=await load("tests/helpers/copied-fixture-install.mjs");'
		, 'const {processBuildRunner: old}=await inputs.load("src/build/process-runner.mjs");'
		, 'execute("one");copied.runCopied("two");replay("three");'
		, 'runner.capture(opts);build.processBuildRunner.capture(opts);old.capture(opts);'
		, 'install(async ({runCopied: injected})=>injected("four"));'
		, 'import {runCopied} from "./other.mjs";runCopied("unrelated");'
		, 'other.capture(opts);runner.other(opts);execute.capture(opts);'
	].join("\n");
	const report=inspectStockHarnessSource("tests/helpers/test.mjs",code);
	assert.deepEqual(report.captureCalls.map(site=>site.launcher),[
		"execute","copied.runCopied","replay","runner.capture"
		, "build.processBuildRunner.capture","old.capture","injected"
	]);
	assert.ok(report.captureCalls.every(site=>site.stderr==="caller-must-check"));
	assert.deepEqual([...report.guardCalls,...report.toolCalls,...report.launches],[]);
	const local=inspectStockHarnessSource("tests/helpers/copied-fixture-install.mjs",
		'export const runCopied=()=>{};runCopied("app");');
	assert.equal(local.captureCalls.length,1);
});

test("installed client calls do not use the compiler and installer output policy",async()=>{
	const clients=[
		["c-host-packages","file,[]"]
		, ["dotnet-host-installed","Client.dll"]
		, ["javascript-ledger-delivery","compiled/consumer.mjs"]
		, ["javascript-host-record-installed","./calls.mjs","typed.mjs"]
		, ["threaded-npm-consumer-matrix","node.mjs","typed.mjs"]
		, ["javascript-callback-io-delivery","compiled/consumer.mjs"]
		, ["javascript-wasm-callback-io-installed","consume.mjs","worker.mjs"]
		, ["javascript-host-object-positions","process.execPath,args,app,env,90000"]
		, ["javascript-immediate-installed","node.mjs","shutdown.mjs","consumer.mjs"]
		, ["javascript-threaded-delivery-clients","installed-delivery.mjs"]
		, ["typescript-receiver-lifetime-installed","client.mjs"]
		, ["typescript-ticket-positions-installed","ticket.mjs","field.mjs"]
		, ["native-immediate-dotnet","program,mode"]
		, ["native-immediate-jvm","classpath,main,mode"]
		, ["native-immediate-perl","consumer.pl"]
		, ["npm-candidate-consumer",'n+".mjs"']
		, ["npm-five-installed","./calls.mjs","typed.mjs"]
		, ["php-host-task-installed","client.php"]
		, ["php-wasm-tariff-installed","installed-node.mjs"]
		, ["python-host-record-installed","consumer.py"]
		, ["rust-host-record-installed","app.bin"]
	];
	for(const [name,...commands] of clients)
	{
		const path="tests/helpers/"+name+".mjs";
		const {guardCalls,toolCalls}=inspectStockHarnessSource(path,await readFile(path,"utf8"));
		for(const command of commands)
		{
			const matches=site=>site.call.replace(/\s+/gu,"").includes(command);
			assert.ok(guardCalls.some(site=>site.stderr==="require-empty"&&matches(site)),path+" "+command);
			assert.ok(!toolCalls.some(matches),path+" "+command);
		}
	}
});

test("both CPAN workers reject a wrapper that prints valid JSON but fails at shutdown",t=>{
	const env=process.env;
	for(const key of ["LEAN_BRIDGE_TARIFF_REPLAY_IMAGE","LEAN_BRIDGE_PERL_RUNNER_JSON"])
	{
		const previous=env[key];
		t.after(()=>{
			if(previous===undefined)delete env[key];
			else env[key]=previous;
		});
		delete env[key];
	}
	for(const worker of [runCpanConsumer,runTariffConsumer])
	{
		const script='process.stdout.write(JSON.stringify({ok:true}));';
		env.LEAN_BRIDGE_PERL_RUNNER_JSON=JSON.stringify([process.execPath,"-e",script]);
		assert.deepEqual(worker(),{ok: true});
		env.LEAN_BRIDGE_PERL_RUNNER_JSON=JSON.stringify([process.execPath,"-e",script+'process.on("exit",()=>process.stderr.write("late diagnostic"));']);
		assert.throws(()=>worker(),/stock application emitted diagnostics/u);
	}
});
test("Python worker relocation rejects an exit diagnostic after valid JSON but tolerates installer progress",async()=>{
	const root=await mkdtemp(join(tmpdir(),"lb-worker-shutdown-"));
	try
	{
		const report={observed: pythonWorkerBehavior,python: [3,11,16],installed: {}};
		for(const noisy of [false,true])
		{
			const interpreter=join(root,noisy?"noisy.cjs":"clean.cjs");
			const source=[
				"#!"+process.execPath
				, 'if(process.argv.includes("pip")){process.stderr.write("installer progress");process.exit(0);}'
				, 'if(!process.argv.includes("public.py"))process.exit(2);'
				, "process.stdout.write("+JSON.stringify(JSON.stringify(report))+");"
				, noisy?'if(process.cwd().endsWith("/relocated"))process.on("exit",()=>process.stderr.write("late exception"));':""
			];
			await writeFile(interpreter,source.join("\n"),{mode: 0o700});
			const result=runPythonWorkerClient(interpreter,"311",[root,root],{});
			if(noisy)await assert.rejects(result,/stock application emitted diagnostics/u);
			else assert.deepEqual((await result).report,report);
		}
	}
	finally
	{await rm(root,{recursive: true});}
});
test("nonzero exit, signal, spawn error and timeout all reject",()=>{
	assert.throws(()=>run('process.stdout.write("ok");process.exit(7)'));assert.throws(()=>run('process.stdout.write("ok");process.kill(process.pid,"SIGTERM")'));assert.throws(()=>runCleanStockApplication("/nonexistent/lean-bridge-stock-application",[]));assert.throws(()=>run('setInterval(()=>{},1000)',{timeout: 80}));
});
test("stdin requests and independent stdout/stderr capture survive the strict guard",async()=>{
	const source='process.stdin.setEncoding("utf8");let value="";process.stdin.on("data",v=>value+=v);process.stdin.on("end",()=>process.stdout.write(value));';assert.equal(run(source,{input: "exact request\n"}),"exact request\n");assert.throws(()=>run(source,{input: "request",stdio: "inherit"}));const dir=await mkdtemp(join(tmpdir(),"lb-stock-stdin-test-"));let fd;try
	{
		const path=join(dir,"request");await writeFile(path,"streamed request\n");fd=await open(path);assert.equal(run(source,{stdio: [fd.fd,"pipe","pipe"]}),"streamed request\n");
	}finally
	{await fd?.close();await rm(dir,{recursive: true});}
});
test("the offline transport rejects a late container diagnostic even after valid JSON",async()=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-stock-transport-test-")),path=process.env.PATH;
	try
	{
		// Exercise the real tar/descriptor handoff with a stand-in for the Docker CLI.
		const docker=join(dir,"docker");
		await writeFile(docker,`#!${process.execPath}
const input=process.getBuiltinModule("node:fs").readFileSync(0);
if(!input.length)process.exit(2);
console.log(JSON.stringify({ok:true}));
if(process.argv.at(-1)==="noisy")process.on("exit",()=>console.error("shutdown"));
`,{mode: 0o700});
		process.env.PATH=dir+":"+path;
		const invoke=mode=>runOfflineLinuxConsumer("/worker.mjs",[mode],[docker],"sha256:"+"a".repeat(64),384);
		assert.deepEqual(invoke("clean"),{ok: true});
		assert.throws(()=>invoke("noisy"),/stock application emitted diagnostics/u);
	}
	finally
	{
		process.env.PATH=path;
		await rm(dir,{recursive: true});
	}
});
test("boundary discovery recognizes named aliases, namespaces, default imports and promisified executors without executing the source",()=>{
	const source='import {execFileSync as call,execFile as execute} from "node:child_process";import * as cp from "child_process";import child from "node:child_process";import {promisify as makeAsync} from "node:util";const run=makeAsync(execute);function application(){call("client",[]);cp.spawnSync("other",[]);child.fork("worker");}await run("interpreter",[]);';const result=inspectStockHarnessSource("scripts/stock-fixture.mjs",source);assert.deepEqual(result.launches.map(v=>v.api),["execFileSync","spawnSync","fork","execFile"]);assert.deepEqual(result.launches.map(v=>v.owner),["application","application","application",null]);for(const site of result.launches)assert.match(site.sha256,/^[a-f0-9]{64}$/u);
});
test("discovery follows executable helper references, not arbitrary historical source citations, and exposes computed module loaders",()=>{
	const source='import "./real.mjs";export {x} from "./exported.mjs";await load("tests/helpers/actual.mjs");new URL("../worker.mjs",import.meta.url);const old="scripts/a-historical-test.mjs";await load(prefix+name);await import(computed);';const v=inspectStockHarnessSource("scripts/stock-fixture.mjs",source);assert.deepEqual(v.references,["../worker.mjs","./exported.mjs","./real.mjs","tests/helpers/actual.mjs"]);assert.equal(v.dynamic.length,2);assert.ok(v.dynamic.every(d=>d.line===1));
});
test("discovery follows Node command arguments and sibling verifier scripts without treating citations as commands",()=>{
	const source=[
		'import {execFileSync as invoke} from "node:child_process";'
		, 'const checker="scripts/validate.mjs", citation="scripts/unused.mjs";'
		, 'invoke(process.execPath,[checker,"--check"]);'
		, 'run(process.execPath,[join(repo,"scripts/check-fields.mjs")]);'
		, 'run("./collect-applications.mjs",[dir]);'
		, 'invoke("git",["show","scripts/quoted.mjs"]);'
	].join("\n");
	const result=inspectStockHarnessSource("scripts/stock-example.mjs",source);
	assert.deepEqual(result.references,["./collect-applications.mjs","scripts/check-fields.mjs","scripts/validate.mjs"]);
	assert.equal(result.launches.length,2);
});

test("discovery follows computed Node dispatch without running selectors or assigning sibling data files",()=>{
	const source=[
		'import {execFile as execute,execFileSync as invoke} from "node:child_process";'
		, 'import {promisify as wrap} from "node:util";'
		, 'for(const suite of ["first","second"]){'
		, '  const target="scripts/probe-"+suite+".mjs";'
		, '  invoke(process.execPath,[join(repo,target)]);'
		, '}'
		, 'const scripts=fileURLToPath(new URL("./",import.meta.url));'
		, 'const launch=(name,...opts)=>invoke(process.execPath,[join(scripts,name+".mjs"),...opts]);'
		, 'launch("read-"+(choose()?"a":other?"b":"c"),"ignored.mjs");'
		, 'invoke(process.execPath,[join(dirname(fileURLToPath(import.meta.url)),"sibling.mjs")]);'
		, 'await wrap(execute)("cargo",["fetch"]);'
		, 'invoke("git",["show","scripts/not-a-command.mjs"]);'
	].join("\n");
	const discovered=inspectStockHarnessSource("scripts/stock-example.mjs",source);
	assert.deepEqual(discovered.references,[
		"./read-a.mjs","./read-b.mjs","./read-c.mjs","./sibling.mjs"
		, "scripts/probe-first.mjs","scripts/probe-second.mjs"
	]);
	assert.deepEqual(discovered.launches.map(site=>site.api),["execFileSync","execFileSync","execFileSync","execFile","execFileSync"]);
});

test("discovery follows literal dispatch columns without guessing computed or spread entries",()=>{
	const source=[
		'const clients={a:["ignored","one"],b:["ignored",computed()],c:[...parts,"wrong"]};'
		, 'function another(){const clients={d:[0,"two"]};}'
		, 'const [,file]=clients[stage];'
		, 'run(process.execPath,["--test","tests/helpers/"+file+".mjs"]);'
	].join("\n");
	assert.deepEqual(inspectStockHarnessSource("scripts/example.mjs",source).references,[
		"tests/helpers/one.mjs","tests/helpers/two.mjs"
	]);
});

test("managed Ticket launcher discovers all three installed client entrypoints",async()=>{
	const path="scripts/run-candidate-managed-exchange.mjs";
	const result=inspectStockHarnessSource(path,await readFile(path,"utf8"));
	assert.deepEqual(result.references.filter(name=>name.endsWith("-installed.mjs")),[
		"tests/helpers/dotnet-application-installed.mjs"
		, "tests/helpers/jvm-function-fields-installed.mjs"
		, "tests/helpers/php-application-installed.mjs"
	]);
});

test("WIT object and PHP-Wasm replay dispatch covers each real guest and verifier",async()=>{
	const inspect=async path=>inspectStockHarnessSource(path,await readFile(path,"utf8"));
	const wit=await inspect("scripts/check-successor-wit-object-upload.mjs");
	for(const name of ["exchange","meters"])
	{
		const path="scripts/run-candidate-wit-"+name+".mjs";
		assert.ok(wit.references.includes(path),path);
		const guest=await inspect(path);
		assert.ok(guest.launches.some(site=>site.api==="execFile"&&site.call.includes("LEAN_NUM_THREADS")),path);
	}
	const php=await inspect("scripts/replay-repaired-php-wasm-pair.mjs");
	for(const name of [
		"check-repaired-php-wasm-inputs","check-successor-php-wasm-install"
		, "assemble-successor-php-wasm-corpus","replay-candidate-zend-packets"
		, "replay-candidate-php-wasm-fields","replay-candidate-php-wasm-corpus"
	])assert.ok(php.references.includes("./"+name+".mjs"),name);
});

test("guard inventory distinguishes mandatory empty stderr from caller validation and raw launches",()=>{
	const source=[
		'import {runCleanStockApplication as app} from "./lib/stock-clean-exec.mjs";'
		, 'import * as check from "./lib/stock-checked-child.mjs";'
		, 'import {runCheckedStockChild as fake} from "./other/stock-checked-child.mjs";'
		, 'import {spawnSync} from "node:child_process";'
		, 'app("docker", ["start","-a",id]);'
		, 'check.runCheckedStockChild(python,args,appdir,env);'
		, 'check.runCheckedStockProcess(python,args,appdir,env);'
		, 'fake("docker",[]);'
		, 'spawnSync("git",["show",rev]);'
		, 'spawnSync(tool,["git"]);'
	].join("\n");
	const result=inspectStockHarnessSource("scripts/stock-example.mjs",source);
	assert.deepEqual(result.launches.map(site=>site.executable),["git",null]);
	assert.deepEqual(result.guardCalls.map(site=>[site.api,site.stderr,site.executable]),[
		["runCleanStockApplication","require-empty","docker"]
		, ["runCheckedStockChild","require-empty",null]
		, ["runCheckedStockProcess","caller-must-check",null]
	]);
	const changed=inspectStockHarnessSource("scripts/stock-example.mjs",source.replace("-a","--attach"));
	assert.notEqual(changed.guardCalls[0].sha256,result.guardCalls[0].sha256);
});

test("both managed Unit runners guard attachment separately from Docker administration",async()=>{
	for(const profile of ["dotnet","jvm"])
	{
		const path="scripts/replay-candidate-"+profile+"-unit.mjs";
		const result=inspectStockHarnessSource(path,await readFile(path,"utf8"));
		assert.equal(result.launches.filter(site=>site.executable==="docker").length,1);
		const attached=result.guardCalls.filter(site=>site.executable==="docker");
		assert.equal(attached.length,1);
		assert.equal(attached[0].stderr,"require-empty");
		assert.match(attached[0].call,/"start",\s*"-a"/u);
	}
	const path="scripts/lib/stock-python-journal-process.mjs";
	const journal=inspectStockHarnessSource(path,await readFile(path,"utf8"));
	assert.deepEqual(journal.guardCalls.map(site=>site.stderr),["caller-must-check"]);
});

test("the closed discovery starts from every stock entrypoint and includes explicitly supplied nonstandard roots",async()=>{
	const root=await mkdtemp(join(tmpdir(),"lb-stock-discovery-test-"));try
	{
		await mkdir(join(root,"scripts/lib"),{recursive: true});for(const [path,source]of Object.entries({"scripts/stock-example.mjs": 'import {run} from "./lib/run.mjs";run();',"scripts/reinstall-example.mjs": 'await load("scripts/lib/run.mjs");',"scripts/lib/run.mjs": 'import {spawnSync} from "node:child_process";export const run=()=>spawnSync("client",[]);',"scripts/extra.mjs": 'import "./lib/run.mjs";',"scripts/unrelated.mjs": 'throw new Error("must not execute");'}))await writeFile(join(root,path),source);const v=await inventoryStockHarness(root,["scripts/extra.mjs"]);assert.equal(v.scope,"stock-harness-boundary-discovery-not-acceptance");assert.deepEqual(v.roots,["scripts/extra.mjs","scripts/reinstall-example.mjs","scripts/stock-example.mjs"]);assert.equal(Object.keys(v.files).length,4);assert.equal(v.launches.length,1);assert.equal(v.launches[0].path,"scripts/lib/run.mjs");
	}finally
	{await rm(root,{recursive: true});}
});
test("the documented stock audit glob exposes every matching test to discovery",async()=>{
	const roots=await packageRepairHarnessRoots(process.cwd());
	const suites=(await readdir("tests")).filter(name=>name.startsWith("stock-")&&name.endsWith("-audit.test.mjs"));
	assert.ok(suites.includes("stock-zend-process-audit.test.mjs"));
	for(const suite of suites)assert.ok(roots.includes("tests/"+suite),suite);
});
test("package discovery includes documented nonstandard commands and fails on missing roots without executing them",async()=>{
	const root=await mkdtemp(join(tmpdir(),"lb-repair-roots-"));
	try
	{
		const dir=join(root,"docs/evidence/package-repair-f3376a0");
		await mkdir(dir,{recursive: true});
		await mkdir(join(root,"scripts"));
		await writeFile(join(dir,"README.md"),'node "$verifier/scripts/historical.mjs" scripts/../outside.mjs');
		await writeFile(join(dir,"process-harness-audit.md"),"node scripts/fresh.mjs");
		for(const name of ["historical","replay-stock-extra","unrelated"])
			await writeFile(join(root,"scripts",name+".mjs"),'throw new Error("do not run")');
		const roots=await packageRepairHarnessRoots(root);
		assert.deepEqual(roots,["scripts/fresh.mjs","scripts/historical.mjs","scripts/replay-stock-extra.mjs"]);
		await assert.rejects(inventoryStockHarness(root,roots),{code: "ENOENT"});
		await writeFile(join(root,"scripts/fresh.mjs"),'import {spawn} from "node:child_process";spawn("client")');
		const result=await inventoryStockHarness(root,roots);
		assert.deepEqual(result.roots,roots);
		assert.deepEqual(result.launches.map(v=>v.path),["scripts/fresh.mjs"]);
	}
	finally
	{await rm(root,{recursive: true});}
});

test("the hardened runtime sites use the guard while ordinary build tools retain their existing diagnostic policy",async()=>{
	for(const [path,required]of Object.entries({
		"scripts/reinstall-collection-scripted-host.mjs": ['runCleanStockApplication(join(prefix,"bin/python")']
		, "scripts/reinstall-scripted-oracle-host.mjs": ['runCleanStockApplication(join(dir,"venv/bin/python")']
		, "scripts/reinstall-cpan-worker-host.mjs": ['call=(...a)=>runCleanStockApplication(command,']
		, "scripts/reinstall-wit-sdk.mjs": ['stdout=runCleanStockApplication(exe,[]']
		, "scripts/reinstall-recursive-wit-sdk.mjs": ['const invoke=n=>runCleanStockApplication','JSON.parse(runCleanStockApplication(join(moved,"bin/boundary")']
		, "scripts/reinstall-signature-client.mjs": ['runCleanStockApplication(exe,[],{cwd:root,env:off']
		, "scripts/lib/candidate-dependent-install.mjs": ['runCleanStockApplication(process.execPath,["index.mjs"],{cwd:root','runCleanStockApplication(process.execPath,["index.mjs"],{cwd:moved']
		, "scripts/lib/candidate-ts-records.mjs": ['runCleanStockApplication(process.execPath,["caller.js"],{cwd:root','runCleanStockApplication(process.execPath,["caller.js"],{cwd:moved']
		, "scripts/lib/candidate-five-replay.mjs": ['runCleanStockApplication(process.execPath,args,{cwd:path','run(path,"typed.mjs")','run(path,"object-node.mjs")','execFileSync(process.execPath,[ts,']
		, "scripts/lib/candidate-npm-gap-execute.mjs": ['runCleanStockApplication(process.execPath,[file]','invoke("client.mjs")','invoke("typed.mjs")','invoke("original-typed.mjs")','run(app,[tsc,']
		, "scripts/lib/candidate-ruby-worker-client.mjs": ['runCleanStockApplication(ruby,["public.rb"]','execFileSync(ruby,[join(dirname(ruby),"gem"),"install"']
		, "scripts/lib/candidate-rust-worker-client.mjs": ['runCleanStockApplication(join(dir,app),[],','await observe(cold)','await observe(warm)','cargo("build","--locked","--offline","-j1")']
		, "scripts/run-candidate-jvm-worker-delivery.mjs": ['[...guest,jre,...args]','runCleanStockApplication(command,argv,','out=runJre(jre,','["installed","relocated"]']
		, "scripts/replay-candidate-jvm-recursive-field.mjs": ['captureRuntimeExecutions:true','assert.equal(launches.length,2)','assert.deepEqual([launch.code,launch.stderr],[0,""])','await moveRecursiveJvmField(isolated,p,fresh)']
		, "scripts/run-candidate-clr-worker-delivery.mjs": ['runCleanStockApplication(host,args,{cwd,env:clean,timeout:180000,maxBuffer:8*2**20})','o[arg]=invoke([join(app,"Client.dll"),arg])','["installed","relocated"]','run(sdk,["restore"','run(sdk,["build"']
		, "scripts/lib/candidate-python-worker-client.mjs": ['runCleanStockApplication(py,["-I","-B",...args]','run(["public.py",','run(["-c","import sys,runpy;','execFileSync(py,["-I","-B","-m","pip"']
		, "scripts/lib/successor-managed-null-maven.mjs": ['runCleanStockApplication(tools.java,[...args,name]','stdout=invoke(main)','probeRun=invoke("Bounds")']
		, "scripts/lib/isolated-nuget-deployment.mjs": ['const output=runCleanStockApplication("docker",']
		, "scripts/replay-candidate-dotnet-unit.mjs": ['runCleanStockApplication("docker",["start","-a",container],{timeout: 120000','assert.equal(docker(["inspect","--format","{{.State.ExitCode}}",container]),"0")']
		, "scripts/replay-candidate-jvm-unit.mjs": ['runCleanStockApplication("docker",["start","-a",container],{timeout: 180000','assert.equal(docker(["inspect","--format","{{.State.ExitCode}}",container]),"0")']
		, "scripts/lib/repaired-jvm-recursive-installs.mjs": ['return runCleanStockApplication("docker",']
		, "scripts/lib/repaired-composer-install.mjs": ['raw=runCleanStockApplication("docker",','else raw=runCleanStockApplication("/usr/bin/php",']
	})) {
		const source=(await readFile(new URL("../"+path,import.meta.url),"utf8")).replace(/\s/gu,"");for(const text of required)assert.ok(source.includes(text.replace(/\s/gu,"")),path+": "+text);assert.ok(source.includes("execFileSync"),path+": tool-only commands remain distinct");
	}
});
test("only the frozen Journal caller can report the exact 3.12 fork warning",async t=>{
	const root=await mkdtemp(join(tmpdir(),"effect-diagnostics-"));
	t.after(()=>rm(root,{recursive: true,force: true}));
	const python=join(root,"python"),journal="tests/fixtures/native-sync-io-clients/consumer.py";
	await writeFile(python,`#!${process.execPath}
if(process.argv.includes("-c"))console.log(process.env.version);
else {
	console.log("success");
	process.on("exit",()=>{
		console.error(process.argv.at(-1)+":79: DeprecationWarning: This process (pid="+process.pid+") is multi-threaded, use of fork() may lead to deadlocks in the child.");
		console.error("  child = os.fork()");
		if(process.env.extra)console.error("shutdown failed");
	});
}`,{mode: 0o700});
	const check=async(client,extra="",version="cpython 3 12")=>runPythonEffectClient(
		python,client,await mkdtemp(join(root,"app-")),{extra,version,PATH: "/no-tools"}
	);
	assert.equal(await check(journal),"success\n");
	await assert.rejects(check(journal,"error"),/unexpected Journal application stderr/u);
	await assert.rejects(check(journal,"","cpython 3 11"),/DeprecationWarning/u);
	const changed=join(root,"changed.py");
	await writeFile(changed,await readFile(journal,"utf8")+"\n");
	await assert.rejects(check(changed),/stock application emitted diagnostics/u);
});
test("native effects, Rust tasks and Zend prices retain terminal guards at every deployment",async()=>{
	for(const [path,expected] of [
		["tests/helpers/native-effect-consumers.mjs",["python,args","php,[...flags","ruby,[","bin,[]","cmakeClient,[]"]]
		, ["tests/helpers/rust-task-install.mjs",["bin,[]","alternate,[]",'join(root,"relocated-parked")']]
		, ["scripts/run-candidate-zend-prices.mjs",['process.execPath,["installed-node.mjs",mode,loading]']]
	]) {
		const source=await readFile(new URL("../"+path,import.meta.url),"utf8");
		const {guardCalls}=inspectStockHarnessSource(path,source);
		for(const call of expected)assert.ok(guardCalls.some(site=>site.stderr==="require-empty"
			&&site.call.replace(/\s/gu,"").includes("runCleanStockApplication("+call)),path+" "+call);
	}
});
test("Dials and PHP workers guard the deployed callers, not just the tool probes",async()=>{
	for(const [path,application,tool,timeout] of [
		["scripts/lib/candidate-rust-immediate-install.mjs","join(moved,id)","env.LEAN_BRIDGE_CARGO",60000]
		, ["scripts/lib/candidate-php-immediate-install.mjs","[...flags,file,mode]","execFileSync(php,args",60000]
		, ["scripts/run-candidate-php-workers.mjs",'"client.php"',"extension_loaded",120000]
	]) {
		const source=await readFile(new URL("../"+path,import.meta.url),"utf8");
		const {guardCalls,launches}=inspectStockHarnessSource(path,source);
		const guarded=guardCalls.filter(site=>site.call.includes(application));
		assert.equal(guarded.length,1,path);
		assert.equal(guarded[0].stderr,"require-empty",path);
		const call=guarded[0].call.replace(/\s/gu,"");
		assert.ok(call.includes("timeout:"+timeout)&&call.includes("maxBuffer:1<<20"),path);
		assert.ok(!launches.some(site=>site.call.includes(application)),path);
		assert.ok(launches.some(site=>site.call.includes(tool)),path);
	}
});
test("Dials checks each isolated JVM and CLR application separately from build tools",async()=>{
	for(const [host,call,tool] of [
		["jvm","runtime,args","run(maven,"]
		, ["clr",'host,[join(app,"Client.dll"),m]',"run(dotnet,"]
	]) {
		const file="../scripts/lib/candidate-"+host+"-immediate-install.mjs";
		const code=await readFile(new URL(file,import.meta.url),"utf8");
		assert.ok(code.includes("runCleanStockApplication("+call+","));
		assert.ok(code.includes(tool));
		assert.doesNotMatch(code,/await run\((?:host,|runtime,\["-XX:)/u);
	}
});
test("PHP-Wasm prices use the verifier's Node and Chromium guards instead of the historical SDK launchers",async()=>{
	const code=await readFile(new URL("../scripts/lib/repaired-zend-price-installs.mjs",import.meta.url),"utf8");
	assert.ok(code.includes('runCleanStockApplication(process.execPath,["installed-node.mjs"'));
	assert.ok(code.includes('import {exerciseInstalledIOBrowser} from "../../tests/helpers/php-wasm-io-installed-browser.mjs"'));
	assert.doesNotMatch(code,/runNativeTool|load\("tests\/helpers\/php-wasm-io-installed-browser/u);
});
test("isolated WIT and signature payloads carry the actual shared guard rather than referring back to the verifier checkout",async()=>{
	for(const path of ["scripts/lib/repaired-wit-sdk-consumer.mjs","scripts/lib/repaired-recursive-wit-consumer.mjs"])
	{
		const source=await readFile(new URL("../"+path,import.meta.url),"utf8");assert.ok(source.includes('join(scratch,"lib/stock-clean-exec.mjs")'));assert.ok(source.includes('runCleanStockApplication("docker",'));
	}const source=await readFile(new URL("../scripts/reinstall-native-signature.mjs",import.meta.url),"utf8");assert.ok(source.includes('"lib/stock-clean-exec.mjs"'));assert.ok(source.includes('stdout=runCleanStockApplication("docker",'));
});
test("a record worker that writes a receipt before a shutdown error cannot advance either CPAN matrix",async t=>{
	const root=await mkdtemp(join(tmpdir(),"cpan-matrix-guard-")),scripts=join(root,"scripts");
	t.after(()=>rm(root,{recursive: true,force: true}));
	await mkdir(scripts);
	await symlink(new URL("../scripts/lib",import.meta.url),join(scripts,"lib"),"dir");
	await symlink(new URL("./",import.meta.url),join(root,"tests"),"dir");
	await writeFile(join(scripts,"reinstall-perl-owned-records.mjs"),`
		import {writeFileSync} from "node:fs";
		writeFileSync(process.argv[6],'{"installed":true}');
		console.log("installed");
		if(process.argv[2]==="noisy")process.on("exit",()=>process.stderr.write("late error"));
	`);
	for(const [matrix,collector,initial,count] of [
		["reinstall-perl-owned-record-matrix","collect-perl-owned-records",[],16]
		, ["reinstall-perl-recursive","collect-perl-recursive-installs",["producer"],8]
	]) {
		const launcher=join(scripts,matrix+".mjs");
		await copyFile(new URL("../scripts/"+matrix+".mjs",import.meta.url),launcher);
		await writeFile(join(scripts,collector+".mjs"),'import {writeFileSync} from "node:fs";writeFileSync(process.argv.at(-1),"collected");');
		const receipts=join(root,matrix),out=receipts+".json";
		const invoke=mode=>runCleanStockApplication(process.execPath,[launcher,...initial,mode,"bins",receipts+mode,out]);
		assert.throws(()=>invoke("noisy"),/stock application emitted diagnostics/u);
		const files=await readdir(receipts+"noisy");
		assert.equal(files.length,1);
		assert.equal(await readFile(join(receipts+"noisy",files[0]),"utf8"),'{"installed":true}');
		await assert.rejects(readFile(out),{code: "ENOENT"});
		assert.equal(invoke("clean"),"installed\n".repeat(count));
		assert.equal(await readFile(out,"utf8"),"collected");
	}
});
test("each receipt-producing worker must exit cleanly before its result is used",async()=>{
	for(const name of [
		"reinstall-stock-portable-fin","check-successor-wit-object-upload"
		, "reinstall-perl-recursive","reinstall-perl-owned-record-matrix"
		, "replay-repaired-cursor-pressure","replay-repaired-npm-sync-gap"
		, "replay-successor-php-wasm-iterators","rehearse-managed-ticket-installs"
	]) {
		const path="scripts/"+name+".mjs";
		const {guardCalls,launches}=inspectStockHarnessSource(path,await readFile(path,"utf8"));
		assert.ok(guardCalls.some(site=>site.stderr==="require-empty"&&site.call.includes("process.execPath")),path);
		assert.ok(!launches.some(site=>site.call.includes("process.execPath")),path);
		if(name==="rehearse-managed-ticket-installs")
		{
			assert.ok(guardCalls.some(site=>site.executable==="docker"&&site.stderr==="require-empty"));
			assert.equal(launches.length,0);
		}
	}
});
test("pure replay workers preserve terminal diagnostics independently of their inner application checks",async()=>{
	for(const path of [
		"scripts/lib/repaired-collection-installs.mjs"
		, "scripts/lib/repaired-oracle-scripted-installs.mjs"
		, "scripts/lib/repaired-python-corpus.mjs"
		, "scripts/lib/repaired-ruby-corpus.mjs"
		, "scripts/lib/successor-portable-checked-replay.mjs"
		, "scripts/lib/repaired-portable-direct-fin.mjs"
		, "scripts/lib/repaired-portable-nested-installs.mjs"
		, "scripts/lib/repaired-portable-specialization-installs.mjs"
		, "scripts/lib/repaired-scripting-null-installs.mjs"
		, "scripts/replay-portable-ticket-installs.mjs"
		, "scripts/reinstall-language-proof.mjs"
		, "scripts/reinstall-iterator-applications.mjs"
		, "scripts/lib/repaired-callback-sdk-install.mjs"
	]) {
		const source=await readFile(new URL("../"+path,import.meta.url),"utf8");assert.ok(source.includes("runCleanStockApplication("),path);assert.ok(source.includes("stock-clean-exec.mjs"),path);
	}
	const probe=await readFile(new URL("../scripts/lib/candidate-language-fin-clients.mjs",import.meta.url),"utf8");assert.ok(probe.includes('assert.equal(imported.stderr,"")'));
});
