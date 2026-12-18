/** @file Identify installed cases whose original launchers already required clean diagnostic streams. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {verifiedRepairedCargoCases} from "./repaired-system-receipts.mjs";
import {repairedRustCollectionPositions} from "./repaired-collection-inventory.mjs";
import {installedLanguageProof} from "./repaired-language-proof-inventory.mjs";
import {repairedSystemsNullPositions} from "./repaired-systems-null-inventory.mjs";
import {directProcessSites} from "./stock-direct-process-audit.mjs";
import {installedDirectSubtype} from "./repaired-direct-subtype-installs.mjs";

/**
 * Use the release validators, not case-name patterns, to recover original
 * coverage. The launch sites are documented in process-harness-audit.md.
 *
 * @param bytes - Read a receipt relative to the repaired release.
 */
export async function originalProcessGroups(bytes)
{
	const prior=name=>bytes("../successor-c601940/"+name+".json");
	const raw=await bytes("cargo-corpus-hosted.json");
	const cargo=verifiedRepairedCargoCases(raw,await prior("cargo-corpus-hosted"));
	const direct=await directProcessSites("cargo-corpus",sha256(raw));
	const fields=await bytes("rust-collections.json");
	assert.equal(sha256(fields),"2c1819a01f0596b4a433b37f4b5597662e86774eedeafbcec89e51cc5f1cc37d");
	const collections=repairedRustCollectionPositions(await prior("rust-collections-hosted"),
		await bytes("rust-collections-control.json"),JSON.parse(fields),new Set(cargo));
	const proof=(await installedLanguageProof(bytes,new Set())).filter(id=>id.startsWith("rust/"));
	const subtype=(await installedDirectSubtype(bytes,new Set())).filter(id=>id.startsWith("rust/"));
	const nullable=await bytes("systems-host-null.json");
	assert.equal(sha256(nullable),"b2b44d025fc35c0f7380005c94cb1a0862e4d214cd19765185afe7c8615762c6");
	const systems=repairedSystemsNullPositions(await bytes("../candidate-226b7fe8/systems-host-null.json"),
		await prior("systems-host-null"),await bytes("systems-null-cargo-controls.json"),JSON.parse(nullable),new Set());
	return new Map([
		["cargo-corpus",cargo]
		, ["cargo-direct",direct.positions]
		, ["rust-collections",collections]
		, ["rust-proof",proof]
		, ["rust-direct-subtype",subtype]
		, ["systems-host-null",systems]
	]);
}
