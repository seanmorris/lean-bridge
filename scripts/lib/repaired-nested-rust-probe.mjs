/** @file Test the restricted Rust import surface using the component actually selected by Cargo. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {checkNestedCheckedRecordRustApiProbe,nestedCheckedRecordRustApiProbe} from "../../tests/helpers/nested-checked-record-rust-install.mjs";

/**
 * Require either all eleven input imports or exactly their E0432 diagnostic. An unrelated
 * compilation failure or a missing crate cannot establish a result-only interface.
 *
 * @param app - Fresh consumer depending on the public crate by name.
 * @param cargo - Pinned downstream compiler driver.
 * @param env - Same closed registry, linker and target directory as the valid consumer.
 * @param mode - Either full or result-only.
 */
export async function checkNamedNestedRustApi(app,cargo,env,mode)
{
	assert.ok(["full","result-only"].includes(mode));await writeFile(join(app,"src/bin/api-probe.rs"),nestedCheckedRecordRustApiProbe,{flag: "wx"});
	const p=spawnSync(cargo,["check","--locked","--offline","--bin","api-probe","--message-format=json"],{cwd: app,env,encoding: "utf8",timeout: 120000,maxBuffer: 4<<20});
	if(p.error)throw p.error;assert.equal(p.signal,null);
	const api=checkNestedCheckedRecordRustApiProbe({stdout: p.stdout,code: p.status},mode);
	return {api,source: sha256(nestedCheckedRecordRustApiProbe),code: p.status,diagnostic: mode==="full"?null:"E0432"};
}
