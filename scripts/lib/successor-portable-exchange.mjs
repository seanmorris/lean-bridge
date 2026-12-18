/** @file Join field and exchange observations only for the exact packages installed in all three hosts. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {portableExchangeHosts,portableExchangePositions} from "./candidate-portable-exchange.mjs";
import {portableFieldFiles,portableFieldSites,checkPortableFieldRows} from "./candidate-portable-fields.mjs";
import {portableResumeInput} from "./successor-portable-resume.mjs";

export const portableExchangeProducer="3c2770efb2f4aa775bca40a64ae7428ade314dc5";
export const repairedPortableExchangeProducer="b75fd7f20228e5e5e72edced3a2f0579bca2142d";
export const portableFieldRepair="4772a11cde3f4cf3ad13035444cd92725e4cc3fe";
/**
 * Apply the same observations to a new downstream-only job after binding its inputs to the original producer.
 *
 * @param parent - The original seven-upload, SHA-pinned exchange receipt.
 * @param reports - Three fresh field reports emitted by the field repair.
 * @param programs - Field programs from the immutable repair.
 * @param exchange - Original exchange sources from the immutable product and release producer.
 */
export function restoredPortableFields(parent,reports,programs,exchange)
{
	return inspectPortableFields(portableResumeInput(parent,portableFieldRepair),parent.callers,reports,programs,exchange);
}
/**
 * Recalculate positions and require the same results before and after relocation on all runtimes.
 *
 * @param input - Reconstructed package sets, vendor identity and independent build comparison.
 * @param callers - Exchange reports independently verified against the original hosted artifacts.
 * @param reports - Fresh portable field reports.
 * @param programs - Field program sources from the immutable verifier.
 * @param exchange - Product sources for the ordinary exchange call, observer and Ticket program.
 * @param [repair] - Use only the repaired product and its separately pinned two-build producer.
 */
export function successorPortableFields(input,callers,reports,programs,exchange,repair=false)
{
	assert.deepEqual([input.scope,input.candidate,input.verifier],["same-job-portable-exchange",repair?workshopPackageProduct:successorNpmProduct,repair?repairedPortableExchangeProducer:portableExchangeProducer]);
	return inspectPortableFields(input,callers,reports,programs,exchange);
}
/**
 * Compare both installation locations to the archive, interpreter and calls of the authenticated parent.
 *
 * @param input - Verified package sets for this specific field job.
 * @param callers - Original Ticket clients.
 * @param reports - Reports actually emitted by the field clients.
 * @param programs - Independent field source texts.
 * @param exchange - Independent Ticket source texts.
 */
function inspectPortableFields(input,callers,reports,programs,exchange)
{
	const names=Object.keys(portableFieldFiles).sort(),parent=sha256(canonicalJson(input)),donor={...input,callers};
	for(const values of [callers,reports,programs,exchange])assert.deepEqual(Object.keys(values).sort(),names);
	const sources=Object.fromEntries(names.map(h=>[h,sha256(programs[h])])),positions=new Set(),outputs=new Set();
	for(const h of names)
	{
		const r=reports[h];assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.host,r.original,r.sources],[1,input.candidate,input.verifier,h,parent,sources]);
		checkPortableFieldRows(r,h,donor,sources);
		for(const route of ["ordinary","reviewed"])
		{
			const p=input.packed[route],c=callers[h].facts[route][h],pkg=p.packages[portableExchangeHosts[h][0]],e=exchange[h];
			assert.deepEqual([c.host,c.route,p.route,c.tree,c.receipt,c.archive,pkg.component],[h,route,route,p.tree,p.receipt,pkg.archive,p.component]);
			assert.deepEqual([c.program,c.observer,c.ticket,c.positions],[sha256(e.application),sha256(e.observer),sha256(e.tickets),portableExchangePositions(h,e.application,e.tickets)]);
			for(const pos of [...c.positions,...portableFieldSites(h,programs[h])])
			{
				const [shape,site]=pos.split("/");positions.add([h,shape,route==="ordinary"?"ordinary-source":"reviewed-ir",site].join("/"));
			}
			for(const f of r.rows[route].floors)for(const output of f.runs)outputs.add(output);
		}
	}
	assert.equal(outputs.size,1,"Field callers disagree across runtime floors, hosts, authoring routes or relocation");
	return {positions: [...positions].sort(),commonOutput: [...outputs][0],sources};
}
