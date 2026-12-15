/** @file Requalify complete stock PHP-Wasm applications under the session-wide Chromium guard. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {beforeInstalledReleaseSource} from "../../tests/helpers/installed-release-source-history.mjs";
import {installedStockGaugeFieldCases} from "./stock-zend-gauge-keys.mjs";
import {installedStockZendTicketCases} from "./stock-zend-ticket-keys.mjs";
import {installedStockZendEnvelopeCases} from "./stock-zend-envelope-keys.mjs";
import {checkStockGauge} from "./stock-zend-gauge-evidence.mjs";
import {checkStockTicket} from "./stock-zend-ticket-evidence.mjs";
import {checkStockEnvelope} from "./stock-zend-envelope-evidence.mjs";
import {checkZendInstallerFiles,zendInstallerFiles} from "./stock-zend-install-metadata.mjs";

const suites={
	gauge: [installedStockGaugeFieldCases,checkStockGauge]
	, ticket: [installedStockZendTicketCases,checkStockTicket]
	, envelope: [installedStockZendEnvelopeCases,checkStockEnvelope]
};
const hash=value=>sha256(canonicalJson(value));
const read=file=>readFile(new URL("../../"+file,import.meta.url));

/**
 * Replace only the exact eight locally generated file identities and recompute their dependent hashes.
 * Unlike Ticket and Gauge, the prior Envelope record did not retain a complete file index.
 *
 * @param entry - A copy of the previously authenticated author with its original trace, if present.
 * @param files - Complete index captured from the new installation.
 */
function updateDeployment(entry,files)
{
	const {stock}=entry.execution,trace=entry.trace??entry.execution.trace;
	if(stock.files)
	{
		for(const file of zendInstallerFiles)stock.files[file]=files[file];
		assert.deepEqual(stock.files,files);
	}
	const update=observations=>{
		for(const observation of observations)
			for(const request of observation.requests??[])
				if(zendInstallerFiles.includes(request.path))Object.assign(request,files[request.path]);
	};
	for(const placement of Object.values(stock.placements))
	{
		placement.deployment=hash(files);
		update(placement.browser);
	}
	stock.relocated=hash(stock.placements.relocated);
	if(trace)
	{
		update(trace.events);
		trace.candidate=hash({candidate: stock});
	}
}

/**
 * Verify fresh complete reports, including the actual raw Node and Chromium events where retained.
 *
 * @param suite - Gauge, Ticket or Envelope.
 * @param source - Fresh installation reader at collection or the stored receipt for offline replay.
 * @param fresh - Check the live observer when validating a newly collected receipt.
 */
export async function zendProcessAudit(suite,source,fresh=false)
{
	assert.ok(Object.hasOwn(suites,suite));
	const [authenticate,verify]=suites[suite];
	const original=await read("docs/evidence/package-repair-f3376a0/zend-"+suite+"-installs.json");
	const positions=await authenticate(original,new Set()),report=JSON.parse(original);
	const installs={},full=typeof source==="function",sources={};
	for(const file of [
		"tests/helpers/installed-browser-diagnostics.mjs"
		, "tests/helpers/javascript-wasm-installed-browser.mjs"
		, "scripts/lib/stock-zend-"+suite+"-clients.mjs"
		, "scripts/run-stock-zend-"+suite+".mjs"
		, "scripts/lib/stock-zend-install-metadata.mjs"
	]) {
		const bytes=await read(file);
		const original="5cc32edbbfdd3252791d4fa99aa074ec021706bf461585b0633cd44d5840d416";
		const replay=!full&&!fresh&&file==="tests/helpers/installed-browser-diagnostics.mjs";
		sources[file]=sha256(replay?beforeInstalledReleaseSource(file,bytes,original):bytes);
		if(replay)assert.equal(sources[file],original,file);
	}
	// Reject an unrecognized observer before comparing multi-megabyte installation trees.
	if(!full)assert.deepEqual(sources,source.sources);
	let loaders;
	for(const mode of ["control","repair"])
	{
		const group=report[mode].authors??report[mode].routes;
		for(const [route,entry] of Object.entries(group))
		{
			const name=route.split("-")[0]+"-"+mode;
			const item=full?await source(name):source.installs[name];
			const {execution,capture,trace}=item;
			const checked=checkZendInstallerFiles(capture,execution.stock);
			loaders??=checked;assert.deepEqual(checked,loaders);
			updateDeployment(entry,capture.files);
			const actual=suite==="ticket"?{...execution,trace}:execution;
			assert.deepEqual(actual,entry.execution,name);
			if(suite==="gauge")assert.deepEqual(trace,entry.trace,name);
			if(suite==="envelope")assert.equal(trace,undefined);
			installs[name]=item;
		}
	}
	assert.deepEqual(await verify(report),positions);
	const receipt={suite,parent: sha256(original),sources,positions,installs};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}
