/** @file Bind compact nominal controls to the complete original models/wheels actually reopened by the collectors. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {pythonNominalOriginal,pythonNominalOriginalHash,pythonNominalRoutes} from "./python-nominal-original.mjs";
import {pythonNominalReviewHash} from "./python-nominal-contract.mjs";
import {checkStockPythonNominal,pythonNominalCallers} from "./stock-python-nominal.mjs";
export const pythonNominalScope="independent-installed-python-nominal-parameters";
export const pythonNominalOpenedPins={ordinary: "8d3685e456d9bc0c4753e7ac556308b8a9ab4d40d158084a9ec3e99fafa90792",reviewed: "381d587a591ef02d300bb744f1dcdd9e7f736b6918b80c5bafaa845e03b9de7d"};
export const pythonNominalOriginalData={ordinary: "f128a609cdc5709e7f54de1c6f862ca81e4fbe92bf5754cf45fa328a6356286e",reviewed: "de4fd4566a9c525e1535dcb20f1e72610421b0524add425beb1046569e366c83"};
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
/**
 * The raw model/source metadata remains in the authenticated handoff and retained staging; its complete byte identity is mandatory.
 *
 * @param r - Actual original stock acceptance, not a producer success marker.
 */
export function checkPythonNominalControl(r)
{
	const old=pythonNominalOriginal();keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,pythonNominalScope,corpusCandidate,corpusCandidate]);assert.deepEqual(r.sources,{review: pythonNominalReviewHash,callers: pythonNominalCallers});assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: pythonNominalOriginalHash,hosted: old.hosted,log: "716791224c5e76f0b3d166d1469f42746446b8f7fe48285622b673f478ea90f8"});keys(r.records,pythonNominalRoutes);for(const route of pythonNominalRoutes)
	{
		const row=r.records[route];keys(row,["original","data","opened","stock"]);assert.deepEqual(row.original,old.routes.find(v=>v.route===route&&v.mode==="full"));assert.equal(row.data,pythonNominalOriginalData[route]);assert.equal(hash(row.opened),pythonNominalOpenedPins[route]);checkStockPythonNominal(row.stock,row.opened,route);
	}return r;
}
