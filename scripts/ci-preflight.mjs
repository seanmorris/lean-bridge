/** @file Inventory all independent routing failures before running an expensive workflow. */
import { spawnSync } from "node:child_process";

const mode = process.argv[2] ?? "--quick";
if(!["--routing", "--quick", "--full"].includes(mode) || process.argv.length > 3)
	throw new Error("Usage: ci-preflight.mjs [--routing|--quick|--full]");

const failures = [];
const check = (...args) => {
	const result = spawnSync(process.execPath, args, { stdio: "inherit" });
	if(result.error) throw result.error;
	if(result.signal) process.kill(process.pid, result.signal);
	if(result.status !== 0) failures.push(args.join(" "));
};
const tests = (...files) => check("--test", "--test-concurrency=1", ...files);
tests("tests/ci-build-backend.test.mjs", "tests/workflow-trigger-policy.test.mjs",
	"tests/helpers/ci-selection-tests.mjs");
if(mode !== "--routing")
{
	check("scripts/audit-ci-provisioning.mjs");
	check("scripts/check-consumer-workflows.mjs");
	tests("tests/helpers/ci-provisioning-tests.mjs", "tests/helpers/consumer-baseline-tests.mjs",
		...["dotnet", "jvm", "ruby", "python", "rust", "php", "wit"]
			.map(language => "tests/helpers/nominal-subtype-" + language + "-ci-workflow-tests.mjs"),
		"tests/helpers/bounded-apt-tests.mjs");
}
if(mode === "--full")
{
	check("scripts/preflight-current-source-pins.mjs");
	tests("tests/native-ci-isolation.test.mjs", "tests/managed-ci-isolation.test.mjs",
		"tests/retained-contract-tests.test.mjs",
		"tests/helpers/core-quality-budget-tests.mjs", "tests/docker-consumer-ci.test.mjs",
		"tests/helpers/installed-release-source-history-tests.mjs");
}
if(failures.length)
{
	console.error("CI preflight failed:\n" + failures.join("\n"));
	process.exitCode = 1;
}
