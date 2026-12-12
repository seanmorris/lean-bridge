/** @file Admit only alias callback crossings observed on both author routes from exact repaired packages. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {aliasControlHashes,checkAliasTrace} from "./candidate-portable-alias-controls.mjs";
import {repairedRecursiveReceiptPositions} from "./repaired-portable-recursive-receipt.mjs";
import {aliasPositions} from "./candidate-nested-alias.mjs";

/**
 * Bind fresh alias-vs-plain boundary probes to the previously restored recursive archive.
 *
 * @param parent - Authenticated first-attempt repaired package receipt.
 * @param witness - Fresh by-name installations and their independently checked boundaries.
 */
export function repairedPortableAliasCases(parent,witness)
{
	const pin="2b7a4195565515438801bf9a1e28f10f8482159bec8c99e843df13a3a1b9dac0";
	assert.equal(sha256(parent),pin);const p=JSON.parse(parent);repairedRecursiveReceiptPositions(p);
	assert.deepEqual([witness.product,witness.parent,witness.scope],[p.candidate,pin,"repaired-installed-alias-callbacks"]);
	assert.deepEqual(Object.keys(witness.routes).sort(),["ordinary","reviewed"]);const keys=[];
	for(const b of p.routes)
	{
		const row=witness.routes[b.route],hosts=["python","ruby","rust"];
		assert.deepEqual([row.archiveSet,row.upload,row.binding,row.aliases],[b.receipt,p.hosted.uploads[b.route],b.binding,b.contract.aliases]);assert.notEqual(row.aliases.Alias,row.aliases.Plain);
		assert.deepEqual(Object.keys(row.runs).sort(),hosts);
		for(const h of hosts)
		{
			const wrap=t=>h==="python"?t:[t],traces=wrap(row.runs[h]),reference=wrap(b.local[h]);assert.equal(traces.length,reference.length);
			for(const [i,t] of traces.entries())
			{
				const base=reference[i];checkAliasTrace(h,t,b.rows[h],aliasControlHashes[h]);
				const selection=v=>{const s={...v.resolution};if(h==="python")
				{assert.match(s.pip,/^\d+(?:\.\d+)+$/u);delete s.pip;}if(h==="ruby")
				{assert.match(s.toolVersion,/^\d+(?:\.\d+)+$/u);delete s.toolVersion;}return s;};
				assert.deepEqual(selection(t),selection(base));for(const k of h==="python"?["version","inner","requires","dependency","resolvedOffline"]:h==="rust"?["inner","registry","lock"]:[])assert.deepEqual(t[k],base[k]);
			}
			for(const pos of aliasPositions)keys.push([h,"alias",b.route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
		}
	}
	assert.equal(new Set(keys).size,12);return keys.sort();
}
