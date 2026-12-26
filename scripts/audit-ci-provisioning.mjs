/** @file Inventory explicit CI provisioning sites without executing any installers. */
import { readdir, readFile } from "node:fs/promises";

const probes = {
	Java: /uses:\s+\S*actions\/(?:setup-java@|temurin\b)|api\.adoptium\.net/u
	, Kotlin: /download-pinned-release-asset\.sh kotlin-compiler/u
	, Node: /actions\/setup-node@/u
	, Python: /actions\/setup-python@|\bpip3? (?:install|download)\b/u
	, Ruby: /ruby\/setup-ruby@|\bgem install\b/u
	, dotnet: /actions\/setup-dotnet@|dotnet (?:restore|tool install)\b/u
	, npm: /\bnpm (?:ci|install|i)\b/u
	, Maven: /actions\/consumer-maven|prepare-candidate-jvm-maven-feed|(?:(?:install-ci-apt\.sh|apt-get install).*\bmaven\b)|\bmvn\b/u
	, browsers: /install-playwright-browsers\.sh|playwright install\b/u
	, apt: /install-ci-apt\.sh|\bapt(?:-get)? (?:update|install)\b/u
	, Nix: /cachix\/install-nix-action@|\bnix (?:build|develop|shell)\b/u
	, Lean: /bootstrap-toolchains\.sh\b/u
	, Rust: /bootstrap-rust-ci\.sh|\brustup (?:install|toolchain|target)\b/u
	, Wasmtime: /download-pinned-release-asset\.sh wasmtime(?:-v51)?-c-api/u
	, PHP: /bootstrap-php-wasm-ci\.sh|\bcomposer (?:install|update)\b/u
	, containers: /\bdocker (?:pull|build|run)\b/u
	, downloads: /\b(?:curl|wget)\s/u
};

const files = async dir => (await readdir(dir, { recursive: true }))
	.filter(file => /\.(?:ya?ml|sh)$/u.test(file)).sort().map(file => dir + "/" + file);

const detail = process.argv.includes("--list");
const counts = new Map();
const errors = [];
const workflows = await files(".github/workflows");
const actions = await files(".github/actions");

for(const path of [...workflows, ...actions])
{
	const source = await readFile(path, "utf8");
	let job = "", firstTest = 0;
	for(const [index, line] of source.split("\n").entries())
	{
		if(/^\s*(?:#|$)/u.test(line)) continue;
		const next = /^ {2}([\w-]+):$/u.exec(line);
		if(next)
		{
			job = next[1];
			firstTest = 0;
		}
		const location = path + ":" + (index + 1);
		// The runner evaluates composite steps without the workflow's vars context.
		if(/\/action\.ya?ml$/u.test(path) && /\$\{\{[^}]*\bvars\s*(?:\.|\[)/u.test(line))
			errors.push(location + " must receive repository variables from the calling workflow");
		if(path.endsWith("/consumer-matrix.yml") && /\bplaywright install\b/u.test(line))
			errors.push(location + " bypasses the bounded Playwright installer");
		if(path.endsWith("/consumer-matrix.yml") && /apt-get install .*\bmaven\b/u.test(line))
			errors.push(location + " bypasses the staged Maven dependency download");
		if(/actions\/setup-java@|api\.adoptium\.net/u.test(line))
			errors.push(location + " uses live Java discovery instead of the pinned installer");
		if(!firstTest && /\b(?:npm run test:|node --test\b|bash scripts\/run-[\w-]+-ci\.sh)/u.test(line))
			firstTest = index + 1;
		for(const [name, pattern] of Object.entries(probes))
		{
			if(!pattern.test(line)) continue;
			const row = counts.get(name) ?? { sites: 0, afterTest: 0 };
			const late = firstTest && firstTest < index + 1;
			row.sites++;
			if(late) row.afterTest++;
			counts.set(name, row);
			if(detail)
				console.log([location, job, name, late ? "after-test" : "setup"].join("\t"));
			if(late && path.endsWith("/consumer-matrix.yml")
				&& /uses: (?:actions\/setup-|ruby\/setup-|\.\/\.github\/actions\/temurin)|npm install .*verdaccio@|\bpip (?:install|download)\b|install-ci-apt|apt-get install|playwright install|install-playwright-browsers/u.test(line))
				errors.push(location + " " + job + " provisions " + name + " after tests at line " + firstTest);
		}
	}
}

if(!detail)
{
	console.log(workflows.length + " workflows and " + actions.length + " action files");
	console.table(Object.fromEntries([...counts].sort(([a], [b]) => a.localeCompare(b))));
}
if(errors.length)
{
	console.error(errors.join("\n"));
	process.exitCode = 1;
}
