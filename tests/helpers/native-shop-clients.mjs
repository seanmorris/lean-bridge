/** @file Run real applications against the relocated Shop archives. */
import assert from "node:assert/strict";
import { mkdir, readFile, readdir, rename } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson } from "../../src/capsule/node.mjs";
import { processBuildRunner } from "../../src/build/process-runner.mjs";
import { installCpanArchive } from "../../src/release/cpan-install.mjs";
import { brickMathRepository } from "./brick-math.mjs";
import { pkgConfigArguments } from "./pkg-config-arguments.mjs";
import { saveLakeFile } from "./lake-workspace.mjs";

const json = async path => JSON.parse(await readFile(path, "utf8"));
const runSdkConsumer = async (install, root, moduleName, source, cpp = false) => {
	const env = { PATH: "/usr/bin:/bin", PKG_CONFIG_LIBDIR: join(root, "lib/pkgconfig") };
	const run = (command, args, cwd, env) => processBuildRunner.capture({ command, args, cwd, env });
	const flags = await pkgConfigArguments(run, moduleName, install, env);
	await mkdir(join(root, "bin"), { recursive: true });
	await run(cpp ? "c++" : "cc", [cpp ? "-std=c++20" : "-std=c11", source, ...flags, "-o", join(root, "bin/consumer")], install, env);
	const deployed = join(install, "deployed");
	await rename(root, deployed);
	return run(join(deployed, "bin/consumer"), [], install, { PATH: "/no-tools" });
};

/**
 * Exercise only the selected targets, using their actual package manager or SDK.
 *
 * @param options - Release, fixture names, and isolated consumer directories.
 */
