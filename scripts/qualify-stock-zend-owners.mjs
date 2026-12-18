/** @file Join four separately authenticated named-package installs without granting credit for any partial route. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {unpackZendOwnerStock,zendOwnerStockControls} from "./lib/stock-zend-owner-evidence.mjs";
import {qualifyStockZendOwnerDeliveries} from "./lib/stock-zend-owner-qualification.mjs";
import {zendOwnerUpload} from "./lib/zend-owner-upload.mjs";
const [sitePath,dir,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length,"Expected VERIFIED_SITES DELIVERY_DIRECTORY NEW_INDEX");
const {h}=zendOwnerUpload(true,"49092726266","151012691831"),raw=await readFile(sitePath),sites=JSON.parse(raw);
assert.equal(canonicalJson(sites),raw.toString());const deliveries={},records=[];
for(const route of Object.keys(zendOwnerStockControls).sort())
{
	const bytes=await readFile(join(dir,"zend-owner-delivery-"+route+".json.gz"));deliveries[route]=sha256(bytes);
	const p=unpackZendOwnerStock(bytes,deliveries[route]);assert.equal(p.route,route);records.push(p);
}
const positions=await qualifyStockZendOwnerDeliveries(sites,records,h,new Set()),result=canonicalJson({scope: "stock-installed-zend-owner-index",origin: h,sites: sha256(raw),deliveries,positions});
await writeFile(dest,result,{flag: "wx"});console.log("Verified",positions.length,"distinct PHP-Wasm positions;",sha256(result));
