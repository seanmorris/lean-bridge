/**
 * Require complete ordinary and reviewed installed Subtype reports in CI.
 *
 * @file
 */
import assert from "node:assert/strict";
import { phpWasmReportPins } from "../tests/helpers/php-wasm-producer-pins.mjs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assertPhpWasmSubtypeReport, phpWasmSubtypeReportInput } from "../tests/helpers/php-wasm-subtype-report.mjs";

const [flag, directory, ...extra] = process.argv.slice(2);
assert.ok(["--directory", "--replay-20261010"].includes(flag) && directory && !directory.startsWith("--") && extra.length === 0,
	"Usage: check-php-wasm-subtype-reports.mjs (--directory | --replay-20261010) <report-directory>");
const input = await phpWasmSubtypeReportInput();
for(const route of ["ordinary", "reviewed"])
{
	const bytes = await readFile(join(directory, `${route}.json`));
	const pins = phpWasmReportPins(flag, "subtype", route, bytes);
	assertPhpWasmSubtypeReport(JSON.parse(bytes), `${route}-source`, input, pins);
}
if(flag === "--replay-20261010") process.stdout.write("Replayed October 10, 2026 evidence. ");
process.stdout.write("PHP-Wasm Subtype reports verified: both source routes, all 24 executions, 2024 checks each. Constructor and source dispatch are not measured.\n");
