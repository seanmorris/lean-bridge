/** @file Reconstruct fresh PHP-Wasm terminal observations and check installer provenance. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkZendInstallerFiles} from "../scripts/lib/stock-zend-install-metadata.mjs";
import {zendProcessAudit} from "../scripts/lib/stock-zend-process-audit.mjs";
import {guardedZendLoader} from "../scripts/lib/stock-zend-browser-loader.mjs";
import {checkOwnerMutations} from "./helpers/stock-zend-owner-audit-checks.mjs";
import {phpWasmCallableAudit,phpWasmFieldAudit,phpWasmNullAudit} from "../scripts/lib/stock-php-wasm-callable-audit.mjs";

test("only identical worker, recursive and ownership clients may use the verifier's browser harness",async()=>{
	const product=Symbol("product");
	for(const name of [
		"php-wasm-task-browser","php-wasm-recursive-callable-hosts"
		, "owned-php-wasm-browser","owned-checked-record-php-wasm-contexts"
	]) {
		const path="tests/helpers/"+name+".mjs",url=new URL("../"+path,import.meta.url);
		const body=await readFile(url);
		const load=guardedZendLoader(()=>product,file=>{
			assert.equal(file,path);
			return body;
		});
		assert.equal(await load(path),await import(url.href));
		assert.equal(await load("tests/helpers/brick-math.mjs"),product);
		const changed=guardedZendLoader(()=>product,()=>Buffer.concat([body,Buffer.from(" ")]));
		await assert.rejects(changed(path),/changed since the product build/u);
	}
});

for(const [name,slug,audit,count,digest] of [
	["fields","variants",phpWasmFieldAudit,50,"859f6f286ce347470386fa58d6635df3afdb0ac7e481756a750bc0846e1be108"]
	, ["null","host-null",phpWasmNullAudit,10,"5e5a6fbdd8928bf467f5b69048f51cc6ef6c888412b5b3619518a4b06d7651f8"]
])
	test("PHP-Wasm "+name+" binds both releases, public clients, observations and loaded libraries",async()=>{
		const path="../docs/evidence/package-repair-f3376a0/php-wasm-"+name+"-process-audit.json.gz";
		const raw=await readFile(new URL(path,import.meta.url));
		assert.equal(sha256(raw),digest);
		const text=gunzipSync(raw,{maxOutputLength: 16<<20}).toString(),pair=JSON.parse(text);
		assert.equal(text,canonicalJson(pair));
		const ids=await audit(pair);
		assert.equal(new Set(ids).size,count);
		assert.ok(ids.every(id=>id.startsWith("php-wasm/")));
		for(const change of [
			p=>{p.repaired.parent=p.historical.parent;}
			, p=>{p.historical.reports[slug].reverse();}
			, (p,row)=>{row.node="0".repeat(64);}
			, (p,row)=>{row.browser.executions.pop();}
			, (p,row,e)=>{e.requests.push(e.requests[0]);}
			, (p,row,e)=>{e.requests.find(r=>r.path.endsWith(".so")).sha256="0".repeat(64);}
			, (p,row,e)=>{if(name==="null")e.observation.nestedOptionDistinct=false;else e.observation.calls++;}
		]) {
			const changed=structuredClone(pair),row=changed.repaired.reports[slug][1];
			change(changed,row,row.browser.executions[1]);
			await assert.rejects(audit(changed),assert.AssertionError);
		}
	});
import {phpExactAudit,zendAuthorAudit,zendInstallAudit} from "../scripts/lib/stock-php-exact-audit.mjs";

for(const [suite,pin,sites] of [
	["workers","90efa9c2df0b167bdec59ce82cce07bf95fd825fe0d755a34e50651619c96f63",20]
	, ["recursive","2d2201f9acebc4373bbbb70f1227a94f853348f6c10bb7fe911761675c447700",12]
])
	test("guarded PHP-Wasm "+suite+": installations reproduce both releases",async()=>{
		const path="../docs/evidence/package-repair-f3376a0/zend-"+suite+"-process-audit.json";
		const raw=await readFile(new URL(path,import.meta.url));
		assert.equal(sha256(raw),pin);
		const audit=JSON.parse(raw);
		assert.equal(new Set(audit.positions).size,sites);
		assert.deepEqual(await zendInstallAudit(suite,audit),audit);
		const [first,second]=Object.keys(audit.reports);
		audit.reports[first]=audit.reports[second];
		await assert.rejects(zendInstallAudit(suite,audit),assert.AssertionError);
	});

for(const [suite,count,sites] of [["workers",2,20],["recursive",2,12]])
	test(suite+": bind each complete install including controls and relocated executions",async()=>{
		const reports=new Map();
		const load=async file=>{
			const bytes=await readFile(new URL("../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
			reports.set(file,bytes);
			return bytes;
		};
		const audit=await zendInstallAudit(suite,load);
		assert.equal(reports.size,count);
		assert.equal(new Set(audit.positions).size,sites);
		assert.deepEqual(await zendInstallAudit(suite,audit),audit);
		const first=reports.keys().next().value;
		await assert.rejects(zendInstallAudit(suite,()=>reports.get(first)),/changed/u);
		delete audit.reports[first];
		await assert.rejects(zendInstallAudit(suite,audit),assert.AssertionError);
	});

test("owners: validate both Composer applications on every route and release",async()=>{
	const path="../docs/evidence/package-repair-f3376a0/zend-owners-process-audit.json.gz";
	const raw=await readFile(new URL(path,import.meta.url));
	assert.equal(sha256(raw),"0a630a41d69b482cbed0311c481c16a0e83d336fdc65a13ea0e96f617b229c6d");
	const text=gunzipSync(raw,{maxOutputLength: 1<<20}).toString(),audit=JSON.parse(text);
	assert.equal(text,canonicalJson(audit));
	assert.equal(Object.keys(audit.reports).length,8);
	assert.equal(new Set(audit.positions).size,24);
	assert.deepEqual(await zendInstallAudit("owners",audit),audit);
	await checkOwnerMutations(audit.reports["control/ordinary-result-only.json"]);
	const name="repair/reviewed-result-only.json";
	for(const alter of [
		r=>{delete r[name];}
		, r=>{r[name].observed=r[name].baseline;}
		, r=>{r[name].metadata.pair=r[name].metadata.primary;}
		, r=>{r[name].metadata.primary["vendor/autoload.php"]+=" ";}
		, r=>{r[name].metadata.pair["vendor/composer/installed.json"]="{}";}
	]) {
		const bad=structuredClone(audit);
		alter(bad.reports);
		await assert.rejects(zendInstallAudit("owners",bad),assert.AssertionError);
	}
});

test("the guarded callback audit binds all eight reports to ten existing positions",async()=>{
	const path="../docs/evidence/package-repair-f3376a0/zend-callbacks-process-audit.json";
	const raw=await readFile(new URL(path,import.meta.url));
	assert.equal(sha256(raw),"cfdb740895d68e0b1793add74d41289a3f217ec505ea978f24e44ad76519e895");
	const audit=JSON.parse(raw);
	assert.equal(Object.keys(audit.reports).length,8);
	assert.equal(new Set(audit.positions).size,10);
	assert.deepEqual(await zendAuthorAudit("callbacks",audit),audit);
	delete audit.reports["callback-subtype-reviewed-ir-repair.json"];
	await assert.rejects(zendAuthorAudit("callbacks",audit),assert.AssertionError);
});

test("the four guarded scalar Subtype executions match their own full release reports",async()=>{
	const path="../docs/evidence/package-repair-f3376a0/zend-subtype-process-audit.json";
	const raw=await readFile(new URL(path,import.meta.url));
	assert.equal(sha256(raw),"20abaaf23fddaa28a9bb28164eb5ad346399d0cbbfbcef23917c0275e45b9b2f");
	const audit=JSON.parse(raw);
	assert.deepEqual(await zendAuthorAudit("subtype",audit),audit);
	delete audit.reports["subtype-reviewed-ir-repair.json"];
	await assert.rejects(zendAuthorAudit("subtype",audit),assert.AssertionError);
});

for(const [suite,count,sites] of [["subtype",4,4],["callbacks",8,10]])
	test(suite+" binds the Chromium executable and stock report to each release and route",async()=>{
		const reports=new Map();
		const load=async file=>{
			const [,id,route,stage]=/^(.+)-(ordinary-source|reviewed-ir)-(control|repair)\.json$/u.exec(file);
			const path="../docs/evidence/package-repair-f3376a0/zend-"+id+"-installs.json";
			const parent=JSON.parse(await readFile(new URL(path,import.meta.url)));
			const raw=canonicalJson(parent[stage].routes[route].execution);
			reports.set(file,raw);
			return raw;
		};
		const audit=await zendAuthorAudit(suite,load);
		assert.equal(reports.size,count);
		assert.equal(audit.positions.length,sites);
		assert.deepEqual(await zendAuthorAudit(suite,audit),audit);
		await assert.rejects(zendAuthorAudit(suite,name=>reports.get(name.replace("-repair.","-control."))),/changed/u);
		await assert.rejects(zendAuthorAudit(suite,name=>{
			const report=JSON.parse(reports.get(name));
			report.stock.installed.boundary.chromium="0".repeat(64);
			return canonicalJson(report);
		}),/changed/u);
	});

test("exact PHP reports bind the installed signatures, prices, proofs and iterator",async()=>{
	const read=file=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
	const raw=await read("php-exact-process-audit.json"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"86ba665d1b69c4de3e4362ee6544d988020424bc65f08b6902bfe76bad7b8a1d");
	const {positions}=await phpExactAudit(audit);
	assert.equal(positions.filter(id=>id.startsWith("php-wasm/")).length,36);
	assert.equal(positions.filter(id=>id.startsWith("php-native/")).length,4);
	assert.deepEqual((await phpExactAudit(read)).record,audit);
	const missing=structuredClone(audit);
	delete missing.reports["zend-signature-defaults-control.json"];
	await assert.rejects(phpExactAudit(missing),assert.AssertionError);
	await assert.rejects(phpExactAudit(file=>read(file==="php-proof-installs.json"?"php-proof-control.json":file)),/php-proof-installs.json changed/u);
	await assert.rejects(phpExactAudit(async file=>{
		const bytes=await read(file);
		if(file!=="php-wasm-iterator-installs.json")return bytes;
		const altered=JSON.parse(bytes);
		altered.replayReceipt="0".repeat(64);
		return canonicalJson(altered);
	}),/php-wasm-iterator-installs.json changed/u);
});

test("PHP-Wasm callable replays bind both public hosts to their own release and installed result",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/php-wasm-callable-process-audit.json",import.meta.url));
	assert.equal(sha256(raw),"b86dcc318953bbaa1d8020e5a65fcd55d846011fc32388816e65891830be5ae4");
	const pair=JSON.parse(raw);
	assert.equal((await phpWasmCallableAudit(pair)).length,220);
	for(const mutate of [
		(p,r)=>{r.browserHash="0".repeat(64);}
		, (p,r)=>{r.parent=p.historical.parent;}
		, (p,r)=>{r.reports.callables.reverse();}
		, (p,r)=>{delete r.reports["structured-callables"];}
		, (p,r,results)=>{results.pop();}
		, (p,r,results)=>{results[4].bailoutRecovery=false;}
		, (p,r,results)=>{results[3].arrangement="composer";}
		, p=>{p.historical.reports.callables[0].observations[0].checks++;}
	]) {
		const changed=structuredClone(pair),report=changed.repaired;
		mutate(changed,report,report.reports["structured-callables"][1].observations);
		await assert.rejects(phpWasmCallableAudit(changed),assert.AssertionError);
	}
});

const pins={
	gauge: ["2d686d4c122bfa6187ea17240530a7e3b409f2a413a859195ae0786349a9cd98",2]
	, ticket: ["3b08eec943dec2dd6610e42ac4d5e52c1312d294f33e1d0f7ec25da3b219b91b",4]
	, envelope: ["7a955e6ec5efd66a84598babf4a41900838bd96069e307fb2a2b91588f97666e",2]
};
const load=async suite=>{
	const file="../docs/evidence/package-repair-f3376a0/zend-"+suite+"-process-audit.json.gz";
	const raw=await readFile(new URL(file,import.meta.url));
	assert.equal(sha256(raw),pins[suite][0]);
	const text=gunzipSync(raw,{maxOutputLength: 16<<20}).toString(),report=JSON.parse(text);
	assert.equal(text,canonicalJson(report));
	return report;
};
for(const [suite,[,count]] of Object.entries(pins))
	test(suite+" retains all four complete installations and both placements",async()=>{
		const receipt=await load(suite);
		assert.equal((await zendProcessAudit(suite,receipt)).positions.length,count);
		assert.equal(Object.keys(receipt.installs).length,4);
	});

test("fresh Zend reports bind the live observer and reject unknown replacements",async()=>{
	const previous=await load("gauge");
	const path="tests/helpers/installed-browser-diagnostics.mjs";
	const fresh=await zendProcessAudit("gauge",async name=>previous.installs[name]);
	assert.equal(fresh.sources[path],sha256(await readFile(path)));
	assert.notEqual(fresh.sources[path],previous.sources[path]);
	await zendProcessAudit("gauge",fresh,true);
	await assert.rejects(zendProcessAudit("gauge",previous,true),/installed-browser-diagnostics/u);
	await assert.rejects(zendProcessAudit("gauge",fresh),/installed-browser-diagnostics/u);
	fresh.sources[path]="0".repeat(64);
	await assert.rejects(zendProcessAudit("gauge",fresh,true),/installed-browser-diagnostics/u);
});
test("a late diagnostic invalidates an otherwise successful Ticket replay",async()=>{
	const receipt=await load("ticket");
	const {trace}=receipt.installs["reviewed-repair"];
	const last=trace.events.findLast(event=>event.host==="Chromium");
	last.diagnostics.push("shutdown error");
	await assert.rejects(zendProcessAudit("ticket",receipt),/reviewed-repair/u);
});

test("rehashed installer files still reject a foreign feed, wrong archive or inconsistent autoloader",async()=>{
	const {installs}=await load("gauge");
	for(const [file,edit] of [
		["package-lock.json",s=>s.replace("127.0.0.1","192.0.2.1")]
		, ["node_modules/.package-lock.json",s=>s.replace("/archives/","/archives/bad")]
		, ["composer.lock",s=>s.replace("content-hash","stale-hash")]
		, ["vendor/composer/installed.json",s=>s.replace("/feed/","/foreign/")]
		, ["vendor/composer/autoload_real.php",s=>s.replace(/Init[a-f0-9]{32}/u,"Init"+"0".repeat(32))]
	]) {
		const {execution: {stock},capture}=structuredClone(installs["ordinary-control"]);
		const text=edit(capture.metadata[file]);assert.notEqual(text,capture.metadata[file]);
		capture.metadata[file]=text;
		const id={bytes: Buffer.byteLength(text),sha256: sha256(text)};
		capture.files[file]=id;stock.files[file]=id;
		for(const placement of Object.values(stock.placements))
		{
			placement.deployment=sha256(canonicalJson(stock.files));
			for(const page of placement.browser)for(const r of page.requests)if(r.path===file)Object.assign(r,id);
		}
		assert.throws(()=>checkZendInstallerFiles(capture,stock),{code: "ERR_ASSERTION"},file);
	}
});
