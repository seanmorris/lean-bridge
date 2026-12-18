/** @file Check actual public behavior, archive identity and default library discovery for the nullable systems packages. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {systemsHostNull,systemsPositions} from "./candidate-systems-null-packages.mjs";

export const nullableProduct="c601940973e36c37c08b118f29538180f435b2ae";
/**
 * Join the exact author project, independent archive closures and compiled programs to the real relocated observations.
 *
 * @param result - Reconstructed route, including independently installed public callers and CMake executions.
 */
export async function checkNullableDeployment(result)
{
	const baseline=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/systems-host-null.json",import.meta.url));
	assert.equal(sha256(baseline),"94f3993c00d5ab406706b01712cf13beb25efdde8ab9ce4658229f31d6335a98");
	return nullableStockPositions(result,JSON.parse(baseline).report.rows.find(r=>r.route===result.route));
}
/**
 * Require the exact original caller, every discovery method, and a positive run without assistance.
 *
 * @param result - Independently verified route from the candidate archive.
 * @param old - Pinned original caller and immutable source model for this route.
 */
export function nullableStockPositions(result,old)
{
	const {route,facts,packages,sources,local}=result,positions=[];
	assert.ok(["ordinary","reviewed"].includes(route));assert.equal(old.route,route);
	for(const k of ["tree","binding","model","semantic"])assert.equal(facts[k],old.facts[k],k);
	const {direct,cmake}=local;assert.deepEqual([cmake.receipt,cmake.status],[facts.receipt,"passed"]);
	assert.deepEqual(Object.keys(direct).sort(),Object.keys(systemsHostNull).sort());
	assert.deepEqual(Object.keys(cmake.results).sort(),["c/config","c/pkg-config","cpp/config","cpp/pkg-config","wit-wasi/pkg-config"]);
	for(const [p,{ext,checks}] of Object.entries(systemsHostNull))
	{
		const pkg=packages[p],r=direct[p],key="tests/fixtures/host-null-consumers/"+p+"."+ext;
		const expected={code: 0,stdout: "host-null-"+p+":"+checks+"\n",stderr: ""};
		assert.deepEqual([r.caller,r.caller,r.archive,r.first,r.receiptSha256,r.packageFileSetSha256,r.unaided,r.assisted,pkg.api,pkg.positions],
			[sources[key],old.sources[key],pkg.archive,checks,pkg.inner,pkg.fileSet,expected,expected,old.packages[p].api,systemsPositions]);
		assert.match(r.executable,/^[0-9a-f]{64}$/u);
		if(p==="rust")assert.deepEqual(r.stock,{standalone: true,embedded: pkg.libraries});
		else
		{
			const providers=Object.fromEntries(Object.keys(pkg.libraries).map(k=>[k,"deployed/host-null-demo-1.0.0-"+p+"/"+k]));
			for(const s of [r.stock.relocated,r.stock.reoccupied])
				assert.deepEqual([s.exit,s.executable,s.checks,s.search.map(x=>x.paths),s.selected,s.providers],[0,r.executable,checks,[["$ORIGIN/../lib"]],pkg.libraries,providers]);
			for(const mode of p==="wit-wasi"?["pkg-config"]:["config","pkg-config"])
			{
				const c=cmake.results[p+"/"+mode];assert.deepEqual([c.sameInstalledBinary,c.firstFailure,c.archive,c.caller],[true,null,pkg.archive,r.caller]);
				for(const stage of [c.built,c.installed,c.relocated])assert.deepEqual([stage.exit,stage.checks,stage.selected],[0,checks,pkg.libraries]);
				for(const stage of [c.installed,c.relocated])assert.deepEqual(stage.search.map(s=>s.paths),[["$ORIGIN/../lib"]]);
			}
		}
		for(const pos of systemsPositions)positions.push([p,"host-null",route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
	}
	return positions.sort();
}
