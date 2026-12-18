/** @file Bind 12 independent iterator compiles to the six stock archives and their original Lean source and review. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
/**
 * Read the original iterator compilation control.
 */
export async function iteratorControl()
{
	const raw=await readFile(new URL("../../docs/evidence/successor-c601940/systems-iterators.json",import.meta.url));
	assert.equal(sha256(raw),"e43445d191f51d87bfb29c6e3add36c6698a1e3797c96bfa985071bc1ecd8151");return JSON.parse(raw);
}
/**
 * Compare both iterator author routes and their installed callers with the previous release.
 *
 * @param authors - Recorded builds for each author route.
 * @param installs - Evidence from installed consumers.
 * @param prior - Original installed observations.
 */
export function checkIteratorCompiles(authors,installs,prior)
{
	const keys=["c","cpp","wit-wasi"],roots=new Set(),calls=new Set(),list=[];
	const config=readFileSync(new URL("../../tests/fixtures/native-immediate-cursor/lean-bridge.exports.json",import.meta.url));
	assert.equal(sha256(config),"64e1d5b83824a9a64c4b8dafa2ebfed8d20fdb276647709f8c0a6c186084d808");
	assert.deepEqual(Object.keys(authors).sort(),keys);assert.deepEqual(installs.map(r=>[r.target,r.route]),keys.flatMap(t=>["ordinary","reviewed"].map(r=>[t,r])));
	for(const target of keys)
	{
		const a=authors[target];assert.equal(a.candidate,workshopPackageProduct);assert.deepEqual(a.rows.first,a.rows.second);
		assert.deepEqual(Object.keys(a.captures).sort(),["first","second"]);
		for(const pass of ["first","second"])assert.deepEqual(Object.keys(a.captures[pass]).sort(),["ordinary","reviewed"]);
		for(const route of ["ordinary","reviewed"])
		{
			const row=installs.find(r=>r.target===target&&r.route===route),old=prior.installations.find(r=>r.target===target&&r.route===route),ref=a.rows.first[route];
			const cfg=JSON.parse(config);cfg.targets={[target]: {name: "dials",version: "1.0.0"}};if(route==="reviewed")delete cfg.exports;
			assert.deepEqual(ref,{archive: row.archive.sha256,receipt: row.receipt,tree: row.tree,binding: row.binding});
			assert.deepEqual([row.tree,row.binding,row.caller],[old.tree,old.binding,old.caller]);
			for(const p of ["first","second"])
			{
				const c=a.captures[p][route];for(const v of [c.author,c.output])
				{assert.match(v,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(v),"reused build path");roots.add(v);}
				assert.match(c.cli,/^[0-9a-f]{64}$/u);assert.ok(!calls.has(c.cli),"reused CLI response");calls.add(c.cli);assert.equal(c.config,sha256(canonicalJson(cfg)));
				assert.deepEqual(c,{...ref,author: c.author,output: c.output,cli: c.cli,config: c.config,review: route==="reviewed"?a.review:null,cache: {policy: "off",directory: null},package: row.archive,runtime: row.runtime});
			}
			assert.equal(a.captures.first[route].config,a.captures.second[route].config);
		}
		list.push(a.captures);
	}
	assert.equal(roots.size,24);assert.equal(calls.size,12);return sha256(canonicalJson(list));
}
