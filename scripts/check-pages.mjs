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
 * @param options.reuse Whether the verified baseline permits proof-only builds.
 * @param options.run Child runner, injectable for failure-path tests.
 */
export async function checkPages({ reuse = false, run = execute } = {})
{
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
	await check("Site lint", [
		"npm", "exec", "--offline", "--", "eslint", "site", "site-smgen"
		, "demos", "integrations/vite", "scripts/build-demos-site.mjs"
	]);
	await check("Vite integration", ["npm", "--prefix", "integrations/vite", "test"]);
	for(const script of ["site:typecheck", "site:test:prepared", "test:docs:demo", "test:docs:proof"])
		await check(script, ["npm", "run", script]);
	// A library entry packages a third-party Lean library from its pinned commit. Its proofs are upstream's
	// and its bundle is committed, so it has no build script here. Its runtime test still runs below.
	for(const { slug } of demos.filter(demo => !demo.library))
		await check("Proof: " + slug, ["bash", "demos/" + slug + "/build.sh", ...(reuse ? ["--proof-only"] : [])]);
	const runtimes = demos.map(({ slug }) => "demos/" + slug + "/test.mjs");
	await check("Demo runtimes", [
		"node", "--test", "--test-concurrency=1"
		, "demos/shared/node-benchmark.test.mjs", ...runtimes
	]);
	const built = await check("Site assembly", ["npm", "run", "demos:site"]);
	await check("Site inventory", ["node", "--test", "demos/site.test.mjs"], {}, built);
	await check("SMGen, search and discovery", ["npm", "run", "site:check"], {}, built);
	// At most two browser processes at a time. A failure in one engine
	// must not prevent running the other engines or the other audit.
	for(const engine of ["chromium", "firefox", "webkit"])
	{
		const env = { DEMO_BROWSERS: engine, SITE_BROWSERS: engine, PAGES_AUDIT_ENGINE: engine };
		await Promise.all([
			check("Gallery: " + engine, ["node", "demos/browser-check.mjs"], env, built)
			, check("Navigation: " + engine, ["node", "site/browser-check.mjs"], env, built)
		]);
	}
	await check("Tutte interactions", ["node", "site/tutte-browser-check.mjs"], {}, built);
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
	const results = await checkPages({ reuse: process.env.REUSE_DEMOS === "true" });
	const summary = [
		"### Pages verification", "", "| Check | Result |", "| --- | --- |"
		, ...results.map(row => `| ${row.name} | ${row.status} |`), ""
	].join("\n");
	console.log(summary);
	if(process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
	process.exitCode = pagesExitCode(results);
}
