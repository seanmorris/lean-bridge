#!/usr/bin/env node
/**
 * Pin published engine images for this CLI. Reads the records the engine-images workflow keeps for
 * each published image and writes containers/engine-images.json. Every record must name an image in
 * the pinned repository by digest and carry this tree's engine definition hash, because the CLI uses
 * a pin only for the exact engine sources it ships.
 *
 * Usage: node scripts/pin-engine-images.mjs RECORD.json...
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { engineDefinitionSha256, engineImagePinsPath, readEngineImagePins } from "../src/build/engine-images.mjs";

const records = process.argv.slice(2);
assert.ok(records.length > 0, "Usage: node scripts/pin-engine-images.mjs RECORD.json...");
const pins = await readEngineImagePins(engineImagePinsPath);
const definition = await engineDefinitionSha256(".");
const images = new Map(pins.images.map(image => [image.engine, image]));
for(const path of records)
{
	const record = JSON.parse(await readFile(path, "utf8"));
	const fields = [
		"compressedBytes", "digest", "engine", "engineDefinitionSha256"
		, "enginePath", "published", "reference", "schemaVersion"
		, "streamSha256", "tag"
	];
	assert.deepEqual(Object.keys(record).sort(), fields, `${path} is not a published engine image record`);
	assert.equal(record.schemaVersion, 1, path);
	assert.equal(record.published, true, `${path} records an image that was not published`);
	assert.equal(record.reference, `${pins.repository}@${record.digest}`, `${path} names another repository`);
	assert.equal(record.engineDefinitionSha256, definition, `${path} was built from other engine sources than this tree`);
	const { engine, engineDefinitionSha256: hash, enginePath, digest } = record;
	images.set(engine, { engine, engineDefinitionSha256: hash, enginePath, digest });
}
const next = { schemaVersion: 1, kind: pins.kind, repository: pins.repository
	, images: [...images.values()].sort((left, right) => left.engine.localeCompare(right.engine)) };
await writeFile(engineImagePinsPath, `${JSON.stringify(next, null, 2)}\n`);
await readEngineImagePins(engineImagePinsPath);
console.log(`Pinned ${next.images.length} engine image${next.images.length === 1 ? "" : "s"} in ${engineImagePinsPath}.`);
