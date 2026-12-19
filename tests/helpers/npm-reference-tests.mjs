/** @file Check the exact npm mapping, independently of the rest of the installed matrix. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {readTypeSurfaceContract, typeSurfaceCells} from "../../src/adoption/type-surface.mjs";
import {npmReference, verifyDeclarations} from "../../scripts/lib/npm-reference.mjs";

test("both compiled cursor routes must match the declaration actually shipped", async () => {
	const index = JSON.parse(await readFile("docs/evidence/npm-reference-f3376a0.json"));
	const source = JSON.parse(await readFile("docs/evidence/package-repair-f3376a0/async-cursor.json"));
	for(const row of source.independent.builds.rows)
	{
		const check = record => verifyDeclarations(record, source, row, "cursor/Workshop");
		check(index);
		const changed = structuredClone(index);
		changed.declarations[row.declarations] = changed.declarations[row.declarations].replace("AsyncIterableIterator", "Iterator");
		assert.throws(() => check(changed));
		assert.throws(() => check({...index, packages: {}}));
	}
});

test("all and only the 250 reviewed npm positions bind to paired installed evidence", async () => {
	const {document, ...contracts} = await readTypeSurfaceContract();
	const {positions, references, observations} = await npmReference();
	const evidence = new Set(references.map(r => r.id));
	assert.deepEqual(document.evidence.filter(r => evidence.has(r.id)), references);
	const ids = new Set(observations.map(o => o.id));
	assert.deepEqual(document.observations.filter(o => ids.has(o.id)), observations);
	const mapped = typeSurfaceCells(document, contracts).filter(c =>
		Object.values(c.stages).some(s => s.evidence.some(id => evidence.has(id))));
	assert.deepEqual(mapped.map(c => c.id).sort(), [...positions].sort());
	assert.equal(mapped.filter(c => c.id.includes("/async-iterator/")).length, 10);
	for(const cell of mapped)
	{
		assert.ok(cell.hostType, cell.id);
		for(const stage of Object.values(cell.stages))
		{
			assert.equal(stage.state, "passed", cell.id);
			assert.equal(stage.evidence.length, 1);
			assert(evidence.has(stage.evidence[0]));
		}
	}
});
