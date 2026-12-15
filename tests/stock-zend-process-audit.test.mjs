/** @file Reconstruct fresh PHP-Wasm terminal observations and check installer provenance. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkZendInstallerFiles} from "../scripts/lib/stock-zend-install-metadata.mjs";
import {zendProcessAudit} from "../scripts/lib/stock-zend-process-audit.mjs";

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
