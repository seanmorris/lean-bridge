/** @file Collect every independent Pages check before deciding whether to package. */
import { spawn } from "node:child_process";
import { appendFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { demos } from "../site/registry.mjs";

const execute = ([command, ...args], env) => new Promise((accept, reject) => {
	const child = spawn(command, args, { stdio: "inherit", env: { ...process.env, ...env } });
	child.once("error", reject);
	child.once("close", (code, signal) => {
		if(code === 0) accept();
		else reject(new Error(signal ?? "exit " + code));
	});
});

/**
 * Use committed packages for runtime checks even if a proof fails. Only
 * checks that read the assembled site depend on successful assembly.
 *
 * @param options Check dependencies.
 * @param options.mode Scope established by pages-demo-scope, defaulting to full.
 * @param options.workers Maximum simultaneous browser suites on this runner.
 * @param options.run Child runner, injectable for failure-path tests.
 */
export async function checkPages({ mode = "full", workers = 2, run = execute } = {})
{
	if(!["full", "presentation", "verified-merge"].includes(mode)) throw Error("Unknown Pages mode");
	if(!Number.isInteger(workers) || workers < 1 || workers > 3) throw Error("Invalid browser worker limit");
	const results = [];
	const check = async (name, command, env = {}, enabled = true) => {
		const row = { name, status: "blocked" };
		results.push(row);
		if(!enabled) return false;
		try
		{
			console.log("Checking:", name);
			await run(command, env);
			row.status = "passed";
			return true;
		}
		catch(error)
		{
			row.status = "failed";
			console.error(name, error);
			return false;
		}
	};
	if(mode !== "verified-merge")
	{
		await check("Site lint", [
			"npm", "exec", "--offline", "--", "eslint", "site", "site-smgen"
			, "demos", "integrations/vite", "scripts/build-demos-site.mjs"
		]);
		for(const script of ["site:typecheck", "site:test:prepared", "test:docs:demo"])
			await check(script, ["npm", "run", script]);
	}
	if(mode === "full")
	{
		await check("Vite integration", ["npm", "--prefix", "integrations/vite", "test"]);
		await check("test:docs:proof", ["npm", "run", "test:docs:proof"]);
		for(const { slug } of demos)
			await check("Proof: " + slug, ["bash", "demos/" + slug + "/build.sh"]);
		const runtimes = demos.map(({ slug }) => "demos/" + slug + "/test.mjs");
		await check("Demo runtimes", [
			"node", "--test", "--test-concurrency=1"
			, "demos/shared/node-benchmark.test.mjs", ...runtimes
		]);
	}
	const built = await check("Site assembly", ["npm", "run", "demos:site"]);
	await check("Site inventory", ["node", "--test", "demos/site.test.mjs"], {}, built);
	// Start the longest audits first. Keep output filenames engine-specific
	// and drain the queue even when an independent suite fails.
	const queue = [];
	if(mode !== "verified-merge")
	{
		for(const engine of ["chromium", "webkit", "firefox"])
		{
			const env = { DEMO_BROWSERS: engine, SITE_BROWSERS: engine, PAGES_AUDIT_ENGINE: engine };
			if(mode === "full")
				queue.push(() => check("Gallery: " + engine, ["node", "demos/browser-check.mjs"], env, built));
			queue.push(() => check("Navigation: " + engine, ["node", "site/browser-check.mjs"],
				{ ...env, PAGES_MODE: mode }, built));
		}
	}
	queue.push(() => check("SMGen, search and discovery", ["npm", "run", "site:check"], {}, built));
	if(mode === "full") queue.push(() => check("Tutte interactions", ["node", "site/tutte-browser-check.mjs"], {}, built));
	await Promise.all(Array.from({ length: workers }, async () => {
		while(queue.length) await queue.shift()();
	}));
	await check("Generated files", ["git", "diff", "--exit-code", "--", "demos"]);
	return results;
}

/**
 * Only a complete, passing inventory permits packaging.
 *
 * @param results Checks returned by checkPages.
 */
export function pagesExitCode(results)
{
	return results.length && results.every(row => row.status === "passed") ? 0 : 1;
}

if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
{
	const mode = process.env.PAGES_MODE ?? "full";
	const results = await checkPages({ mode, workers: process.env.GITHUB_ACTIONS === "true" ? 3 : 2 });
	const summary = [
		"### Pages verification: " + mode, "", "| Check | Result |", "| --- | --- |"
		, ...results.map(row => `| ${row.name} | ${row.status} |`), ""
	].join("\n");
	console.log(summary);
	if(process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
	process.exitCode = pagesExitCode(results);
}
