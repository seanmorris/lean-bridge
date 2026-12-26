/** @file Restore a verified NuGet archive in an isolated, offline .NET 8 client. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { sha256 } from "../../../src/capsule/node.mjs";

/**
 * Compile with nullability and warnings as errors, using no user NuGet sources or caches.
 *
 * @param release - Directory containing the package set receipt.
 * @param name - Expected example ID.
 * @param exercise - Checks against the installation, not the producer project.
 */
export async function exerciseNuget(release, name, exercise)
{
	const { receipt, result } = await readVerifiedPackageSetReceipt({
		receiptPath: join(release, "package-set-receipt.json")
	});
	const pkg = receipt.packages.find(p => p.ecosystem === "nuget");
	assert.equal(pkg.name, name);
	assert.equal(pkg.artifacts.length, 1);
	const workspace = await mkdtemp(join(tmpdir(), name + "-dotnet-"));
	const client = join(workspace, "client");
	const packages = join(workspace, "packages");
	const env = {
		PATH: process.env.PATH, DOTNET_ROOT: process.env.DOTNET_ROOT
		, DOTNET_CLI_TELEMETRY_OPTOUT: "1"
		, DOTNET_NOLOGO: "1"
		, DOTNET_PROCESSOR_COUNT: "1"
		, HOME: workspace
		, DOTNET_CLI_HOME: workspace
		, NUGET_PACKAGES: packages
		, TMPDIR: workspace
	};
	const run = (args, status = 0) => {
		const task = invoke(args);
		assert.equal(task.status, status, task.stderr + task.stdout);
		return task.stdout.trim();
	};
	const invoke = args => {
		const task = spawnSync(process.env.LEAN_BRIDGE_DOTNET ?? "dotnet", args,
			{ cwd: client, env, encoding: "utf8", timeout: 90_000 });
		if(task.error) throw task.error;
		return task;
	};
	try
	{
		await mkdir(client);
		const archive = pkg.artifacts[0];
		await copyFile(join(release, archive.path), join(workspace, basename(archive.path)));
		await writeFile(join(workspace, "NuGet.Config"), '<configuration><packageSources><clear/><add key="local" value="."/></packageSources></configuration>');
		await writeFile(join(client, "Consumer.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <UseSharedCompilation>false</UseSharedCompilation>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="${name}" Version="[${pkg.version}]" />
  </ItemGroup>
</Project>`);
		run(["restore", "--configfile", join(workspace, "NuGet.Config"), "--disable-parallel"]);
		const sdk = join(packages, name, pkg.version);
		assert.equal(sha256(await readFile(join(sdk, basename(archive.path)))), archive.sha256);
		const build = async (program, failure, args = []) => {
			await writeFile(join(client, "Program.cs"), program);
			const log = run(["build", "-c", "Release", "--no-restore", "--disable-build-servers"], failure ? 1 : 0);
			if(failure) return assert.match(log, failure);
			return run(["bin/Release/net8.0/Consumer.dll", ...args]);
		};
		// Return the actual compiler outcome. A nonzero exit is not, by
		// itself, evidence that any particular call was rejected.
		const diagnose = async program => {
			await writeFile(join(client, "Program.cs"), program);
			const args = ["build", "-c", "Release", "--no-restore", "--disable-build-servers", "--no-incremental", "-clp:NoSummary"];
			const task = invoke(args);
			return { status: task.status, log: task.stdout + task.stderr, path: join(client, "Program.cs") };
		};
		return await exercise({ sdk, pkg, receipt, result, build, diagnose });
	}
	finally
	{
		await rm(workspace, { recursive: true, force: true });
	}
}
