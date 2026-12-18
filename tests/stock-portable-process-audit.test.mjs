/** @file Reject drift outside the separately retained local build and directory identities. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {portableProcessAudit} from "../scripts/lib/stock-portable-process-audit.mjs";
import {portableSiteCases} from "../scripts/lib/stock-process-reconciliation.mjs";
import {nativeContractAudit,nativeCorpusAudit,nativeDeploymentAudit,nativeEffectAudit,nativeSignatureAudit,nativeSiteAudit,nativeValueAudit} from "../scripts/lib/stock-native-corpus-audit.mjs";
import {nativeSiteControl} from "../scripts/lib/repaired-native-site-builds.mjs";
import {replayPythonInstall} from "../scripts/lib/repaired-python-corpus.mjs";
import {replayRubyInstall} from "../scripts/lib/repaired-ruby-corpus.mjs";

const read=file=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));

test("guarded corpus installs bind both releases and never duplicate the oracle positions",async()=>{
	const raw=await read("native-corpus-process-audit"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"4b2bd2950e6deed7b8d8cf4832be555d940a40e12049905a3ec92928a96ad240");
	const {record,positions}=await nativeCorpusAudit(audit);
	assert.deepEqual(record,audit);
	const oracle=new Set(JSON.parse(await read("native-oracles")).positions);
	assert.equal(positions.length,576);
	assert.ok(positions.every(id=>!oracle.has(id)));
	const totals=Object.values(record.reports);
	assert.equal(totals.length,6);
	assert.equal(totals.reduce((n,r)=>n+r.installed,0),868);
	assert.equal(totals.reduce((n,r)=>n+r.oracle,0),292);
	for(const change of [
		r=>{delete r.reports.rubygems;}
		, r=>{r.reports.pypi.repaired=r.reports.pypi.control;}
		, r=>{r.reports["cpp-callables"].control=r.reports["c-callables"].control;}
		, r=>{r.reports["c-structured-callables"].oracle--;}
		, r=>{r.positions="f".repeat(64);}
	]) {
		const bad=structuredClone(record);
		change(bad);
		await assert.rejects(nativeCorpusAudit(bad),assert.AssertionError);
	}
});

test("native value process checks bind both releases without double-counting callbacks or oracles",async()=>{
	const raw=await read("native-values-process-audit");
	assert.equal(sha256(raw),"9cbe8744c34b68007d7f4723d7fee17160fbd82c73a8a253a95cf43444bf9f6b");
	const audit=JSON.parse(raw);
	const {positions}=await nativeValueAudit(audit);
	const replay=async name=>{
		const report=JSON.parse(await read(name));
		for(const [suite,value] of Object.entries(report.suites))
			for(const {path,profile,trial} of value.fresh)
			{
				trial.binaries=audit.binaries[[suite,path,profile].join("/")];
				trial.clientBuildDirectory=audit.clientBuildDirectory;
			}
		return canonicalJson(report);
	};
	assert.deepEqual((await nativeValueAudit(replay)).record,audit);
	await assert.rejects(nativeValueAudit(read),/guarded installs changed/u);
	const oracle=new Set(JSON.parse(await read("native-oracles")).positions);
	const callbacks=new Set((await nativeCorpusAudit(JSON.parse(await read("native-corpus-process-audit")))).positions);
	assert.equal(positions.length,76);
	assert.ok(positions.every(id=>!oracle.has(id)&&!callbacks.has(id)));
	for(const mode of ["native-values","native-value-install-controls"])
	{
		for(const mutate of [
			row=>{delete row.reoccupied.config;}
			, row=>{row.binaries.config="0".repeat(64);}
			, row=>{row.binaries.pkg="1".repeat(64);}
			, row=>{row.clientBuildDirectory="/other";}
		])
			await assert.rejects(nativeValueAudit(async name=>{
				const content=await replay(name);
				if(name!==mode)return content;
				const changed=JSON.parse(content);
				mutate(changed.suites.compounds.fresh[2].trial);
				return canonicalJson(changed);
			}),assert.AssertionError);
	}
});

test("native signatures require matching complete application reports from each release",async()=>{
	const raw=await read("native-signature-process-audit"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"f3d2b721f6a22623fd55103ff0bdec484b6e7943964e84b7336357b62a32c7cb");
	const {positions}=await nativeSignatureAudit(audit);
	for(const host of ["c","cpp","wit-wasi"])assert.equal(positions.filter(id=>id.startsWith(host+"/")).length,10);
	const iterator=JSON.parse(await read("iterator-sdks"));
	const reports={"iterator-control": iterator.previousStock,"iterator-repaired": iterator.apps};
	for(const family of ["proof","optional","dependent"])
	{
		const name="native-"+family+"-signature";
		reports[name]=JSON.parse(await read(name)).applications;
		reports[name+"-control"]=JSON.parse(await read(name+"-control"));
	}
	const collect=()=>nativeSignatureAudit(name=>canonicalJson(reports[name]));
	assert.deepEqual((await collect()).record,audit);
	const damaged=structuredClone(audit);
	damaged.reports["iterator-repaired"]=damaged.reports["iterator-control"];
	await assert.rejects(nativeSignatureAudit(damaged),assert.AssertionError);
	reports["iterator-repaired"]=iterator.previousStock;
	await assert.rejects(collect(),/iterator-repaired application report changed/u);
	reports["iterator-repaired"]=iterator.apps;
	delete reports["native-proof-signature"].records[0].stages;
	await assert.rejects(collect(),/native-proof-signature application report changed/u);
});

test("native deployments retain client hashes without masking a changed provider or SDK",async()=>{
	const raw=await read("native-deployment-process-audit"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"4705e67993756037393ce3a0864eaa7f9a3e11115a10df7b10abec6ec88a865a");
	const {positions}=await nativeDeploymentAudit(audit);
	for(const host of ["c","cpp"])assert.equal(positions.filter(id=>id.startsWith(host+"/")).length,14);
	const altered=structuredClone(audit);
	altered.reports["native-host-worker-c-installs"].binaries[0].config="0".repeat(64);
	await assert.rejects(nativeDeploymentAudit(altered),assert.AssertionError);
	const replace=(target,change)=>nativeDeploymentAudit(async name=>{
		const original=await read(name);
		if(name!==target)return original;
		const row=JSON.parse(original);
		change(row);
		return canonicalJson(row);
	});
	await assert.rejects(replace("workshop-stock-install-control",r=>{
		r.pairs[0].trial.reoccupied.config.providers={};
	}),/workshop-stock-install-control deployment changed/u);
	await assert.rejects(replace("native-variant-stock-installs",r=>{
		r.records[0].archive="0".repeat(64);
	}),/native-variant-stock-installs deployment changed/u);
	await assert.rejects(replace("native-callback-subtype-fixed-control",r=>{
		r.rows.pop();
	}),/fixed build changed/u);
});

test("guarded effects compare both Unit passes, Gauge initialization, Pulse and Journal",async()=>{
	const raw=await read("native-effects-process-audit"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"9cafded593bfb42223badd409595d9d1f145393a6b1da6a8792095898ea1589f");
	const {positions}=await nativeEffectAudit(audit);
	assert.equal(positions.length,32);
	assert.equal(new Set(positions).size,32);
	assert.equal(Object.keys(audit.reports).length,10);
	assert.equal(Object.keys(audit.binaries).length,16);
	for(const change of [
		r=>{r.reports["control-pulse"]=r.reports["repair-pulse"];}
		, r=>{delete r.reports["repair-journal"];}
		, r=>{r.binaries["gauge/ordinary/cpp"].pkg="f".repeat(64);}
		, r=>{r.binaries["cpp/reviewed-ir/cpp"].config="0".repeat(64);}
		, r=>{r.binaries["c/ordinary-source/c"].pkg="0".repeat(64);}
	]) {
		const bad=structuredClone(audit);change(bad);
		await assert.rejects(nativeEffectAudit(bad),assert.AssertionError);
	}
});

test("collection fails on a stale Gauge producer or a Journal client that leaves the file open",async()=>{
	const audit=JSON.parse(await read("native-effects-process-audit"));
	const reports={"gauge-producer": await read("native-gauge-producer")};
	for(const [name,file] of [["control-gauge","native-gauge-install-control"],["repair-gauge","native-gauge-installs"]])
	{
		const gauge=JSON.parse(await read(file));
		for(const {route,host,trial} of gauge.applications)
		{
			trial.clientBuildDirectory=audit.clientBuildDirectory;
			trial.binaries=audit.binaries["gauge/"+route+"/"+host];
		}
		reports[name]=canonicalJson(gauge);
	}
	const old=JSON.parse(await read("../successor-c601940/native-journal-hosted"));
	const {image,installs}=JSON.parse(await read("native-journal"));
	for(const [i,{path,profile}] of old.rows.entries())
	{
		installs[i].clientBuildDirectory=audit.clientBuildDirectory;
		installs[i].binaries=audit.binaries["journal/"+path+"/"+profile];
	}
	installs[1].reoccupied.pkg.effects.state="open";
	reports["control-journal"]=canonicalJson({...old,installs,image,suite: "journal"});
	await assert.rejects(nativeEffectAudit(name=>reports[name]),/control-journal guarded applications changed/u);
	await assert.rejects(nativeEffectAudit(name=>name==="gauge-producer"?reports["control-gauge"]:reports[name]),assert.AssertionError);
});

test("paired application and ownership replays bind 112 distinct positions to eight installation reports",async()=>{
	const raw=await read("native-contracts-process-audit"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"8cb8411d1af9aaa2be35bda94b9f66cd1678d713f4bbd4e4ae88035170e404f9");
	const {positions}=await nativeContractAudit(audit);
	assert.equal(positions.length,112);
	assert.equal(new Set(positions).size,112);
	assert.equal(Object.keys(audit.reports).length,8);
	assert.equal(Object.keys(audit.binaries).length,24);
	for(const change of [
		r=>{r.reports["control-functions"]=r.reports["repair-functions"];}
		, r=>{r.binaries["owner/ordinary-full/cpp"].sanitizer="0".repeat(64);}
		, r=>{r.binaries["wit/reviewed-result-only/wit-wasi"].config="f".repeat(64);}
		, r=>{delete r.reports["repair-fields"];}
		, r=>{r.binaries.extra=r.binaries["functions/ordinary/c"];}
	]) {
		const bad=structuredClone(audit);change(bad);
		await assert.rejects(nativeContractAudit(bad),assert.AssertionError);
	}
});

test("the collector cannot accept a changed application after the old SDK prefix is reoccupied",async()=>{
	const audit=JSON.parse(await read("native-contracts-process-audit"));
	const control=JSON.parse(await read("native-functions-install-controls"));
	const repair=JSON.parse(await read("native-functions"));
	for(const {route,host,trial} of [...control.rows,...repair.independent])
	{
		trial.clientBuildDirectory=audit.clientBuildDirectory;
		trial.binaries=structuredClone(audit.binaries["functions/"+route+"/"+host]);
	}
	for(const edit of [
		t=>{t.reoccupied.pkg.stdout="f".repeat(64);}
		, t=>{t.binaries.config="0".repeat(64);}
		, t=>{delete t.relocated;}
	]) {
		const bad=structuredClone(repair);edit(bad.independent[2].trial);
		const calls=[];
		await assert.rejects(nativeContractAudit(name=>{
			calls.push(name);return canonicalJson(name==="control-functions"?control:bad);
		}),/repair-functions guarded applications changed/u);
		assert.deepEqual(calls,["control-functions","repair-functions"]);
	}
});

test("both releases bind every fixed-path client and keep recursive SDK calls distinct from fields",async()=>{
	const raw=await read("native-sites-process-audit"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"b51cef223073cbc5e156ae8e2351955bfe37dca9dadefc9960394d467485d702");
	const {positions}=await nativeSiteAudit(audit);
	assert.equal(positions.length,96);
	assert.equal(new Set(positions).size,96);
	assert.equal(Object.keys(audit.reports).length,11);
	assert.equal(Object.keys(audit.binaries).length,44);
	for(const change of [
		r=>{r.reports["recursive-native-sdk"].control=r.reports["recursive-native-sdk"].repair;}
		, r=>{r.binaries["recursive-native-sdk/reviewed-ir/cpp"].config="0".repeat(64);}
		, r=>{delete r.reports.specializations;}
		, r=>{r.positions=sha256(canonicalJson(positions.slice(4)));}
	]) {
		const changed=structuredClone(audit);
		change(changed);
		await assert.rejects(nativeSiteAudit(changed),assert.AssertionError);
	}
});

test("site collection cannot substitute a producer, change one client or skip the reoccupied prefix",async()=>{
	const suite="recursive-field",repair=JSON.parse(await read("native-sites-"+suite));
	const {image,installs}=repair;
	for(const trial of installs)trial.clientBuildDirectory="/tmp/callback-sdk-repro/app";
	const control={...await nativeSiteControl(suite),image,installs,suite,scope: "historical-native-site-installer-control"};
	for(const target of ["control","repair"])
	{
		for(const change of [
			r=>{r.hosted.upload++;}
			, r=>{r.installs[1].binaries.config="f".repeat(64);}
			, r=>{delete r.installs[0].reoccupied.pkg;}
			, r=>{r.installs[2].clientBuildDirectory="/other";}
			, r=>{r.installs.pop();}
		]) {
			await assert.rejects(nativeSiteAudit(name=>{
				const [mode,id]=name.split("/");
				if(id!==suite)throw new Error("accepted a changed site report");
				const report=structuredClone(mode==="control"?control:repair);
				if(mode===target)change(report);
				return canonicalJson(report);
			}),/installs changed/u);
		}
	}
});

test("the scripted collector refuses repaired evidence in place of historical installs",async()=>{
	const repaired=await read("pypi-corpus-hosted");
	await assert.rejects(nativeCorpusAudit(async()=>repaired),/pypi historical installs changed/u);
});

test("a scripting worker cannot print a valid report and then fail during shutdown",()=>{
	const prior=process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON;
	const source='process.stdout.write(require("node:fs").readFileSync(0));';
	const run=(replay,end)=>{
		process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON=JSON.stringify([process.execPath,"-e",source+end]);
		return replay(process.cwd(),"compounds",process.cwd(),{checks: 42});
	};
	try
	{
		for(const replay of [replayPythonInstall,replayRubyInstall])
		{
			assert.deepEqual(run(replay,""),{checks: 42});
			assert.throws(()=>run(replay,'process.on("exit",()=>console.error("late failure"));'),/stock application emitted diagnostics/u);
		}
	}
	finally
	{
		if(prior===undefined)delete process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON;
		else process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON=prior;
	}
});

test("the inner scripted corpus callers also check the final diagnostic stream",async()=>{
	for(const profile of ["python","ruby"])
	{
		const source=await readFile(new URL("../scripts/lib/repaired-"+profile+"-corpus.mjs",import.meta.url),"utf8");
		assert.match(source,/const r=await (?:runCopied|runFinContainerEdgeRuby)\([^;]+;assert\.equal\(r\.stderr,""\);return r\.stdout;/u);
	}
});

const pins={
	nested: ["82bffa5bcf8524e2e5fc7782efc22718ecc533ebba46834f9937106bfd38793e",30]
	, "direct-fin": ["31fe766de4043057bfdbc3b3aede2ba5916d69ae1eb2c400b72df87c42fef0f8",12]
	, "callback-checked-record": ["6e0cbd15c468f2c5d4bcb54a1af8f99af5a35c234ae2f990160e0a70d2e8f8f8",24]
	, "callback-subtype": ["bc79f2d07b6d06bef3958b5bb707db647cbbf5e28c3afcc5d5d8a306c1385967",12]
	, recursive: ["0013e88c65be3ce36afe75b027de9e737bbf76e9d973fa8d579f38205e193281",24]
	, "alias-callbacks": ["26ad3f46414bd5a15a5b73ff95f71a125f1f97742465d393909511826e301aa9",12]
	, ticket: ["03fe9a80acc922531cef15985e1c747eaa0a9ab34046f6218293bb33ac285084",72]
	, specializations: ["4cd5d674fa4fcee276e3052d023850cf86b5b05caa795fe372a4b56df50e55ba",18]
};
for(const [suite,[pin,count]] of Object.entries(pins))
	test(suite+" reconstructs every guarded portable install",async()=>{
		const raw=await read("portable-"+suite+"-process-audit");
		assert.equal(sha256(raw),pin);
		const receipt=JSON.parse(raw);
		assert.equal((await portableProcessAudit(suite,receipt)).positions.length,count);
		const [report]=Object.values(receipt.reports);
		report.executables[0].consumer="5".repeat(64);
		await assert.rejects(portableProcessAudit(suite,receipt));
	});

for(const [suite,pin,count,total,builds=8] of [
	["owner-fields","8e1853f63825924319fcd1a8feba8695ac4398c9a52523d7b1f6cd7c4f3dfa80",6,24]
	, ["bounded-callbacks","522f2efec4352cf070f013c8776454e7d2029b5c99724cb77be07d8422e99454",12,8]
	, ["signatures","7893cdb1768058698e1dc21e65d85cd9fcf2156891e47a08755a867d76886a93",12,24]
	, ["packet-fields","528ea411530f12ae3f8d584766015b0fd4b091397e5125d1661e117920ec22ec",24,36,12]
])
	test(suite+" binds every original and repaired host report",async()=>{
		const raw=await read("portable-"+suite+"-process-audit");
		assert.equal(sha256(raw),pin);
		const receipt=JSON.parse(raw);
		assert.equal((await portableProcessAudit(suite,receipt)).positions.length,count);
		const names=Object.keys(receipt.reports),rust=names.filter(name=>receipt.reports[name].executables.length);
		assert.equal(names.length,total);
		assert.equal(rust.length,builds);
		for(const name of rust)assert.equal(receipt.reports[name].executables.length,1);
		for(const change of [
			rows=>{delete rows[names[0]];}
			, rows=>{rows[names[0]].observed="4".repeat(64);}
			, rows=>{rows[rust[0]].executables[0].consumer="5".repeat(64);}
		]) {
			const bad=structuredClone(receipt);
			change(bad.reports);
			await assert.rejects(portableProcessAudit(suite,bad));
		}
	});

test("portable signature and packet clients reject a missing relocated call on the second interpreter",async()=>{
	for(const [suite,file] of [
		["signatures","portable-defaults-install-control"]
		, ["packet-fields","packet-aliases-control"]
	]) {
		const record=JSON.parse(await read(file));
		const [row]=record.rows??record.routes;
		const app=row.applications.find(a=>a.profile==="python");
		app.trials[1].observations.pop();
		const name=["control",record.suite,row.route,app.profile].join("-");
		await assert.rejects(portableProcessAudit(suite,async()=>app),error=>error.message.includes(name));
	}
});

for(const [suite,pin,positions,total] of [
	["perl-checked","51c0d61b86648666c2ab3759bded07fd9cad214d5c8bf8f95ea13b0193984751",10,8]
	, ["perl-cursor","8435de77627d6817e6ec64605226afdae92b41ef85a77469acc643b47bf1b1b7",2,4]
	, ["perl-direct-subtype","b588705a9c15a80fdf6a474d696ad641f1c39a377fbca6d23b4ca92c2fa128f2",2,4]
	, ["perl-envelope","c2ebe5a400e5cc2a656810e328faaa6e8716ffce184ae8bc48e6595ef3a32a4a",2,4]
	, ["perl-pair","905df45461d554aece07b36744d1ebcb5d4cdab3bb2b24716efacae123dc6f90",2,4]
]) {
	test(suite+" installs reconstruct their inventory and delivery evidence",async()=>{
		const raw=await read("portable-"+suite+"-process-audit");
		assert.equal(sha256(raw),pin);
		const receipt=JSON.parse(raw),reports=Object.values(receipt.reports);
		assert.equal((await portableProcessAudit(suite,receipt)).positions.length,positions);
		assert.equal(reports.length,total);
		for(const report of reports)
		{
			assert.equal(report.metadata.length,8);
			assert.ok(report.metadata.every(row=>row.length===(suite==="perl-pair"?7:5)));
		}
		reports.at(-1).metadata[7][4]="1".repeat(64);
		await assert.rejects(portableProcessAudit(suite,receipt),assert.AssertionError);
	});
}

for(const suite of ["perl-direct-subtype","perl-envelope"])
	test(suite+" rejects a changed XS library even with a matching local inventory digest",async()=>{
		const {stock}=JSON.parse(await read(suite+"-control")).records["ordinary-source"];
		const execution=stock.executions[0],files=execution.traces[0]["installed-files"];
		files[Object.keys(files).find(p=>p.endsWith(".so"))].sha256="2".repeat(64);
		execution.client.installs[0].files=sha256(canonicalJson(files));
		await assert.rejects(portableProcessAudit(suite,async()=>stock),/ordinary-source-control-stock/u);
	});

for(const [suite,pin,count,installs] of [
	["owned","3fb7e58de293b055cdf826fd1dad090ed30fa0025a8d60a5c08be5953984dac1",20,32]
	, ["recursive","1d0c2174f536b4a6c180a42f78ac191bd3ba4c9fddb52991b9567427ac98b38d",12,16]
])
	test("Perl "+suite+" binds both installed releases and excludes prior resource positions",async()=>{
		const family="perl-"+suite,raw=await read("portable-"+family+"-process-audit");
		assert.equal(sha256(raw),pin);
		const audit=JSON.parse(raw);
		assert.deepEqual(await portableProcessAudit(family,audit),audit);
		assert.equal(new Set(audit.positions).size,count);
		assert.ok(!audit.positions.some(id=>/^perl\/resource\/.+\/(?:parameter|result)$/u.test(id)));
		for(const stage of ["control","repair"])assert.equal(audit.reports[suite+"-"+stage].prefixes.length,installs);
		audit.reports[suite+"-repair"].prefixes[0]="0".repeat(64);
		await assert.rejects(portableProcessAudit(family,audit),assert.AssertionError);
	});

for(const [suite,control,repair,count] of [
	["perl-owned","perl-owned-record-control","perl-owned-record-installs",20]
	, ["perl-recursive","perl-recursive-install-control","perl-recursive-installs",12]
])
	test(suite+" keeps private prefixes separate from XS objects and execution results",async()=>{
		const load=async name=>JSON.parse(await read(name.endsWith("-control")?control:repair));
		const capture=async change=>portableProcessAudit(suite,async name=>{
			const report=await load(name);
			const row=report.routes.at(-1).calls.at(-1).rows[1];
			row.files="f".repeat(64);
			if(name.endsWith("-repair"))change(row);
			return report;
		});
		const receipt=await capture(()=>{});
		assert.equal(receipt.positions.length,count);
		assert.ok(!receipt.positions.some(id=>/^perl\/resource\/.+\/(?:parameter|result)$/u.test(id)));
		assert.deepEqual(await portableProcessAudit(suite,receipt),receipt);
		for(const change of [
			row=>{row.traces.component.xs="5".repeat(64);}
			, row=>{row.relocated.result=null;}
			, row=>{row.files="short";}
		])await assert.rejects(capture(change),assert.AssertionError);
	});

for(const [suite,pin,sites] of [
	["perl-proof","7968d163cc57d628a7b92ec0c8bbd3bddb6b84709447f5217c6ead20b7138c24",4]
	, ["perl-signatures","f7f9ce4642889a4c3b82623f5235fd83369e50cb1c17231648e9c3e2442a9086",10]
	, ["perl-fin","8193fbb0dc20f604e30d8997375afaac325f29785b7faf6547e72d054d29e30b",2]
	, ["perl-direct-fin","86fe410c58b186b3a846a25a5974a800b1f0e104c1afeae75e89df8367489830",4]
])
	test(suite+" binds every installed prefix to its release and interpreter",async()=>{
		const raw=await read("portable-"+suite+"-process-audit");
		assert.equal(sha256(raw),pin);
		const receipt=JSON.parse(raw);
		assert.deepEqual(await portableProcessAudit(suite,receipt),receipt);
		assert.equal(new Set(receipt.positions).size,sites);
		const groups=Object.values(receipt.reports),signatures=suite==="perl-signatures";
		assert.equal(groups.length,signatures?12:2);
		for(const group of groups)assert.equal(group.prefixes.length,signatures?8:16);
		groups.at(-1).prefixes.pop();
		await assert.rejects(portableProcessAudit(suite,receipt),assert.AssertionError);
	});

for(const [suite,sites] of [["perl-signatures",10],["perl-fin",2],["perl-proof",4],["perl-direct-fin",4]])
	test(suite+" preserves hosted and relocated observations across private prefixes",async()=>{
		const capture=change=>portableProcessAudit(suite,async name=>{
			const report=JSON.parse(await read(name));
			if(suite==="perl-signatures")change(report.client.installs[0]);
			else if(suite==="perl-fin")change(report.groups[0].runs[0].calls[0].row);
			else
			{
				const route="ordinary-source",{stock,release}=report.records[route];
				change(stock.client.installs[0]);
				change(stock.executions[0].client.installs[0]);
				if(suite==="perl-direct-fin")
					stock.proof.original=sha256(canonicalJson({route,pass: "stock",release,clients: {perl: stock.client}}));
			}
			return report;
		});
		const audit=await capture(row=>{row.files="a".repeat(64);});
		assert.equal(new Set(audit.positions).size,sites);
		assert.deepEqual(await portableProcessAudit(suite,audit),audit);
		await assert.rejects(capture(row=>{row.relocated=null;}),assert.AssertionError);
		await assert.rejects(capture(row=>{row.files="short";}),assert.AssertionError);
		if(suite==="perl-direct-fin"||suite==="perl-proof")
			await assert.rejects(portableProcessAudit(suite,async name=>{
				const report=JSON.parse(await read(name));
				report.records["ordinary-source"].stock.executions[0].client.installs[0].files="b".repeat(64);
				return report;
			}),assert.AssertionError);
	});

for(const [suite,digests] of [["cursor",5],["pair",7]])
	test("Perl "+suite+" keeps installer metadata separate from the loaded providers",async()=>{
		const load=async name=>{
			const [,route,stage]=/^[^-]+-(ordinary-source|reviewed-ir)-(control|repair)-stock$/u.exec(name);
			const raw=await read("perl-"+suite+(stage==="control"?"-control":"-installs"));
			return JSON.parse(raw).stock[route];
		};
		const family="perl-"+suite,receipt=await portableProcessAudit(family,load);
		assert.equal(receipt.positions.length,2);
		assert.equal(Object.keys(receipt.reports).length,4);
		for(const report of Object.values(receipt.reports))
		{
			assert.equal(report.metadata.length,8);
			assert.ok(report.metadata.every(files=>files.length===digests));
		}
		assert.deepEqual(await portableProcessAudit(family,receipt),receipt);
		await assert.rejects(portableProcessAudit(family,async name=>{
			const stock=await load(name),run=stock.executions[0].runs[0];
			run.files[Object.keys(run.files).find(p=>p.endsWith("/perllocal.pod"))].sha256="4".repeat(64);
			run.row.files=sha256(canonicalJson(run.files));
			run.row.relocatedProviders=null;
			return stock;
		}),/ordinary-source-control-stock/u);
	});

test("Perl installer metadata cannot mask a changed payload, provider, byte count or XS mode",async()=>{
	const {stock}=JSON.parse(await read("perl-checked-control")).records["fin-ordinary"];
	for(const change of [
		(files,row)=>{row.mode="unknown";}
		, (files,row)=>{row.providers="1".repeat(64);}
		, files=>{files[Object.keys(files).find(p=>p.endsWith(".so"))].sha256="2".repeat(64);}
		, files=>{files[Object.keys(files).find(p=>p.endsWith("/perllocal.pod"))].bytes++;}
	]) {
		const fresh=structuredClone(stock),execution=fresh.executions[0];
		const files=execution.traces[0]["installed-files"],row=execution.client.installs[0];
		files[Object.keys(files).find(p=>p.endsWith("/.packlist"))].sha256="3".repeat(64);
		change(files,row);
		row.files=sha256(canonicalJson(files));
		await assert.rejects(portableProcessAudit("perl-checked",async()=>fresh),/fin-ordinary-control-stock/u);
	}
});

test("a Rust rebuild cannot mask a different Claim or bounded callback observation",async()=>{
	const owner=JSON.parse(await read("portable-owner-controls")).routes["ordinary-full"].hosts.python;
	const bounded=JSON.parse(await read("portable-bounded-callback-installs")).suites["language-fin"].controls[0];
	owner.trials[0].observations=null;
	bounded.hosts.rust.trials[0].executables.consumer="4".repeat(64);
	bounded.hosts.python.trials[1].observations=null;
	await assert.rejects(portableProcessAudit("owner-fields",async()=>owner),/ordinary-full-control-python/u);
	await assert.rejects(portableProcessAudit("bounded-callbacks",async()=>bounded),/language-fin-ordinary-control/u);
});

test("only the matching guarded callback package can establish an outer result or weighted field",async()=>{
	const subtype="callback-subtype",checked="callback-checked-record";
	for(const [suite,position,other] of [[subtype,"result",checked],[checked,"field",subtype]])
	{
		const receipt=JSON.parse(await read("portable-"+suite+"-process-audit"));
		const ids=await portableSiteCases(suite,receipt);
		const extra=ids.filter(id=>!receipt.positions.includes(id));
		assert.deepEqual(extra.sort(),["python","ruby","rust"].flatMap(host=>
			["ordinary-source","reviewed-ir"].map(route=>[host,"subtype",route,position].join("/"))).sort());
		await assert.rejects(portableSiteCases(other,receipt));
		receipt.reports["portable-"+suite].observed="0".repeat(64);
		await assert.rejects(portableSiteCases(suite,receipt),assert.AssertionError);
	}
});

test("the offline Tariff audit preserves all 16 independent installs and both hosted builds",async()=>{
	const raw=await read("portable-perl-tariff-process-audit");
	assert.equal(sha256(raw),"0d4e53544b5fefbf674b9979dfab91f8adc3939b4f51efdc2fde8acb7ac39886");
	const audit=JSON.parse(raw);
	assert.deepEqual(await portableProcessAudit("perl-tariff",audit),audit);
	assert.equal(audit.positions.length,24);
	audit.reports["perl-tariff"].files.pop();
	await assert.rejects(portableProcessAudit("perl-tariff",audit));
});

test("Tariff directory hashes cannot replace caller, relocation or XS evidence",async()=>{
	const suite="perl-tariff",report=JSON.parse(await read(suite));
	const [first]=Object.values(report.independent);
	first.files="1".repeat(64);
	const audit=await portableProcessAudit(suite,async()=>report);
	assert.equal(audit.positions.length,24);
	assert.deepEqual(await portableProcessAudit(suite,audit),audit);
	for(const key of ["caller","relocated","traces","observed","interpreter"])
	{
		const changed=structuredClone(report);
		delete Object.values(changed.independent)[0][key];
		await assert.rejects(portableProcessAudit(suite,async()=>changed),/perl-tariff/u);
	}
});

test("the offline CPAN audit requires all 48 independent installs and four historical controls",async()=>{
	const raw=await read("portable-cpan-corpus-process-audit");
	assert.equal(sha256(raw),"9cbda4d20025164f6a3be1e0c52d070ea4f9c7c8f1ff5f9986d71f92e19ef2cd");
	const audit=JSON.parse(raw);
	assert.deepEqual(await portableProcessAudit("cpan-corpus",audit),audit);
	assert.equal(audit.positions.length,260);
	for(const [name,count] of [["cpan-corpus-hosted",48],["cpan-install-controls",4]])
	{
		assert.equal(audit.reports[name].files.length,count);
		const incomplete=structuredClone(audit);
		incomplete.reports[name].files.pop();
		await assert.rejects(portableProcessAudit("cpan-corpus",incomplete));
	}
});

test("CPAN prefix digests cannot conceal a changed host, XS mode, package or public result",async()=>{
	const load=async name=>{
		const record=JSON.parse(await read(name));
		if(record.controls)record.controls[0].local.files="1".repeat(64);
		else record.suites["perl-callables"].fresh["reviewed-ir"][7].files="2".repeat(64);
		return record;
	};
	const audit=await portableProcessAudit("cpan-corpus",load);
	assert.equal(audit.positions.length,260);
	assert.deepEqual(await portableProcessAudit("cpan-corpus",audit),audit);
	for(const field of ["host","mode","archives","semantic"])
	{
		await assert.rejects(portableProcessAudit("cpan-corpus",async name=>{
			const value=await load(name);
			if(value.suites)delete value.suites["perl-callables"].fresh["reviewed-ir"][7][field];
			return value;
		}),/cpan-corpus-hosted/u);
	}
	audit.reports["cpan-install-controls"].files.pop();
	await assert.rejects(portableProcessAudit("cpan-corpus",audit));
});

test("both guarded Rust worker reports replay across all eighteen positions",async()=>{
	const raw=await read("portable-rust-workers-process-audit");
	assert.equal(sha256(raw),"97192bea8d57480ddb21321b696dec21f8173f8d257fea6318bfc6a01a2bda5b");
	const audit=JSON.parse(raw);
	assert.equal((await portableProcessAudit("rust-workers",audit)).positions.length,18);
	delete audit.reports["rust-worker-install-control"].binaries.ordinary;
	await assert.rejects(portableProcessAudit("rust-workers",audit));
});

test("worker binary digests cannot stand in for the original provider, locks or relocated call",async()=>{
	for(const field of ["provider","lock","registry","relocated"])
	{
		await assert.rejects(portableProcessAudit("rust-workers",async name=>{
			const record=JSON.parse(await read(name)),caller=record.extraConsumers.reviewed;
			caller.binary="4".repeat(64);
			if(name==="rust-workers")delete caller.evidence[field];
			return record;
		}),/rust-workers/u);
	}
});

test("the interpreter proof audit binds both Python environments and both Ruby releases",async()=>{
	const raw=await read("portable-language-proof-process-audit");
	assert.equal(sha256(raw),"7ded535b8ef5d42aa8696228e8816ff173818d9bcc6c0b04d62c989706183861");
	const receipt=JSON.parse(raw);
	assert.equal((await portableProcessAudit("language-proof",receipt)).positions.length,8);
	receipt.reports["proof-repaired-python"].files[0]="a".repeat(64);
	await assert.rejects(portableProcessAudit("language-proof",receipt));
});

test("a new Python directory cannot mask a changed proof client or refusal",async()=>{
	const raw=await read("language-proof-python");
	for(const change of [
		client=>{client.interpreter="2".repeat(64);}
		, client=>{client.negative="3".repeat(64);}
		, client=>{client.stages=null;}
	]) {
		const {application}=JSON.parse(raw).releases.earlier;
		const client=application.installs[0].applications[0];
		client.files="1".repeat(64);
		change(client);
		await assert.rejects(portableProcessAudit("language-proof",async()=>application),/proof-earlier-python/u);
	}
});

test("all 44 installed HostNull applications reconstruct 30 existing positions",async()=>{
	const raw=await read("portable-scripting-null-process-audit");
	assert.equal(sha256(raw),"390d10f220b1d82ba04009f94df94c7e95cb4a265c08b779fddd80d32db3a047");
	const receipt=JSON.parse(raw);
	assert.equal((await portableProcessAudit("scripting-null",receipt)).positions.length,30);
	const {reports}=receipt;
	const installs=Object.values(reports).flatMap(report=>report.ids);
	assert.equal(installs.length,4);
	for(const ids of installs)
	{
		assert.equal(ids.python.length,2);
		assert.equal(ids.perl.length,8);
	}
	reports["scripting-host-null"].ids[1].perl[7]="a".repeat(64);
	await assert.rejects(portableProcessAudit("scripting-null",receipt));
});

test("fresh HostNull install directories cannot mask changed interpreters, XS traces or results",async()=>{
	const raw=await read("scripting-null-ordinary-control");
	for(const change of [
		v=>{v.python[0].closure.interpreterSha256="3".repeat(64);}
		, v=>{v.perl[0].row.traces.runtime.trace="4".repeat(64);}
		, v=>{v.ruby[0].relocated=null;}
		, v=>{v.perl[1].row.mode="prebuilt-only";}
	]) {
		const report=JSON.parse(raw),v=report.fresh;
		v.python[0].closure.environmentSha256="1".repeat(64);
		v.perl[0].row.files="2".repeat(64);
		change(v);
		await assert.rejects(portableProcessAudit("scripting-null",async()=>report),/scripting-null-ordinary-control/u);
	}
});

test("a new local Cargo build cannot mask a changed named install, caller or result",async()=>{
	const previous=await read("../candidate-226b7fe8/portable-nested-records");
	const old=JSON.parse(previous),row=JSON.parse(await read("portable-nested")).routes[0];
	const {route,mode}=row,upload=old.hosted.uploads[route+"-"+mode].id;
	for(const change of [
		local=>{local.rust[0].lock="1".repeat(64);}
		, local=>{local.rust[0].probes.code=101;}
		, local=>{local.python[1].observations.pop();}
		, local=>{local.ruby[0].source="2".repeat(64);}
		, local=>{local.rust[0].archive="3".repeat(64);}
	]) {
		const local=structuredClone(row.local);
		local.rust[0].executables.consumer="4".repeat(64);change(local);
		const report={scope: "historical-nested-by-name-control",product: old.candidate,route,mode,parent: sha256(previous),upload,local};
		await assert.rejects(portableProcessAudit("nested",async()=>report),/nested-ordinary-full-control/u);
	}
});
