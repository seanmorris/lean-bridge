/** @file Probe ordinary Lean source, the installed CLI and a separate npm consumer. */
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const implicit = "def keep {value : Nat} : Nat := value";
const explicit = "def keep (value : Nat) : Nat := value";
const collision = "def Alternate.add (value : Nat) : Nat := value";
const probe = `
${implicit}
${collision}

/-- Weighted sum. */ globalThis.authorDocRan = true; /* Keep this text readable. -/
def weighted (result runtime validate «class» _result : Nat) : Nat :=
  result + 2 * runtime + 3 * validate + 4 * «class» + 5 * _result
`;

/**
 * Exercise the report-only decision in the author guide before committing the corrected source.
 *
 * @param project Temporary author checkout.
 * @param cli Installed command runner.
 */
export async function recoverAuthorInput(project, cli)
{
	const path = join(project, "OnboardingSmall.lean");
	const source = (await readFile(path, "utf8")).replace("end OnboardingSmall", probe + "\nend OnboardingSmall");
	await writeFile(path, source);
	await assert.rejects(
		cli("Report an implicit parameter without prompting", ["analyze", "--project", ".", "--target", "npm", "--interactive", "--output", "build/blocked"])
		, error => {
			assert.equal(error.code, 2);
			const response = JSON.parse(error.stdout);
			assert.equal(response.status, "needs-input");
			assert.ok(response.result.diagnostics.some(item => item.code === "implicit-parameter"));
			assert.equal(response.result.exportCandidates.filter(item => item.reasons.includes("public-name-collision")).length, 2);
			return true;
		}
	);
	assert.equal(await readFile(path, "utf8"), source);
	await writeFile(path, source.replace(implicit, explicit).replace(collision, ""));
}

const call = "keep(weighted(1n, 2n, 3n, 4n, 5n))";
const imports = 'import { keep, weighted } from "onboarding-small";';
const check = 'if ("authorDocRan" in globalThis || answer !== 55n) throw new Error("Unexpected generated API behavior");';

/**
 * Check the delivered JS, declarations and real calls against independent expected values.
 *
 * @param root Isolated consumer project.
 * @param run Checked process runner.
 */
export async function verifyAuthorInput(root, run)
{
	for(const file of ["index.mjs", "index.d.ts"])
	{
		const source = await readFile(join(root, "node_modules/onboarding-small", file), "utf8");
		assert.match(source, /Weighted sum\. \* \/ globalThis\.authorDocRan = true/u);
	}
	await writeFile(join(root, "probe.mts"), [imports, `const answer: bigint = ${call};`, check].join("\n"));
	await run("Compile the installed declarations in strict mode", resolve("node_modules/.bin/tsc"),
		["--strict", "--target", "es2022", "--module", "nodenext", "--typeRoots", "./node_modules/@types", "probe.mts"], root);
	await run("Call the compiled consumer in Node", process.execPath, ["probe.mjs"], root);
	await writeFile(join(root, "index.html"), '<script type="module" src="/browser.mjs"></script>');
	await writeFile(join(root, "browser.mjs"), [imports, `const answer = ${call};`, check, "document.body.dataset.answer = String(answer);"].join("\n"));
	const { build, preview } = await import("vite");
	const { chromium } = await import("playwright");
	const config = { root, configFile: false, logLevel: "warn", build: { target: "esnext" } };
	await build(config);
	const server = await preview({ ...config, preview: { host: "127.0.0.1", port: 0 } });
	try
	{
		const browser = await chromium.launch();
		try
		{
			const page = await browser.newPage();
			const errors = [];
			page.on("pageerror", error => errors.push(error.message));
			await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
			await page.waitForSelector('body[data-answer="55"]', { state: "attached" });
			assert.deepEqual(errors, []);
		} finally
		{ await browser.close(); }
	} finally
	{ await server.close(); }
	return { recoveredImplicitParameter: true, inertDocumentation: true, strictTypescript: true, node: "55", chromium: "55" };
}
