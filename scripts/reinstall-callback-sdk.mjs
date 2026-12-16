/** @file Compile and run the unchanged public caller against a prebuilt SDK, before and after moving it. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {callbackBytes,callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {collectionOutput} from "./lib/native-value-loader-output.mjs";
const [row,archive,caller]=await Promise.all(["row.json","sdk.tar.gz","caller"].map(file=>readFile(file)));
const r=JSON.parse(row);let stock;
if(r.gauge)
{
	assert.equal(r.gauge.project.target,"cmake-client");assert.equal(callbackBytes(r.gauge.output),r.stdout);
	stock={project: r.gauge.project,traceInitializers: true,expectedNeeded: [r.library],normalize: output=>{assert.equal(output,r.gauge.output);return output;}};
}
if(r.callbackSubtype===true)
{
	assert.ok(["c","cpp"].includes(r.profile));const expected="callback-subtype-native-ok:"+(r.profile==="c"?16:13)+"\n";
	assert.equal(callbackBytes(expected),r.stdout);stock={privateClientPath: process.env.LB_PRIVATE_CLIENT_PATH==="1",normalize: output=>{assert.equal(output,expected);return output;}};
}
if(r.unitCallback===true)
{
	const expected={c: "c: canonical zero x5; nonzero and null rejected; declared error; recovered\n",cpp: "cpp: std::monostate x5; same exception; recovered\n"}[r.profile];
	assert.ok(expected&&r.checks===5);assert.equal(callbackBytes(expected),r.stdout);
	stock={normalize: out=>{assert.equal(out,expected);return out;}};
}
if(r.oracle)
{
	const header=await readFile("c-family.h");assert.equal(callbackBytes(header),r.oracle.header);
	stock={
		privateClientPath: process.env.LB_PRIVATE_CLIENT_PATH==="1"
		, prepareClient: app=>writeFile(join(app,"c-family.h"),header,{flag: "wx"})
		, normalize: stdout=>{
			const o=JSON.parse(stdout);assert.deepEqual([o.results.length,o.errors.length],[r.checks,r.oracle.errors]);return stdout;
		}
	};
}
if(r.valueSuite)
{
	assert.ok(!r.oracle && ["collections","compounds"].includes(r.valueSuite));
	stock=r.valueSuite==="collections"?{normalize: (out,sdk)=>collectionOutput(out,sdk,r.libraries,r.summary)}:{};
	stock.privateClientPath=process.env.LB_PRIVATE_CLIENT_PATH==="1";
}
if(r.functionSources)
{
	assert.ok(!stock);const cpp=r.profile==="cpp",extra=cpp?["tariff-cpp-probe.cpp"]:["tariff-ticket-exchange.c","tariff-application-observer.c"];
	const primary=cpp?"tariff-application.cpp":"tariff-application-function.c";
	assert.deepEqual(Object.keys(r.functionSources).sort(),[primary,...extra].sort());assert.equal(callbackBytes(caller),r.functionSources[primary]);
	const prepareClient=async app=>{
		for(const name of extra)
		{
			const b=await readFile(join("units",name));assert.equal(callbackBytes(b),r.functionSources[name]);await writeFile(join(app,name),b,{flag: "wx"});
		}
	};
	stock={privateClientPath: process.env.LB_PRIVATE_CLIENT_PATH==="1",linkSystemApis: true,observeBroker: !cpp,units: {files: extra,defines: cpp?[]:[r.profile==="wit-wasi"?"TARIFF_WIT":"TARIFF_NATIVE_C"]},prepareClient};
}
if(r.tariffFields)
{
	assert.ok(!stock);assert.deepEqual(r.checks,["source-released","closed-rejected","uint32-wrap","host-field","visitor","staged-reply","failed-then-recovered"]);
	stock={normalize: out=>{assert.equal(out,"tariff:39,42,43,44\ntariff:89,42,93,94\ncallbacks:4,4,4\n");return out;}};
	stock.privateClientPath=process.env.LB_PRIVATE_CLIENT_PATH==="1";
}
if(r.ownership)
{
	assert.ok(!stock);assert.ok(["c","cpp","wit-wasi"].includes(r.profile)&&["full","result-only"].includes(r.ownership));
	const full=r.ownership==="full",count=r.profile==="cpp"?(full?197:3):(full?928:14);assert.equal(count,r.checks);
	stock={ownerSanitizer: full&&r.profile==="cpp",normalize: out=>{assert.equal(out,"owned-checked-record-"+(full?"":"result-only-")+r.profile+":"+count+"\n");return out;}};
	stock.privateClientPath=process.env.LB_PRIVATE_CLIENT_PATH==="1";
}
if(r.recursiveSdk)
{
	assert.ok(!stock);assert.ok(["c","cpp"].includes(r.profile));assert.equal(r.checks,r.profile==="c"?10207:14073);
	stock={privateClientPath: process.env.LB_PRIVATE_CLIENT_PATH==="1"};
}
if(r.siteSpec)
{
	assert.ok(!stock);const {suite,stdout: expected}=r.siteSpec;assert.equal(callbackBytes(expected),r.stdout);
	const json=["nested-records","subtype-field"].includes(suite);
	assert.ok(json||["specializations","subtype-scalar","aliases","lists","fixed-fin","fin-callback-input","fin-callback-reply","recursive-field"].includes(suite));
	stock={
		privateClientPath: process.env.LB_PRIVATE_CLIENT_PATH==="1"
		, normalize: out=>{
			if(json)assert.deepEqual(JSON.parse(out),JSON.parse(expected));else assert.equal(out,expected);return expected;
		}
	};
	if(suite==="specializations")
	{
		const {nativeSpecializationProbes}=await import("./lib/candidate-native-specialization-probes.mjs");
		stock.checkInstalledHeader=include=>nativeSpecializationProbes(r.profile,include);
	}
}
if(r.effectClient)
{
	const {suite,project,stdout}=r.effectClient;assert.ok(!stock&&["pulse","journal"].includes(suite));
	assert.equal(callbackBytes(project.source),r.cmake);assert.equal(callbackBytes(stdout),r.stdout);
	stock={project,linkSystemApis: suite==="journal"||r.profile==="c",normalize: out=>{assert.equal(out,stdout);return out;}};
	if(suite==="journal")
	{
		stock.prepareCall=cwd=>writeFile(join(cwd,"state"),"open",{flag: "wx"});
		stock.checkEffects=async cwd=>{const state=await readFile(join(cwd,"state"),"utf8");assert.equal(state,"closed");return {state};};
	}
}
process.stdout.write(JSON.stringify(await callbackSdkMove(r,archive,caller,stock)));
