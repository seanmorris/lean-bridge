/**
 * Check both source-free installed instrumented Subtype routes and their retained C inputs.
 *
 * @file
 */
import assert from "node:assert/strict";
import { phpWasmReportPins } from "../tests/helpers/php-wasm-producer-pins.mjs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assertPhpWasmSubtypeEntryReport, phpWasmSubtypeEntryReportInput, readPhpWasmSubtypeEntryBuilds } from "../tests/helpers/php-wasm-subtype-entry-report.mjs";
import { assertPhpWasmSubtypeEntryTap } from "../tests/helpers/php-wasm-subtype-entry-ci-tap.mjs";

const [flag, directory, ...extra] = process.argv.slice(2);
const suppliedTap = extra.length === 2 && extra[0] === "--tap" && extra[1] && !extra[1].startsWith("--");
assert.ok(["--directory", "--replay-20261010"].includes(flag) && directory && !directory.startsWith("--") && (extra.length === 0 || suppliedTap),
	"Usage: check-php-wasm-subtype-entry-reports.mjs (--directory | --replay-20261010) <report-directory> [--tap <original-tap>]");
if(suppliedTap) assertPhpWasmSubtypeEntryTap(await readFile(extra[1], "utf8"));
const input = await phpWasmSubtypeEntryReportInput();
for(const route of ["ordinary", "reviewed"])
{
	const root = join(directory, route);
	const bytes = await readFile(join(root, "report.json"));
	const pins = phpWasmReportPins(flag, "entry", route, bytes);
	assertPhpWasmSubtypeEntryReport(JSON.parse(bytes), route, input, await readPhpWasmSubtypeEntryBuilds(root), pins);
}
if(flag === "--replay-20261010") process.stdout.write("Replayed October 10, 2026 evidence. ");
process.stdout.write("PHP-Wasm Subtype entry probes verified: ordinary/reviewed, 24 Node/Chromium configurations, 2024 assertions and 2030 measured calls each, plus unrefined controls. Separate instrumented packages; no unmodified-release entry claim.\n");