export const runNativeShopClients = async options => {
	const { release, nativeTargets, context, consumer, expected, environment, perl
		, xsMode = "prebuilt-only"
		, kotlin = false
		, nativeRoot = "profiles/native" } = options;
	if(nativeTargets.includes("cpan"))
	{
		const cpan = release.packages.find(pkg => pkg.target === "cpan");
		const prefix = join(consumer, "perl");
		for(const file of cpan.archives)
			await installCpanArchive({ archive: join(release.output, file.path), prefix, perl, mode: xsMode, workingRoot: consumer, environment });
		await saveLakeFile(consumer, "consumer.pl", `use strict; use warnings; use LeanBridge::${context.names.root} ();\nprint LeanBridge::${context.names.root}::${context.names.operation}(20), "\\n";\n`);
		assert.equal((await processBuildRunner.capture({ command: perl, args: ["consumer.pl"], cwd: consumer, env: { ...environment, PERL5LIB: join(prefix, "lib/perl5") } })).stdout.trim(), expected);
	}
	if(nativeTargets.includes("nuget"))
	{
		const pkg = release.packages.find(pkg => pkg.target === "nuget");
		const root = join(consumer, "dotnet"), source = join(release.output, pkg.path);
		await saveLakeFile(root, "Consumer.csproj", '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework></PropertyGroup><ItemGroup><PackageReference Include="LeanBridge.Shop" Version="1.0.0" /></ItemGroup></Project>\n');
		await saveLakeFile(root, "Program.cs", 'System.Console.WriteLine(LeanBridge.Shop.Api.Quote(20));\n');
		const command = process.env.LEAN_BRIDGE_DOTNET ?? "dotnet";
		const env = { PATH: process.env.PATH, DOTNET_ROOT: process.env.DOTNET_ROOT, DOTNET_CLI_HOME: join(context.directory, "dotnet-cli"), DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1", NUGET_PACKAGES: join(context.directory, "nuget-cache") };
		const call = args => processBuildRunner.capture({ command, args, cwd: root, env });
		await call(["restore", "--source", source, "--nologo"]);
		await call(["build", "--no-restore", "--configuration", "Release", "--disable-build-servers", "/p:UseSharedCompilation=false", "--nologo"]);
		assert.equal((await call(["bin/Release/net8.0/Consumer.dll"])).stdout.trim(), expected);
	}
	if(nativeTargets.includes("maven"))
	{
		const pkg = release.packages.find(pkg => pkg.target === "maven");
		const jar = join(release.output, pkg.archives.find(file => file.path.endsWith(".jar") && !file.path.endsWith("-sources.jar")).path);
		const root = join(consumer, "java");
		await saveLakeFile(root, "Consumer.java", 'class Consumer { public static void main(String[] args) { System.out.println(org.leanbridge.shop.Api.quote(20)); } }\n');
		await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_JAVAC ?? "javac", args: ["--release", "22", "-cp", jar, "Consumer.java"], cwd: root });
		assert.equal((await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_JAVA ?? "java", args: ["--enable-native-access=ALL-UNNAMED", "-cp", `.:${jar}`, "Consumer"], cwd: root })).stdout.trim(), expected);
		if(kotlin)
		{
			await saveLakeFile(root, "Consumer.kt", "fun main() { println(org.leanbridge.shop.Api.quote(20)) }\n");
			await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_KOTLINC ?? "kotlinc", args: ["-cp", jar, "Consumer.kt", "-include-runtime", "-d", "client.jar"], cwd: root });
			assert.equal((await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_JAVA ?? "java", args: ["--enable-native-access=ALL-UNNAMED", "-cp", `client.jar:${jar}`, "ConsumerKt"], cwd: root })).stdout.trim(), expected);
		}
	}
	if(nativeTargets.includes("rubygems"))
	{
		const pkg = release.packages.find(pkg => pkg.target === "rubygems");
		const root = join(consumer, "ruby"), home = join(root, "gems");
		await saveLakeFile(root, "consumer.rb", 'require "lean_bridge/shop"\nputs LeanBridge::Shop.quote(20)\n');
		const env = { PATH: process.env.PATH, GEM_HOME: home, GEM_PATH: home };
		await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_GEM ?? "gem", args: ["install", join(release.output, pkg.archives[0].path), "--local", "--install-dir", home, "--no-document"], cwd: root, env });
		assert.equal((await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_RUBY ?? "ruby", args: ["consumer.rb"], cwd: root, env })).stdout.trim(), expected);
	}
	if(nativeTargets.includes("wit-wasi"))
	{
		const pkg = release.packages.find(pkg => pkg.target === "wit-wasi"), install = join(consumer, "wit");
		await mkdir(install);
		await processBuildRunner.capture({ command: "tar", args: ["-xzf", join(release.output, pkg.archives[0].path), "-C", install] });
		const root = join(install, (await readdir(install))[0]);
		await saveLakeFile(install, "consumer.c", '#include "shop_wasmtime.h"\n#include <assert.h>\n#include <stdio.h>\nint main(void) { shop_wasmtime *session; assert(!shop_wasmtime_open(&session)); wasmtime_component_val_t input = {.kind = WASMTIME_COMPONENT_U32, .of.u32 = 20}, output = {0}; assert(!shop_wasmtime_call(session, "quote", &input, 1, &output)); printf("%u\\n", output.of.u32); wasmtime_component_val_delete(&output); shop_wasmtime_close(session); }\n');
		assert.equal((await runSdkConsumer(install, root, "shop-wit", "consumer.c")).stdout.trim(), expected);
	}
	if(nativeTargets.includes("pypi"))
	{
		const pkg = release.packages.find(pkg => pkg.target === "pypi"), install = join(consumer, "python");
		const env = { PATH: "/usr/bin:/bin" }, interpreter = join(install, "bin/python");
		await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_PYTHON ?? "python3", args: ["-I", "-m", "venv", install], env });
		await processBuildRunner.capture({ command: interpreter, args: ["-I", "-m", "pip", "--isolated", "install", "--no-index", "--no-deps", "--no-cache-dir", join(release.output, pkg.archives[0].path)], env });
		await saveLakeFile(consumer, "consumer.py", "from lean_shop import quote\nprint(quote(20))\n");
		assert.equal((await processBuildRunner.capture({ command: interpreter, args: ["-I", join(consumer, "consumer.py")], env })).stdout.trim(), expected);
	}
	if(nativeTargets.includes("cargo"))
	{
		const pkg = release.packages.find(pkg => pkg.target === "cargo"), install = join(consumer, "rust");
		await mkdir(join(install, "vendor"), { recursive: true });
		await processBuildRunner.capture({ command: "tar", args: ["-xzf", join(release.output, pkg.archives[0].path), "-C", join(install, "vendor")] });
		await saveLakeFile(install, "Cargo.toml", '[package]\nname = "shop-consumer"\nversion = "0.0.0"\nedition = "2021"\n[dependencies]\nlean_bridge_shop = { path = "vendor/lean_bridge_shop-1.0.0" }\n');
		await saveLakeFile(install, "src/main.rs", 'fn main() { println!("{}", lean_bridge_shop::quote(20).unwrap()); }\n');
		await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_CARGO ?? "cargo", args: ["build", "--offline"], cwd: install, env: { ...process.env, RUSTC: process.env.LEAN_BRIDGE_RUSTC ?? "rustc" } });
		const moved = join(consumer, "shop-rust");
		await rename(join(install, "target/debug/shop-consumer"), moved);
		await rename(join(install, "vendor"), join(install, "vendor-hidden"));
		assert.equal((await processBuildRunner.capture({ command: moved, args: [], cwd: consumer, env: { PATH: "/usr/bin:/bin" } })).stdout.trim(), expected);
	}
	if(nativeTargets.includes("php-native"))
	{
		const pkg = release.packages.find(pkg => pkg.target === "php-native"), install = join(consumer, "php");
		const metadata = await json(join(release.output, nativeRoot, "packages/php-native/composer/composer.json"));
		metadata.dist = { type: "zip", url: `file://${join(release.output, pkg.archives[0].path)}` };
		await saveLakeFile(install, "composer.json", canonicalJson({ name: "test/shop-consumer", repositories: [{ "packagist.org": false }, await brickMathRepository(join(install, "feed")), { type: "package", package: metadata }], require: { [metadata.name]: metadata.version } }));
		const env = { PATH: "/usr/bin:/bin", COMPOSER_HOME: join(install, "composer-config"), COMPOSER_CACHE_DIR: join(install, "composer-cache"), COMPOSER_ALLOW_SUPERUSER: "1", COMPOSER_DISABLE_NETWORK: "1" };
		await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_COMPOSER ?? "composer", args: ["--no-plugins", "--no-scripts", "--no-interaction", "install", "--prefer-dist"], cwd: install, env })
			.catch(error => { throw new Error(`${error.message}\n${JSON.stringify(error.details ?? {})}`, { cause: error }); });
		const lock = await json(join(install, "composer.lock"));
		assert.equal(lock.packages.find(pkg => pkg.name === "brick/math")?.version, "1.0.0");
		await saveLakeFile(install, "main.php", "<?php require 'vendor/autoload.php'; echo LeanShop\\quote(20), PHP_EOL;");
		assert.equal((await processBuildRunner.capture({ command: process.env.LEAN_BRIDGE_PHP ?? "php", args: ["-n", "-d", "extension=ffi", "-d", "ffi.enable=1", "main.php"], cwd: install, env })).stdout.trim(), expected);
	}
	for(const target of nativeTargets.filter(target => ["c", "cpp"].includes(target)))
	{
		const pkg = release.packages.find(pkg => pkg.target === target), install = join(consumer, target);
		await mkdir(install);
		await processBuildRunner.capture({ command: "tar", args: ["-xzf", join(release.output, pkg.archives[0].path), "-C", install] });
		const packageRoot = join(install, (await readdir(install))[0]);
		const manifest = await json(join(packageRoot, "lean-bridge-package.json"));
		const p = manifest.component.name.toLowerCase(), ext = target === "cpp" ? "cpp" : "c";
		const source = target === "cpp"
			? `#include "${p}.hpp"\n#include <cassert>\nint main() { assert(lean_bridge::${p}::${context.names.operation}(20) == ${expected}); }\n`
			: `#include "${p}.h"\n#include <assert.h>\nint main(void) { uint32_t result = 0; ${p}_error error = {0}; assert(${p}_${context.names.operation}(20, &result, &error) == ${p.toUpperCase()}_STATUS_OK); assert(result == ${expected}); }\n`;
		await saveLakeFile(install, `main.${ext}`, source);
		await runSdkConsumer(install, packageRoot, manifest.pkgConfig, `main.${ext}`, target === "cpp");
	}
};
