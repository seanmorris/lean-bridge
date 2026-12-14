/** @file Admit only ten exact Fin/Tile and directional Subtype sites after full independent compiler and stock acceptance. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockCallbackSuite} from "./stock-zend-callback-evidence.mjs";
import {stockCallbackHost} from "./stock-zend-callback-hosted.mjs";
export const stockCallbackReceipts={fin: "3d2961c6c566decf893dfc2f628cbd817eccaa01171ae30f8fdcf1f0113873a9",subtype: "2de928a1cda76ba0c2fdbf9fbcf5efd262bedaceb2d1031fc2cb07de10436633"};
export const stockCallbackVerification="c27b33b15e6c9f28188f940e675440f5ff74a551f78c64b00c56d07f53e0b2fd";
/**
 * Requalify canonical raw receipt pins, both complete compiler packets, every real stock context and all collisions.
 *
 * @param read - Read a committed repaired evidence basename.
 * @param occupied - Already admitted installed matrix positions.
 */
export async function installedStockCallbackCases(read,occupied)
{
	const raw=await read("zend-callback-verification.json"),v=JSON.parse(raw);assert.equal(sha256(raw),stockCallbackVerification);assert.equal(raw.toString(),canonicalJson(v));assert.deepEqual([v.schemaVersion,v.scope,v.verifier,v.hosted,v.receipts,v.handoffs],[1,"authenticated-stock-php-wasm-callback-continuation",stockCallbackHost.verifier,{...stockCallbackHost,attempt: 1},stockCallbackReceipts,16]);assert.deepEqual(v.upload,{id: 16823128595,bytes: 43176901,digest: "sha256:43e801d4590e06318911ce8a25d42277771338e879a857877342978c525639a2"});assert.equal(v.log,"d5d550563e6564b50bcbe5dc6f37ae1a80803c9668393de03daaa1922a11ad0e");const keys=[],roots=new Set(),seen=new Set(occupied);for(const [suite,pin]of Object.entries(stockCallbackReceipts))
	{
		const bytes=await read("zend-callback-"+suite+"-installs.json"),r=JSON.parse(bytes);assert.equal(sha256(bytes),pin);assert.equal(bytes.toString(),canonicalJson(r));for(const key of checkStockCallbackSuite(r,suite,seen,roots))
		{seen.add(key);keys.push(key);}
	}assert.equal(roots.size,16);assert.equal(keys.length,10);assert.deepEqual(keys,v.keys);return keys;
}
