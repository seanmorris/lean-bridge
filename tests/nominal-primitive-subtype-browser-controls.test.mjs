/**
 * Run the independent browser archive mutations in their own Core worker.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import {
	nominalPrimitiveSubtypeBrowserArchive, nominalPrimitiveSubtypeBrowserArchiveSha256
} from "./helpers/nominal-primitive-subtype-browser-archive.mjs";
import { checkNominalPrimitiveSubtypeBrowserControls } from "./helpers/nominal-primitive-subtype-browser-controls.mjs";

test("primitive-base browser archived originals reject all 1474 coordinated record, constructor and lifecycle controls", async () => {
	const index = JSON.parse(await readFile(nominalPrimitiveSubtypeBrowserArchive + "/index.json"));
	assert.equal(sha256(canonicalJson(index)), nominalPrimitiveSubtypeBrowserArchiveSha256);
	let controls = 0;
	for(const run of index.runs)
	{
		const prefix = run.route + "/" + run.mode + "/records/";
		const records = new Map();
		for(const file of index.files.filter(file => file.path.startsWith(prefix)))
			records.set(file.path.slice(prefix.length), await readFile(nominalPrimitiveSubtypeBrowserArchive + "/" + file.path));
		const checked = await checkNominalPrimitiveSubtypeBrowserControls(records, run);
		assert.deepEqual(checked, { recordControls: run.mode === "full" ? 176 : 174, reportControls: 23, adapterControls: run.mode === "full" ? 42 : 23, browserControls: 138 });
		controls += checked.recordControls + checked.reportControls + checked.adapterControls + checked.browserControls;
	}
	assert.equal(controls, 1474);
});
