/** @file Prepare the exact worker input for both compilation and offline review. */
import { readFileSync } from "node:fs";

/**
 * Insert the public package name and checked operation in the worker template.
 *
 * @param coordinate - Installed package name.
 */
export function workerSource(coordinate)
{
	const template = readFileSync(new URL("worker.mts", import.meta.url), "utf8");
	const method = coordinate.startsWith("@owned/") ? "serial" : coordinate === "intervals" ? "width" : "callHost";
	return template.replaceAll("@fixture", coordinate).replace("@method", method);
}
