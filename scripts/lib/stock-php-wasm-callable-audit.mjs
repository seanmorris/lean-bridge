/** @file Authenticate the copied PHP-Wasm clients against installed results for each release. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {repairedPhpWasmInventory} from "./repaired-php-wasm-deliveries.mjs";
import {installedPhpNullBatch} from "./repaired-php-null-inventory.mjs";

const suites=["callables","structured-callables"];
const fields=["aliases","collections","compounds","variants"];
const read=folder=>readFile(new URL("../../docs/evidence/"+folder+"/php-wasm-corpus-hosted.json",import.meta.url));

/**
 * Bind every guarded browser and Node result to its original execution and separately installed Node digest.
 * The full hosted matrix includes Composer. The embedded replay does not.
 *
 * @param raw - Original release receipt.
 * @param mode - Historical control or repaired installation.
 * @param report - Output of the guarded replay.
 */
function checkRelease(raw,mode,report)
{
	const parent=JSON.parse(raw);
	assert.deepEqual(Object.keys(report.reports).sort(),suites);
	for(const slug of suites)
	{
		const {hosted,install}=parent.suites[slug],rows=report.reports[slug];
		assert.deepEqual(rows.map(row=>row.route),hosted.rows.map(row=>row.path));
		for(const [i,{route,observations}] of rows.entries())
		{
			assert.equal(report.browserHash,hosted.routes[route].tools.browser);
			const calls=hosted.rows[i].calls.filter(([,arrangement])=>arrangement!=="composer");
			assert.deepEqual(observations.map(x=>[x.realm,x.arrangement,x.loading,x.mode,x.checks]),calls);
			for(const {realm,arrangement,...result} of observations)
			{
				const run=install.routes[route].runs.find(x=>x.loading===result.loading&&x.mode===result.mode);
				assert.equal(sha256(canonicalJson(result)),run.observed,[mode,slug,route,realm,arrangement].join("/"));
			}
			assert.deepEqual(rows[i],{route,observations});
		}
	}
	assert.deepEqual(report,{mode,parent: sha256(raw),browserHash: report.browserHash,reports: report.reports});
}

/**
 * Check both independently collected transcripts while indexing only repaired case IDs.
 *
 * @param pair - Historical and repaired transcripts.
 */
export const phpWasmCallableAudit=pair=>checkPair(pair,suites,checkRelease);

/**
 * Check each browser request and compare full PHP results and load phases
 * with the independent Node run for that exact route and mode.
 *
 * @param raw - Authenticated corpus receipt.
 * @param mode - Release selection.
 * @param report - Relocated application transcript.
 * @param [nullable] - Select the separate HostNull archive and its two authenticated callers.
 */
function checkFields(raw,mode,report,nullable=false)
{
	const parent=JSON.parse(raw),selected=nullable?["host-null"]:fields;
	assert.deepEqual(Object.keys(report.reports).sort(),selected);
	for(const slug of selected)
	{
		const hosted=nullable?parent:parent.suites[slug].hosted,rows=report.reports[slug];
		assert.deepEqual(rows.map(row=>row.route),hosted.rows.map(row=>nullable?row.route:row.path));
		for(const [i,{route,browser}] of rows.entries())
		{
			const original=hosted.rows[i];
			const node=nullable?parent.installs[i].run:parent.suites[slug].install.routes[route];
			if(nullable)assert.equal(parent.installs[i].route,route);
			const rec=nullable?original:hosted.routes?.[route]??original.installed;
			const driver=original.packet?.drivers??hosted.drivers??rec.programs;
			const binary=original.packet?.browser??rec.browser??rec.tools.browser;
			const {executions}=browser;
			assert.deepEqual(browser,{executableSha256: binary,version: rec.browserVersion,executions});
			assert.deepEqual(rows[i],{route,browser,node: sha256(canonicalJson(node))});
			assert.equal(executions.length,node.runs.length);
			for(const [j,execution] of executions.entries())
			{
				const {realm,arrangement,loading,mode: typing,requests,...result}=execution;
				const run=node.runs[j];
				assert.deepEqual([realm,arrangement,loading,typing],["chromium","bundled",run.loading,run.mode]);
				assert.equal(sha256(canonicalJson(result)),run.observed,[mode,slug,route,loading,typing].join("/"));
				const assets=new Map(requests.map(r=>[r.path,r]));
				assert.equal(assets.size,requests.length);
				for(const file of ["driver.mjs","request-embedded.json",typing+".php"])
					assert.equal(assets.get(file)?.sha256,node.callers[file],file);
				assert.equal(assets.get("browser.mjs")?.sha256,driver["browser.mjs"]);
				for(const file of ["index.html","bundled/consumer.mjs","node_modules/php-wasm/PhpWeb.mjs"])
					assert.ok(assets.has(file),file);
				assert.ok(requests.some(r=>/^node_modules\/php-wasm\/[^/]+\.wasm$/u.test(r.path)));
				const libraries=requests.filter(r=>r.path.endsWith(".so"));
				assert.equal(libraries.length,Object.keys(rec.libraries).length);
				for(const {bytes,sha256: hash} of Object.values(rec.libraries))
					assert.equal(libraries.filter(r=>r.sha256===hash&&r.bytes===bytes).length,1);
			}
		}
	}
	assert.deepEqual(report,{mode,parent: sha256(raw),reports: report.reports});
}

/**
 * Count field positions once even if multiple suites exercise the same API.
 *
 * @param pair - Historical and repaired field transcripts.
 */
export const phpWasmFieldAudit=pair=>checkPair(pair,fields,checkFields);

/**
 * Authenticate the two independent HostNull application replays against their
 * original Node and browser receipts, without claiming a native PHP run.
 *
 * @param pair - Historical and repaired HostNull transcripts.
 */
export async function phpWasmNullAudit(pair)
{
	const bytes=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
	const ids=await installedPhpNullBatch(bytes,new Set());
	assert.deepEqual(Object.keys(pair).sort(),["historical","repaired"]);
	checkFields(await bytes("php-wasm-null-control.json"),"historical",pair.historical,true);
	checkFields(await bytes("php-wasm-null.json"),"repaired",pair.repaired,true);
	const positions=ids.filter(id=>id.startsWith("php-wasm/"));
	assert.equal(positions.length,10);
	return positions;
}

/**
 * Authenticate both parents and assign shared positions to the existing callable audit.
 *
 * @param pair - Transcripts keyed by release.
 * @param selected - Suite group exercised by the replay.
 * @param check - Validator for one release's observations.
 */
async function checkPair(pair,selected,check)
{
	const historical=await read("successor-c601940"),repaired=await read("package-repair-f3376a0");
	assert.equal(sha256(repaired),"6b8c44336572a0ef0a36b0e5c35cbc957843410212cef770c7835e3059a65c3f");
	const bundle=JSON.parse(repaired);
	repairedPhpWasmInventory(historical,bundle);
	assert.deepEqual(Object.keys(pair).sort(),["historical","repaired"]);
	for(const [mode,raw] of Object.entries({historical,repaired}))check(raw,mode,pair[mode]);
	const callable=suites.flatMap(slug=>bundle.suites[slug].positions).sort();
	assert.equal(new Set(callable).size,callable.length);
	if(selected===suites)return callable;
	const unique=new Set(fields.flatMap(slug=>bundle.suites[slug].positions));
	const remaining=[...unique].filter(id=>!callable.includes(id)).sort();
	assert.deepEqual([...callable,...remaining].sort(),bundle.positions);
	return remaining;
}
