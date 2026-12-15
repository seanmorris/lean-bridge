/** @file Bind six independent, uncached Cargo package builds to the installed CLI and original author inputs. */
import assert from "node:assert/strict";
const trees={ordinary: "24c2204a2de311f7ac423daf4778f4ce590b25775a3315d424760c947885118f",reviewed: "71d9c80775900d093099801a845be2aab91ff550452165aaaec359f31e93e6d3",peer: "83e53e16c12ebdbdc9840e1a7280559e8cd96e5903a125f49b8399fc8313b0d0"};
// Packed from the clean repaired product with the same optional SDK inputs absent as in the original test.
export const repairedRustCli={cli: "42bf3acc08ad45ffbff5ff47d86b23fc64fe5f09911354d8d9d2a844ae2e28a4",entry: "555ec05d847fe4b56889b5f6356ff44dc5059fe8aa70e7572faa92a9bbb86b20"};
/**
 * Compare the Rust worker build passes with their published crates.
 *
 * @param passes - Independent builds of the same project.
 * @param releases - Published packages for the selected author routes.
 */
export function checkRustWorkerBuilds(passes,releases)
{
	const roots=[];
	assert.deepEqual(passes.map(p=>p.pass),["first","second"]);
	for(const {builds} of passes)
	{
		assert.deepEqual(builds.map(b=>b.route),Object.keys(trees));
		for(const b of builds)
		{
			const r=releases[b.route];assert.deepEqual([b.tree,b.cache,b.targets],[trees[b.route],{policy: "off",directory: null},["cargo"]]);
			assert.deepEqual([b.tree,b.receipt,b.binding,b.packs],[r.source,r.receipt,r.binding,{component: r.component.sha256,runtime: r.runtime.sha256}]);
			assert.deepEqual([b.cli,b.entry],[repairedRustCli.cli,repairedRustCli.entry]);
			for(const k of ["author","output"])assert.match(b[k],/^[a-f0-9]{64}$/u);
			roots.push(b.author,b.output);
		}
	}
	assert.equal(new Set(roots).size,12);
}
