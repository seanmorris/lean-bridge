/** @file Bind each observed invocation of the offline CLI to the corresponding inspected NuGet archive. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {clrDonor} from "./candidate-clr-worker-delivery.mjs";
export const repairedClrWorkerReceipt="cb1579fcc20b54096b27135ea3ac272e87270908048b100848c95f00e446e86d";
const routes=["ordinary","peer","reviewed"],hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Compare each rebuilt worker release with the original NuGet producer.
 *
 * @param history - Original producer records before the repair.
 * @param passes - Independent builds of the same project.
 */
export function checkRepairedClrWorkerBuilds(history,passes)
{
	assert.equal(hash(history),clrDonor);assert.deepEqual(Object.keys(passes).sort(),["first","second"]);
	const roots=new Set(),tools=new Set(),entries=new Set();
	for(const key of ["first","second"])
	{
		const {packs,captures,contracts}=passes[key];assert.deepEqual(Object.keys(captures).sort(),routes);assert.deepEqual(Object.keys(contracts).sort(),["ordinary","reviewed"]);
		for(const route of routes)
		{
			const p=packs[route],c=captures[route],old=history.passes[key].packs[route];
			assert.deepEqual([p.route,p.tree,p.binding,p.publicIr],[route,old.tree,old.binding,old.publicIr]);
			for(const v of [c.cli,c.entry,c.author,c.output])digest(v);
			assert.deepEqual(c,{
				route
				, cli: c.cli
				, entry: c.entry
				, author: c.author
				, output: c.output
				, tree: p.tree
				, binding: p.binding
				, publicIr: p.publicIr
				, elaboration: p.elaboration
				, runtime: p.runtime
				, archive: p.archive
				, receipt: p.receipt
				, cache: {policy: "off",directory: null}
				, targets: ["nuget"]});
			roots.add(c.author);roots.add(c.output);tools.add(c.cli);entries.add(c.entry);
			if(route!=="peer")
			{
				const {delivery,cursor}=contracts[route];assert.equal(delivery.publicIr,p.publicIr);assert.equal(cursor.assembly,p.dll);
				assert.deepEqual([cursor.site.protocol.open,cursor.site.mode],["Workers.series","async-iterator"]);digest(cursor.facade);
			}
		}
	}
	assert.deepEqual([roots.size,tools.size,entries.size],[12,1,1]);
	assert.deepEqual(passes.first.packs,passes.second.packs);assert.deepEqual(passes.first.contracts,passes.second.contracts);
}
