/** @file No compiler control, archive identity or installed result can change during a guarded replay. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedProcessAudit} from "../scripts/lib/stock-managed-process-audit.mjs";
import {recheckJvmFields} from "../scripts/lib/stock-jvm-field-audit.mjs";
import {managedCorpusAudit} from "../scripts/lib/stock-managed-corpus-audit.mjs";

const read=file=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));

test("stock managed corpus observations cannot move between build routes or releases",async()=>{
	const bytes=await read("managed-corpus-process-audit");
	const audit=JSON.parse(bytes);
	assert.equal(sha256(bytes),"28ad50248576ab887aba5bbb0783a05bbf9c44ffba4a97426ef6780b388dd9fe");
	const {record,positions}=await managedCorpusAudit(audit);
	assert.equal(positions.length,650);
	assert.deepEqual(record,audit);
	for(const mutate of [
		r=>{delete r.reports["jvm-historical"];}
		, r=>{r.reports["nuget-repaired"]=r.reports["nuget-historical"];}
		, r=>{r.reports["jvm-repaired"].sha256="a".repeat(64);}
		, r=>{r.reports["jvm-repaired"].clients--;}
		, r=>{r.positions=sha256(canonicalJson(positions.slice(1)));}
	]) {
		const changed=structuredClone(audit);
		mutate(changed);
		await assert.rejects(managedCorpusAudit(changed),assert.AssertionError);
	}
});

test("the managed collector rejects an empty, truncated or cross-release transcript",async()=>{
	for(const input of ["", "{}", canonicalJson({mode: "repaired",observations: []})])
		await assert.rejects(managedCorpusAudit(async()=>input),/jvm-historical original callers/u);
});

for(const [family,digest,count,positions] of [
	["envelope","7f2e4c4d8c0d7c83fa87ed3b4433b746f50c0cdfc383ad6cc209c72c669f85ca",4,4]
	, ["subtype","b1355bbb8ae00b1faa6248dcf8e0413544bd7232809b13a89e11b3ba65921a09",6,6]
	, ["option-fin","14fd0d4faadaa0e87a82c917cd6d8e65b965b47c2a1da697fb7194f3bfc16dbb",6,8]
	, ["jvm-workers","4572667ef07ee63ef4009270f313b7fbf9392e497b02ad3ba7301a0863a3fe88",2,40]
	, ["clr-workers","fa82198ebc0fd209c041bd183b13eeddb5f926477404175dde636cd44038f0c5",2,20]
	, ["jvm-fields","477cdb0827abe9773ae08c041a4ea42d6bfeb5f11f006e0efa8e740504d982a6",2,96]
	, ["collections","1de3280b348a2d4b188c78da8634961e91cf87b17e2ba379f834281ea34db0cc",6,104]
	, ["ticket","4061a37091bdeadeb9328c96ec47f392b2123b1723bf28111e49926a9c397c42",2,52]
	, ["ticket-fields","c38055aaf1df3fe00b3620bd5b30a6704a5a5c0bfb30e83aa6c05598e5e17d3f",4,44]
	, ["specializations","fc8dbe2e7b568b39ec0608833a6681d4f1ef99fb9e0597997a6c3b4776769de8",3,18]
]) {
	test(family+" replays reconstruct every guarded application on both products",async()=>{
		const raw=await read("managed-"+family+"-process-audit");
		assert.equal(sha256(raw),digest);
		const audit=JSON.parse(raw);
		assert.equal(Object.keys(audit.reports).length,count);
		assert.equal(audit.positions.length,positions);
		assert.deepEqual(await managedProcessAudit(family,audit),audit);
		delete audit.reports[Object.keys(audit.reports)[0]];
		await assert.rejects(managedProcessAudit(family,audit));
	});
}

test("Ticket fields exclude the exchange audit and reject a substituted class or application report",async()=>{
	const previous=JSON.parse(await read("managed-ticket-process-audit"));
	const audit=JSON.parse(await read("managed-ticket-fields-process-audit"));
	assert.equal(new Set([...previous.positions,...audit.positions]).size,96);
	for(const change of [
		row=>{row.binaries.java="0".repeat(64);}
		, row=>{row.binaries.exchange=row.binaries.dotnet;}
		, row=>{row.observed=audit.reports["ticket-fields-historical-reviewed"].observed;}
	]) {
		const bad=structuredClone(audit);
		change(bad.reports["ticket-fields-repaired-reviewed"]);
		await assert.rejects(managedProcessAudit("ticket-fields",bad),assert.AssertionError);
	}
});

test("collections require each deployment file, original package bytes and both relocation results",async()=>{
	const audit=JSON.parse(await read("managed-collections-process-audit"));
	const replay=async name=>{
		if(!name.startsWith("dotnet-"))return JSON.parse(await read(name));
		const mode=name.endsWith("-historical")?"historical":"repaired";
		const fresh=JSON.parse(await read("dotnet-collections"+(mode==="historical"?"-control":"")));
		for(const [i,row] of fresh.named.entries())
		{
			row.deployment=structuredClone(audit.deployments[mode][i]);
			row.deployed=sha256(canonicalJson(row.deployment));
		}
		return fresh;
	};
	assert.deepEqual(await managedProcessAudit("collections",replay),audit);
	for(const modify of [
		d=>{delete d["Consumer.runtimeconfig.json"];}
		, d=>{d["Consumer.deps.json"].sha256="0".repeat(64);}
		, d=>{d["LeanBridge.Collections.dll"].sha256="0".repeat(64);}
		, d=>{d["runtimes/linux-x64/native/libcollections.so"].bytes++;}
		, d=>{d["Consumer.dll"].bytes++;}
	]) {
		await assert.rejects(managedProcessAudit("collections",async name=>{
			const fresh=await replay(name);
			if(name==="dotnet-collections-repaired")
			{
				const row=fresh.named[1];
				modify(row.deployment);
				row.deployed=sha256(canonicalJson(row.deployment));
			}
			return fresh;
		}),assert.AssertionError);
	}
	for(const host of ["ruby","python"])
		await assert.rejects(managedProcessAudit("collections",async name=>{
			const fresh=await replay(name);
			if(name===host+"-collections")fresh.named[0][0].stages.pop();
			return fresh;
		}),assert.AssertionError);
});

test("JVM field replay rejects a substituted caller, missing compiler refusal or missing route on either product",async()=>{
	const originals=new Map();
	await recheckJvmFields((name,row)=>originals.set(name,row));
	assert.equal(originals.size,2);
	for(const [target,report] of originals)
	{
		assert.equal(report.observations.length,12);
		for(const change of [
			rows=>{rows.find(r=>r.suite==="variants"&&r.profile==="kotlin").source="0".repeat(64);}
			, rows=>{rows[0].rejections.pop();}
			, rows=>{rows.pop();}
		])
			await assert.rejects(managedProcessAudit("jvm-fields",name=>{
				const row=structuredClone(originals.get(name));
				if(name===target)change(row.observations);
				return row;
			}),error=>error instanceof assert.AssertionError&&error.message.includes(target));
	}
});

test("Ticket process evidence cannot claim .NET, separate JVM field calls or a replay of just one release",async()=>{
	const audit=JSON.parse(await read("managed-ticket-process-audit"));
	assert.deepEqual(Object.keys(audit.reports).sort(),["ticket-historical","ticket-repaired"]);
	assert.notEqual(audit.reports["ticket-historical"].report,audit.reports["ticket-repaired"].report);
	assert.ok(!audit.positions.some(id=>id.startsWith("dotnet/")));
	for(const host of ["java","kotlin","php-native"])
	{
		const positions=audit.positions.filter(id=>id.startsWith(host+"/"));
		assert.equal(positions.length,host==="php-native"?24:14);
		assert.equal(positions.some(id=>id.endsWith("/field")),host==="php-native");
	}
	for(const mutate of [
		r=>{r.reports["ticket-repaired"]=r.reports["ticket-historical"];}
		, r=>{r.positions.push("dotnet/callback/ordinary-source/callback-result");}
		, r=>{r.positions.pop();}
	]) {
		const changed=structuredClone(audit);
		mutate(changed);
		await assert.rejects(managedProcessAudit("ticket",changed),assert.AssertionError);
	}
});

test("specialization fingerprints cannot mask changed clients, boundaries or a missing author",async()=>{
	const family="specializations",name="managed-specializations";
	for(const change of [
		row=>{row.routes[0].installed.dotnet[0].caller="0".repeat(64);}
		, row=>{row.routes[0].installed.java[1].installed="wrong";}
		, row=>{row.routes[1].installed.kotlin.pop();}
		, row=>{row.routes.pop();}
	]) {
		await assert.rejects(managedProcessAudit(family,async file=>{
			const row=JSON.parse(await read(file));
			if(file===name)change(row);
			return row;
		}),/managed-specializations/u);
	}
});

test("a CLR verifier change cannot mask a different deployment or missed shutdown",async()=>{
	const load=async name=>{
		const prefix=name.endsWith("-control")?"../candidate-226b7fe8/":"";
		const {report}=JSON.parse(await read(prefix+"clr-worker-delivery"));
		return {...report,verifier: "1".repeat(40)};
	};
	const audit=await managedProcessAudit("clr-workers",load);
	assert.equal(audit.positions.length,20);
	assert.deepEqual(await managedProcessAudit("clr-workers",audit),audit);
	for(const line of ["retired native drain: 1 -> 1","retired native drain: 4294967296 -> 0","other: 0 -> 0"])
	{
		const bad=structuredClone(audit);
		bad.reports["clr-workers-control"].drains[0]=line;
		await assert.rejects(managedProcessAudit("clr-workers",bad),/invalid CLR native drain/u);
	}
	for(const change of [
		row=>{delete row.outputs.relocated.shutdown;}
		, row=>{row.files["Client.dll"]="1".repeat(64);}
		, row=>{delete row.restored.peer;}
	]) {
		await assert.rejects(managedProcessAudit("clr-workers",async name=>{
			const report=await load(name);
			if(name==="clr-workers-repair")change(report.records.second.reviewed);
			return report;
		}),/clr-workers-repair/u);
	}
});

test("a JVM worker verifier revision cannot hide a changed class, missing peer or dropped call",async()=>{
	const load=async name=>({...JSON.parse(await read(name)),verifier: "1".repeat(40)});
	const audit=await managedProcessAudit("jvm-workers",load);
	assert.equal(audit.positions.length,40);
	assert.deepEqual(await managedProcessAudit("jvm-workers",audit),audit);
	for(const change of [
		s=>{s.outputs.pop();}
		, s=>{delete s.compiled["Installed.class"];}
		, s=>{delete s.closure[Object.keys(s.closure).find(k=>k.includes("workshop-peer"))];}
	]) {
		await assert.rejects(managedProcessAudit("jvm-workers",async name=>{
			const row=await load(name);
			if(name==="jvm-worker-installs")change(row.groups.reviewed[1].semantic);
			return row;
		}),/jvm-worker-installs/u);
	}
});

test("recomputed Envelope deployment digests cannot mask changed packages or client results",async()=>{
	const reports={};
	for(const [age,suffix] of [["control","controls"],["repaired","installs"]])
	{
		const {records}=JSON.parse(await read("recursive-envelope-stock-"+suffix));
		for(const row of records)reports["envelope-"+age+"-"+row.route]=row;
	}
	const load=async name=>structuredClone(reports[name]);
	const audit=await managedProcessAudit("envelope",load);
	assert.equal(audit.positions.length,4);
	assert.deepEqual(await managedProcessAudit("envelope",audit),audit);
	for(const change of [
		(t)=>{t.deployment["LeanBridge.Recursive.dll"].sha256="2".repeat(64);}
		, (t)=>{delete t.deployment["Consumer.runtimeconfig.json"];}
		, (t)=>{t.first="wrong";}
		, (t,r)=>{delete r.stock["php-native"].original.observations.relocated.strict;}
	]) {
		await assert.rejects(managedProcessAudit("envelope",async name=>{
			const r=await load(name);
			if(name==="envelope-repaired-reviewed-ir")
			{
				const t=r.stock.dotnet.boundary;
				change(t,r);
				t.deployed=sha256(canonicalJson(t.deployment));
			}
			return r;
		}));
	}
});

test("ownership binds all six guarded reports and all four package variants",async()=>{
	const raw=await read("managed-ownership-process-audit");
	assert.equal(sha256(raw),"c120f905e53ada2f6463170543329d515efc7bc3365948dc6b8da681f2fb5439");
	const audit=JSON.parse(raw);
	assert.equal(Object.keys(audit.reports).length,6);
	assert.equal((await managedProcessAudit("ownership",audit)).positions.length,60);
	for(const change of [
		r=>{r["owned-nuget-installs"].deployed.pop();}
		, r=>{delete r["owned-maven-install-controls"];}
		, r=>{r["owned-composer-installs"].report="4".repeat(64);}
	]) {
		const altered=structuredClone(audit);
		change(altered.reports);
		await assert.rejects(managedProcessAudit("ownership",altered));
	}
});

test("a local NuGet build cannot hide a different owner, package or relocated result",async()=>{
	for(const [report,change] of [
		["owned-nuget-install-controls",row=>{row.trace.relocated="wrong";}]
		, ["owned-nuget-installs",row=>{row.trace.api="1".repeat(64);}]
		, ["owned-maven-install-controls",row=>{delete row.clients.kotlin;}]
		, ["owned-maven-installs",row=>{row.clients.java.relocated="wrong";}]
		, ["owned-composer-install-controls",row=>{row.trace.archive="2".repeat(64);}]
		, ["owned-composer-installs",row=>{delete row.trace.calls;}]
	]) {
		await assert.rejects(managedProcessAudit("ownership",async name=>{
			const value=JSON.parse(await read(name));
			if(name.startsWith("owned-nuget-"))value.installs[3].trace.deployed="3".repeat(64);
			if(name===report)change(value.installs[3]);
			return value;
		}),new RegExp(report,"u"));
	}
});

test("optional Fin replies retain negative calls and the exact installed package on every host",async()=>{
	for(const [report,change] of [
		["managed-option-fin-dotnet-installs",result=>{result.trace.relocated="wrong";}]
		, ["managed-option-fin-jvm-install-control",result=>{delete result.trace.resolution;}]
		, ["managed-option-fin-php-native-installs",result=>{delete result.trace.observations.relocated;}]
	]) {
		await assert.rejects(managedProcessAudit("option-fin",async name=>{
			const value=JSON.parse(await read(name));
			if(name.includes("-dotnet-"))value.rows[0].results[0].trace.deployed="4".repeat(64);
			if(name===report)change(value.rows[0].results[1]);
			return value;
		}),new RegExp(report,"u"));
	}
});

test("direct Subtype rechecks include exactly the changed launchers and both public programs",async()=>{
	const load=async name=>{
		const source=name.includes("-control-")?"direct-subtype-install-control":"direct-subtype-installs";
		return JSON.parse(await read(source)).apps[name.replace(/^direct-subtype-(control|repaired)-/u,"")];
	};
	const audit=await managedProcessAudit("subtype",load);
	assert.deepEqual([...new Set(audit.positions.map(id=>id.split("/")[0]))].sort(),["dotnet","php-native","ruby"]);
	assert.equal(audit.positions.length,6);
	assert.equal(Object.keys(audit.reports).length,6);
	for(const profile of ["dotnet","php-native","ruby"])
	{
		const target="direct-subtype-repaired-"+profile;
		await assert.rejects(managedProcessAudit("subtype",async name=>{
			const report=await load(name);
			if(name===target)report.rows[1].sources.pop();
			return report;
		}),new RegExp(target,"u"));
	}
});

test("checked callbacks require both repaired suites and all eight historical Maven/Composer controls",async()=>{
	const raw=await read("managed-callbacks-process-audit");
	assert.equal(sha256(raw),"5b3aa777afe17e5c52cdf4abd1ad7071d9ca7932ab5782825b651221a76512f8");
	const r=JSON.parse(raw);
	assert.equal(Object.keys(r.reports).length,10);
	assert.equal((await managedProcessAudit("callbacks",r)).positions.length,40);
	for(const change of [
		v=>{delete v.reports["subtype-reviewed-php-native"];}
		, v=>{v.reports["managed-callback-fin"].deployed.reverse();}
		, v=>{v.reports["fin-ordinary-maven"].deployed.push("2".repeat(64));}
	]) {
		const altered=structuredClone(r);change(altered);
		await assert.rejects(managedProcessAudit("callbacks",altered));
	}
});
test("a different Maven launcher cannot pass as the original callback toolchain",async()=>{
	const {controls}=JSON.parse(await read("managed-refinement-install-controls"));
	const raw=await read("../candidate-226b7fe8/managed-callback-fin"),old=JSON.parse(raw);
	const local=controls.fin.ordinary.maven;
	const first={
		scope: "historical-managed-callback-named-maven"
		, kind: "fin",route: "ordinary",parent: sha256(raw)
		, product: old.candidate,upload: old.hosted.uploads["first-ordinary"].upload
		, local
	};
	const calls=[];
	await assert.rejects(managedProcessAudit("callbacks",async name=>{
		calls.push(name);return first;
	}),/fin-ordinary-php-native/u);
	assert.deepEqual(calls,["fin-ordinary-maven","fin-ordinary-php-native"]);
	local.versions.maven="52f77c5ec49f787c9c417ebed5d6efd9922f44a202f217376e4f94c0d74f3549";
	await assert.rejects(managedProcessAudit("callbacks",async()=>first),/fin-ordinary-maven/u);
});
test("both guarded managed proof releases reconstruct across all three languages",async()=>{
	const raw=await read("managed-proof-process-audit");
	assert.equal(sha256(raw),"5b4871e0d514f0545e2634cf38ac09d8852ee788700d1c54bf20c10bc1ece44b");
	const r=JSON.parse(raw);
	assert.equal((await managedProcessAudit("proof",r)).positions.length,12);
	for(const change of [
		v=>{delete v.reports["proof-earlier-jvm"];}
		, v=>{v.reports["proof-repaired-dotnet"].deployed.reverse();}
		, v=>{v.reports["proof-earlier-jvm"].deployed.push("1".repeat(64));}
	]) {
		const altered=structuredClone(r);change(altered);
		await assert.rejects(managedProcessAudit("proof",altered));
	}
});
test("a fresh deployment hash cannot hide a changed result or missing negative proof caller",async()=>{
	const {releases}=JSON.parse(await read("managed-proof-dotnet"));
	for(const change of [
		c=>{delete c.negative;}
		, c=>{c.relocated="wrong";}
		, c=>{c.archive="1".repeat(64);}
	]) {
		const app=structuredClone(releases.earlier.application);
		const client=app.installs[0].clients.dotnet;
		client.deployed="2".repeat(64);change(client);
		await assert.rejects(managedProcessAudit("proof",async()=>app),/proof-earlier-dotnet/u);
	}
});
test("all twelve managed signature reports reconstruct across 24 existing positions",async()=>{
	const raw=await read("managed-signatures-process-audit");
	assert.equal(sha256(raw),"8670a21d6c1849ab83544965534b07d9a11be2d812013be094591f48a73f8709");
	const r=JSON.parse(raw);
	assert.equal(Object.keys(r.reports).length,12);
	assert.equal((await managedProcessAudit("signatures",r)).positions.length,24);
	for(const change of [
		v=>{delete v.reports["sig-control-dependent-jvm"];}
		, v=>{v.reports["sig-repaired-direct-fin-dotnet"].deployed.pop();}
		, v=>{v.reports["sig-repaired-defaults-jvm"].report="1".repeat(64);}
	]) {
		const altered=structuredClone(r);change(altered);
		await assert.rejects(managedProcessAudit("signatures",altered));
	}
});
test("managed signature replays check both calls and the defaults compiler refusals",async()=>{
	const {applications}=JSON.parse(await read("managed-defaults-install-controls"));
	const reports={
		"sig-control-direct-fin-dotnet": JSON.parse(await read("managed-direct-fin-install-controls")).applications.dotnet
		, "sig-repaired-direct-fin-dotnet": JSON.parse(await read("managed-direct-fin-dotnet-installs")).repaired.application
	};
	for(const change of [
		c=>{delete c.negative;}
		, c=>{c.results[1].relocated="wrong";}
		, c=>{c.results.pop();}
	]) {
		const app=structuredClone(applications.dotnet);
		const client=app.installs[1].clients.dotnet;
		client.results[0].deployed="3".repeat(64);change(client);
		await assert.rejects(managedProcessAudit("signatures",async name=>
			name==="sig-control-defaults-dotnet"?app:reports[name]),/sig-control-defaults-dotnet/u);
	}
});
