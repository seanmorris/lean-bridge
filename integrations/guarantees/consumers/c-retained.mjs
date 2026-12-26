/** @file Check installed C task callbacks, including the consumer guide, with both package managers. */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { sha256 } from "../../../src/capsule/node.mjs";
import { buildNativeCallbackPackages } from "../../../tests/helpers/native-retained-task-packages.mjs";
import { captureNativeCallbackClient, runNativeCallbackInstall } from "../../../tests/helpers/native-retained-task-install.mjs";

const release = resolve(process.argv[2]);
const root = await mkdtemp(join(tmpdir(), "callbacks-c-"));
const options = { root, release, target: "c" };
try
{
	if(process.argv[3] === "--build")
	{
		await mkdir(release);
		await captureNativeCallbackClient(release, "c");
		await buildNativeCallbackPackages(options);
	}
	const result = await runNativeCallbackInstall(options);
	for(const route of result.routes)
	{
		const prefix = route.route === "ordinary" ? "lbc_c_retained" : "lbc_c_peer";
		const header = await readFile(join(root, "deploy", "installed-" + route.route, "include", prefix + ".h"), "utf8");
		assert.ok(header.includes(prefix + "_factory_start(" + prefix + "_callback_uint32_to_uint32 f, bool reject, " + prefix + "_factory_handle *out)"));
		assert.ok(header.includes("Read Lean startup errors and callback failures from _take."));
		assert.ok(header.includes("If the running task reports an IO error, _take returns TASK_IO_ERROR."));
		route.headerSha256 = sha256(header);
	}
	console.log(JSON.stringify(result, null, 2));
}
finally
{
	await rm(root, { recursive: true, force: true });
}
