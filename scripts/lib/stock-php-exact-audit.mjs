/** @file Compare byte-reproducible PHP application reports with their authenticated installations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedRepairedPulls} from "./repaired-zend-pulls-installs.mjs";
import {installedZendPricePositions} from "./repaired-zend-price-inventory.mjs";
import {installedStockZendSignatures,readStockZendSignatureControl} from "./stock-zend-signature-keys.mjs";
import {installedStockZendFin,readStockZendFinControl} from "./stock-zend-direct-fin-keys.mjs";
import {installedPhpProofCases} from "./php-proof-keys.mjs";

const bytes=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
const history=name=>readFile(new URL("../../docs/evidence/candidate-226b7fe8/zend-"+name+".json",import.meta.url));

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
