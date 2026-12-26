/** @file Run each installed example independently and check the results against its archives. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkClientSets, targets } from "./check-client-sets.mjs";
import { clientGates } from "./client-gates.mjs";
import { families, inventoryTarget, sourceFor } from "./installed-inventory.mjs";

const locate = (root, route, name) => join(root, route, name, "release");
const command = ({ root, family, profile, route, name, source }) => {
	const release = locate(root, route, name);
	if(family === "php") return [profile === "php-native" ? "php-names" : "php-wasm", release, route, name];
	if(family === "jvm") return ["jvm", release, route, profile, name];
	if(family === "rust") return ["rust", root, name, route];
	if(family === "perl") return ["cpan", root, route, name];
	if(family === "wit")
	{
		if(name === "callbacksubtypes") return ["wit-callbacks", root, route];
		return [name === "intervals" ? "wit" : "wit-owned", root, name, route];
	}
	const script = source === "c-intervals" ? "c" : source;
	if(source.endsWith("-owned") || source === "ruby-copies") return [script, root, route, name];
	return [script, root, route];
};

const execute = (script, ...args) => {
	const file = fileURLToPath(new URL(script + ".mjs", import.meta.url));
	return JSON.parse(execFileSync(process.execPath, [file, ...args], {
		encoding: "utf8", stdio: ["ignore", "pipe", "inherit"]
	}));
};

/**
 * Collect one target. Do not read any prior reports or overwrite an earlier run.
 *
 * @param target - A single package target other than npm.
 * @param root - Directory with ordinary and reviewed package sets.
 * @param out - New directory for reports and the complete list of failures.
 * @param options - Collection controls.
 * @param options.run - Execute one client and return its observations.
 * @param options.revision - If supplied, require both isolated builds from this exact commit.
 */
export async function collectTarget(target, root, out, { run = execute, revision = null } = {})
{
	const family = families.php.includes(target) ? "php" : Object.keys(targets).find(key => targets[key] === target);
	assert.ok(family && family !== "npm", "Use a non-npm package target");
	await mkdir(out);
	const gate = revision === null ? null : clientGates(() => root, revision);
	const records = new Map(), failures = new Map();
	for(const profile of family === "php" ? [target] : families[family])
	{
		for(const route of ["ordinary", "reviewed"])
		{
			for(const name of ["intervals", "callbacksubtypes", "borrow", "transfer"])
			{
				const label = [profile, route, name].join("/");
				const source = sourceFor(family, profile, name);
				if(!records.has(source)) records.set(source, []);
				try
				{
					// Refuse a failed or unrelated gate before executing any installed code.
					if(gate) await gate(target, route, name);
					const result = await run(...command({ root, family, profile, route, name, source }));
					const rows = Array.isArray(result) ? result : [result];
					assert.ok(rows.length && rows.every(row => row.route === route), "Wrong authoring route");
					if(family === "jvm") assert.ok(rows.every(row => row.language === profile), "Wrong JVM language");
					if(/-(?:owned|ownership|copies)$/u.test(source))
						assert.ok(rows.every(row => row.name === name), "Wrong client example");
					records.get(source).push(...rows);
				}
				catch(error)
				{ failures.set(label, error.message); }
			}
		}
	}
	const inventory = inventoryTarget(key => records.get(key), family, target);
	const checked = await checkClientSets(inventory, (_, route, name) => locate(root, route, name), gate);
	for(const issue of checked.issues)
		if(failures.has(issue.label)) issue.message = failures.get(issue.label);
	const save = (file, value) => writeFile(join(out, file + ".json"), JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
	for(const [key, rows] of records) await save(key + "-evidence", rows);
	const report = { target, family, ...checked, dedicated: inventory.dedicated };
	await save("checks", report);
	return report;
}
