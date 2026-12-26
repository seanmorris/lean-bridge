/** @file Check both JVM languages with each installed pair of Maven packages. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { collectChecks } from "./rejection-inventory.mjs";

const runner = fileURLToPath(new URL("jvm.mjs", import.meta.url));
const packages = ["intervals", "borrow", "transfer", "callbacksubtypes"];
const roots = process.argv.slice(2);
assert.equal(roots.length, packages.length * 2, "Pass ordinary and reviewed releases for each example");
const probes = [];
for(const [index, root] of roots.entries())
{
	const name = packages[Math.floor(index / 2)];
	const route = index % 2 ? "reviewed" : "ordinary";
	const set = name === "intervals" ? name : name === "callbacksubtypes" ? "callbacks" : "ownership";
	const url = new URL("jvm-" + set + "-evidence.json", import.meta.url);
	const prior = JSON.parse(await readFile(url, "utf8"));
	for(const language of ["java", "kotlin"])
	{
		probes.push([[language, route, name].join("/"), async () => {
			const args = [runner, root, route, language, name, "--audit"];
			const task = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 360_000 });
			if(task.error) throw task.error;
			assert.equal(task.status, 0, task.stderr);
			const result = JSON.parse(task.stdout);
			const expected = prior.filter(row => row.language === language && row.route === route
				&& (row.name ?? "intervals") === name);
			assert.equal(expected.length, 1);
			const actual = name === "intervals" ? result.report : { name, ...result.report };
			try
			{
				assert.deepEqual(actual, expected[0]);
			}
			catch(error)
			{
				result.issues.push(error.message);
			}
			return result;
		}]);
	}
}

const inventory = await collectChecks(probes);
if(inventory.issues.length)
{
	console.error(inventory.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(inventory.results, null, 2));
