/** @file Stage the same anchored Ticket fixture through either authoring route. */
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson } from "../../src/capsule/node.mjs";
import {
	ownedRustBorrowConfiguration, ownedRustBorrowReviewedIr, ownedRustBorrowSource
} from "../../tests/helpers/owned-rust-borrow-fixture.mjs";

const [route, project] = process.argv.slice(2);
if(!project || !["ordinary", "reviewed"].includes(route))
	throw Error("Usage: node demos/ticket-views/stage.mjs ordinary|reviewed NEW_DIRECTORY");

const fixture = "tests/fixtures/onboarding/owned-aggregates";
const config = route === "ordinary" ? await ownedRustBorrowConfiguration() : { schemaVersion: 1, modules: ["Owned"] };
config.targets = { npm: { name: "@owned/borrows", version: "1.2.3" } };
await mkdir(project);
await cp(fixture, project, { recursive: true });
const source = join(project, "Owned.lean");
await writeFile(source, (await readFile(source, "utf8")) + ownedRustBorrowSource);
await writeFile(join(project, "lean-bridge.exports.json"), canonicalJson(config));
if(route === "reviewed")
	await writeFile(join(project, "reviewed.binding-ir.json"), canonicalJson(ownedRustBorrowReviewedIr()));
