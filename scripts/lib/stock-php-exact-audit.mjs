/** @file Compare byte-reproducible PHP application reports with their authenticated installations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedRepairedPulls} from "./repaired-zend-pulls-installs.mjs";
import {installedZendPricePositions} from "./repaired-zend-price-inventory.mjs";
import {installedStockZendSignatures,readStockZendSignatureControl} from "./stock-zend-signature-keys.mjs";
import {installedStockZendFin,readStockZendFinControl} from "./stock-zend-direct-fin-keys.mjs";
import {installedPhpProofCases} from "./php-proof-keys.mjs";
import {installedStockScalarSubtypeCases} from "./stock-zend-subtype-keys.mjs";
import {installedStockCallbackCases} from "./stock-zend-callback-keys.mjs";
import {installedZendWorkerInventory} from "./repaired-zend-worker-installs.mjs";
import {installedRecursiveZendInventory} from "./repaired-zend-recursive-inventory.mjs";
import {unpackZendOwnerStock,zendOwnerStockControls} from "./stock-zend-owner-evidence.mjs";
import {qualifyStockZendOwnerDeliveries} from "./stock-zend-owner-qualification.mjs";

const bytes=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
const history=name=>readFile(new URL("../../docs/evidence/candidate-226b7fe8/zend-"+name+".json",import.meta.url));

/**
 * Require complete new application reports from both releases. The ownership
 * deliveries wrap the installer report with independently checked lock data.
 *
 * @param suite - Installed workers, recursive callbacks or ownership.
 * @param source - Fresh report reader or compact audit to verify.
 */
export async function zendInstallAudit(suite,source)
{
	const reports={},collect=typeof source==="function";
	const compare=async(name,raw)=>{
		reports[name]=sha256(raw);
		if(collect)assert.equal(sha256(await source(name)),reports[name],name+" changed");
	};
	let positions;
	if(suite==="owners")
	{
		const sites=JSON.parse(await bytes("zend-owner-repaired-sites.json")),deliveries=[];
		for(const [route,pin] of Object.entries(zendOwnerStockControls))
		{
			const original=unpackZendOwnerStock(await bytes("zend-owner-stock-"+route+".json.gz"),pin);
			const raw=await bytes("zend-owner-delivery-"+route+".json.gz");
			const delivery=unpackZendOwnerStock(raw,sha256(raw));
			assert.equal(delivery.route,route);
			await compare("control/"+route+".json",canonicalJson(original.record));
			await compare("repair/"+route+".json",canonicalJson(delivery.record));
			deliveries.push(delivery);
		}
		positions=await qualifyStockZendOwnerDeliveries(sites,deliveries,sites.origin,new Set());
	}
	else
	{
		assert.ok(suite==="workers"||suite==="recursive");
		const [before,after,validate]=suite==="workers"
			?["zend-worker-install-control.json","zend-workers.json",installedZendWorkerInventory]
			:["zend-recursive-install-control.json","zend-recursive-installs.json",installedRecursiveZendInventory];
		const repaired=await bytes(after);
		await compare(before,await bytes(before));
		await compare(after,repaired);
		positions=await validate(repaired,new Set());
	}
	const record={suite,reports,positions};
	if(!collect)assert.deepEqual(source,record);
	return record;
}

/**
 * The original scalar and callback receipts include one full execution per
 * release and author. Compare the entire report, including the browser
 * selected for that particular execution, before attributing any site.
 *
 * @param suite - Scalar Subtype or the pair of directional callback suites.
 * @param source - Fresh execution reader or previously captured report hashes.
 */
export async function zendAuthorAudit(suite,source)
{
	assert.ok(["subtype","callbacks"].includes(suite));
	const collect=typeof source==="function",reports={},inputs=new Map();
	const read=async file=>{
		const raw=await bytes(file);
		if(file.endsWith("-installs.json"))inputs.set(file,JSON.parse(raw));
		return raw;
	};
	const positions=suite==="subtype"
		?installedStockScalarSubtypeCases(await read("zend-subtype-installs.json"),new Set())
		:await installedStockCallbackCases(read,new Set());
	assert.equal(inputs.size,suite==="subtype"?1:2);
	for(const [file,parent] of inputs)
		for(const stage of ["control","repair"])
			for(const route of ["ordinary-source","reviewed-ir"])
			{
				const name=file.slice("zend-".length,-"-installs.json".length)+"-"+route+"-"+stage+".json";
				const expected=canonicalJson(parent[stage].routes[route].execution);
				reports[name]=sha256(expected);
				if(collect)assert.equal(sha256(await source(name)),reports[name],name+" changed");
			}
	const record={suite,reports,positions};
	if(!collect)assert.deepEqual(source,record);
	return record;
}

/**
 * Check twelve existing reports. Only the repaired application positions count;
 * the controls and Prices producer cannot add cases on their own.
 *
 * @param source - Read a guarded report by filename, or revalidate the compact audit.
 */
export async function phpExactAudit(source)
{
	const reports={},collect=typeof source==="function";
	const compare=async file=>{
		const original=await bytes(file);
		reports[file]=sha256(original);
		if(collect)assert.equal(sha256(await source(file)),reports[file],file+" changed");
		return original;
	};
	readStockZendFinControl(JSON.parse(await history("direct-fin")),await compare("zend-direct-fin-control.json"));
	readStockZendSignatureControl(JSON.parse(await history("defaults")),await compare("zend-signature-defaults-control.json"));
	const seen=new Set();
	const add=ids=>{
		for(const id of ids)
		{
			assert.ok(!seen.has(id),id);
			seen.add(id);
		}
	};
	add(installedStockZendFin(await history("direct-fin"),await compare("zend-direct-fin-installs.json"),seen));
	add(installedPhpProofCases(await compare("php-proof-control.json"),await compare("php-proof-installs.json"),seen));
	add(await installedRepairedPulls(compare,seen));
	add(await installedStockZendSignatures(file=>file.startsWith("zend-signature-")?compare(file):bytes(file),seen));
	const prices=new Set(["zend-prices-install-control.json","zend-prices-producer.json","zend-prices-installs.json"]);
	add(await installedZendPricePositions(file=>prices.has(file)?compare(file):bytes(file),seen));
	const positions=[...seen].sort();
	assert.equal(Object.keys(reports).length,12);
	assert.equal(positions.length,40);
	const record={scope: "stock-php-exact-process-audit",reports,positions: sha256(canonicalJson(positions))};
	if(!collect)assert.deepEqual(source,record);
	return {record,positions};
}
