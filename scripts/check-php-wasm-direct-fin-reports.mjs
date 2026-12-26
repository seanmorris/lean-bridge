/**
 * Verify both direct Fin source routes before CI retains their original reports.
 *
 * @file
 */
import assert from "node:assert/strict";
import { phpWasmReportPins } from "../tests/helpers/php-wasm-producer-pins.mjs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assertPhpWasmDirectFinReport, phpWasmDirectReportInputs } from "../tests/helpers/php-wasm-fin-direct-report.mjs";

const [flag, directory, ...extra] = process.argv.slice(2);
assert.ok(["--directory", "--replay-20261010"].includes(flag) && directory && !directory.startsWith("--") && extra.length === 0,
	"Usage: check-php-wasm-direct-fin-reports.mjs (--directory | --replay-20261010) <report-directory>");
const inputs = await phpWasmDirectReportInputs();
for(const route of ["ordinary", "reviewed"])
{
	const bytes = await readFile(join(directory, `${route}.json`));
	const pins = phpWasmReportPins(flag, "fin", route, bytes);
	assertPhpWasmDirectFinReport(JSON.parse(bytes), `${route}-source`, inputs, pins);
}
if(flag === "--replay-20261010") process.stdout.write("Replayed October 10, 2026 evidence. ");
process.stdout.write("Direct PHP-Wasm Fin reports verified: both fixtures, both source routes, all 48 executions. Dispatch is not measured.\n");
