/**
 * Run all repository lint rules, including the negative client contracts.
 *
 * @file
 */
import assert from "node:assert/strict";
import { ESLint } from "eslint";
import { checkReleaseLint } from "./lib/installed-release-lint.mjs";

assert.equal(process.argv.length, 2, "Use eslint directly for individual files.");
const eslint = new ESLint();
const results = await eslint.lintFiles(["."]);
try
{
	const checks = checkReleaseLint(results);
	for(const check of checks) console.log("Expected diagnostic:", check);
	console.log("Lint passed:", results.length, "files,", checks.length, "required diagnostics.");
}
catch(error)
{
	const formatter = await eslint.loadFormatter("stylish");
	console.error(await formatter.format(results));
	throw error;
}
