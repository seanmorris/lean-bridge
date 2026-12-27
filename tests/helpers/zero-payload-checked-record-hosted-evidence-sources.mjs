/**
 * Reconstruct the exact source closures behind hosted zero-payload npm and
 * browser production, consumption, checking and evidence archiving.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { extname, posix } from "node:path";
import { readGitSourceBatch } from "./git-source-batch.mjs";
import { moduleSpecifiers } from "./module-closure.mjs";

const originals = new Map();
const allowedRoots = [
	".github/", "config/", "poc/", "schema/", "scripts/", "site/", "src/"
	, "tests/"
];
const allowedFiles = new Set([
	"LICENSE", "flake.lock", "flake.nix", "lean-toolchain"
	, "package-lock.json", "package.json"
]);

const originalKey = (revision, path) => {
	assert.match(revision, /^[a-f0-9]{40}$/u);
	assert.equal(posix.normalize(path), path);
	assert.ok(!path.startsWith("/") && !path.split("/").includes(".."));
	assert.ok(allowedFiles.has(path)
		|| allowedRoots.some(root => path.startsWith(root)), path);
	return `${revision}:${path}`;
};

/**
 * Warm the original-byte cache without changing how closures are discovered.
 *
 * @param revision - Full immutable Git revision.
 * @param paths - Source paths from an authenticated archive index.
 */
export const preloadZeroPayloadHostedOriginals = (revision, paths) => {
	const missing = paths.filter(path => !originals.has(originalKey(revision, path)));
	for(const [path, bytes] of readGitSourceBatch(missing, revision))
		originals.set(originalKey(revision, path), bytes);
};

/**
 * Read one exact Git blob without consulting mutable worktree bytes.
 *
 * @param revision - Full immutable Git revision.
 * @param path - Normalized repository-relative path.
 */
export const zeroPayloadHostedOriginal = (revision, path) => {
	const key = originalKey(revision, path);
	if(!originals.has(key)) originals.set(key, execFileSync(
		"git", ["cat-file", "blob", key], { maxBuffer: 64 * 1024 ** 2 }
	));
	return Buffer.from(originals.get(key));
};

const closure = (revision, entries) => {
	const paths = new Set();
	const visit = path => {
		if(paths.has(path)) return;
		const bytes = zeroPayloadHostedOriginal(revision, path);
		paths.add(path);
		if(!/\.[cm]?js$/u.test(path)) return;
		for(const specifier of moduleSpecifiers(bytes.toString(), path))
		{
			const joined = posix.normalize(posix.join(
				posix.dirname(path), specifier));
			visit(extname(joined) === "" ? `${joined}.mjs` : joined);
		}
	};
	for(const entry of entries) visit(entry);
	return [...paths];
};

const fixture = [
	"LICENSE", "ZeroPayloadCheckedRecords.lean", "lakefile.toml"
	, "lean-toolchain", "package.json"
].map(path => `tests/fixtures/onboarding/zero-payload-checked-records/${path}`);
const callers = [
	"browser.mjs", "full.mts", "javascript.mjs", "result-only.mts"
].map(path => `tests/fixtures/zero-payload-checked-record-browser/${path}`);
const nativeCallers = [
	"c.c", "cpp.cpp", "result-only-c.c", "result-only-cpp.cpp"
].map(path => `tests/fixtures/zero-payload-checked-record-native/${path}`);
const dotnetCallers = [
	"dotnet.cs"
].map(path => `tests/fixtures/zero-payload-checked-record-dotnet/${path}`);
const jvmCallers = ["java.java", "kotlin.kt"].map(
	path => `tests/fixtures/zero-payload-checked-record-jvm/${path}`
);
const rustCallers = ["rust.rs"].map(
	path => `tests/fixtures/zero-payload-checked-record-rust/${path}`
);
const perlCallers = ["perl.pl"].map(
	path => `tests/fixtures/zero-payload-checked-record-perl/${path}`
);
const phpCallers = ["php.php"].map(
	path => `tests/fixtures/zero-payload-checked-record-php/${path}`
);
const pythonCallers = ["python.py"].map(
	path => `tests/fixtures/zero-payload-checked-record-python/${path}`
);
const rubyCallers = ["ruby.rb"].map(
	path => `tests/fixtures/zero-payload-checked-record-ruby/${path}`
);
const witCallers = ["wit-wasi.c", "wit-values.h"].map(
	path => `tests/fixtures/zero-payload-checked-record-wit/${path}`
);
const commonData = [
	...fixture, ...callers, "src/analyze/NativeExports.lean", "lean-toolchain"
	, "package-lock.json", "package.json"
];
const boundedApt = ".github/actions/bounded-apt/action.yml";
const freeze = roles => Object.freeze(roles.flatMap(
	({ role, revision, paths }) => [...new Set(paths)].sort().map(path =>
		Object.freeze({ role, revision, path })))
);

/**
 * Select every source whose bytes explain the hosted browser artifact.
 *
 * @param revisions - Producer, npm checker, consumer, checker and archiver.
 */
export const zeroPayloadBrowserEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "npmChecker", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-npm-installed-tests.mjs"
				])
				, ...commonData
			]
		}
		, {
			role: "npm-checker", revision: revisions.npmChecker
			, paths: closure(revisions.npmChecker, [
				"tests/helpers/zero-payload-checked-record-browser-report.mjs"
				, "tests/helpers/zero-payload-checked-record-npm-installed-tests.mjs"
			])
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-browser.mjs"
				])
				, ...callers, "package-lock.json", "package.json", "site/serve.mjs"
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-browser-ci.mjs"
					, "tests/zero-payload-checked-record-javascript.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-browser.yml"
				, "scripts/bootstrap-toolchains.sh"
				, "scripts/build-lean-link-spike.sh", "scripts/env.sh"
				, "scripts/install-playwright-browsers.sh"
				, "scripts/run-zero-payload-checked-record-browser-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-browser-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted native artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadNativeEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-native-installed-tests.mjs"
				])
				, ...commonData, ...nativeCallers
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-native-fixture.mjs"
				])
				, ...nativeCallers, "package-lock.json", "package.json"
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-native-ci.mjs"
					, "tests/zero-payload-checked-records.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-native.yml"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-native-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-native-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted .NET artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadDotnetEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-dotnet-installed-tests.mjs"
				])
				, ...fixture, ...dotnetCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-dotnet-fixture.mjs"
				])
				, ...dotnetCallers, "package-lock.json", "package.json"
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-dotnet-ci.mjs"
					, "tests/zero-payload-checked-record-dotnet.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-dotnet.yml"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-dotnet-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-dotnet-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted Java/Kotlin artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadJvmEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-jvm-installed-tests.mjs"
				])
				, ...fixture, ...jvmCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
				, ".github/workflows/zero-payload-checked-record-jvm.yml"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-jvm-ci.sh"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-jvm-fixture.mjs"
				])
				, ...jvmCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-jvm-ci.mjs"
					, "tests/zero-payload-checked-record-jvm.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-jvm.yml"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-jvm-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-jvm-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted Rust crate artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadRustEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-rust-installed-tests.mjs"
				])
				, ...fixture, ...rustCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-rust-fixture.mjs"
				])
				, ...rustCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-rust-ci.mjs"
					, "tests/zero-payload-checked-record-rust.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-rust.yml"
				, "scripts/bootstrap-rust-ci.sh"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-rust-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-rust-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted Perl CPAN artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadPerlEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-perl-installed-tests.mjs"
				])
				, ...fixture, ...perlCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-perl-fixture.mjs"
				])
				, ...perlCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-perl-ci.mjs"
					, "tests/zero-payload-checked-record-perl.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-perl.yml"
				, "scripts/bootstrap-toolchains.sh", "scripts/build-perl-toolchains.mjs"
				, "scripts/env.sh", "scripts/run-zero-payload-checked-record-perl-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-perl-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted native-PHP artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadPhpEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-php-installed-tests.mjs"
				])
				, ...fixture, ...phpCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-php-fixture.mjs"
				])
				, ...phpCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-php-ci.mjs"
					, "tests/zero-payload-checked-record-php.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-php.yml"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-php-ci.sh"
				, "scripts/select-nominal-subtype-php-ci-tools.mjs"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-php-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted Python wheel artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadPythonEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-python-installed-tests.mjs"
				])
				, ...fixture, ...pythonCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-python-fixture.mjs"
				])
				, ...pythonCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-python-ci.mjs"
					, "tests/zero-payload-checked-record-python.test.mjs"
					, "tests/engine-execution-request.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-python.yml"
				, "flake.lock", "flake.nix"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-python-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-python-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted Ruby gem artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadRubyEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-ruby-installed-tests.mjs"
				])
				, ...fixture, ...rubyCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-ruby-fixture.mjs"
				])
				, ...rubyCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-ruby-ci.mjs"
					, "tests/zero-payload-checked-record-ruby.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-ruby.yml"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-ruby-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-ruby-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted WIT artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadWitEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-wit-installed-tests.mjs"
				])
				, ...fixture, ...witCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-wit-fixture.mjs"
				])
				, ...witCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-wit-ci.mjs"
					, "tests/zero-payload-checked-record-wit.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-wit.yml"
				, "flake.lock", "flake.nix"
				, "scripts/bootstrap-toolchains.sh", "scripts/env.sh"
				, "scripts/run-zero-payload-checked-record-wit-ci.sh"
				, "scripts/select-nominal-subtype-wit-ci-tools.mjs"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-wit-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};

/**
 * Select every source whose bytes explain the hosted PHP-Wasm artifact.
 *
 * @param revisions - Producer, consumer, checker and archiver revisions.
 */
export const zeroPayloadPhpWasmEvidenceSources = revisions => {
	assert.deepEqual(Object.keys(revisions).sort(), [
		"archiver", "checker", "consumer", "producer"
	]);
	for(const revision of Object.values(revisions))
		assert.match(revision, /^[a-f0-9]{40}$/u);
	return freeze([
		{
			role: "producer", revision: revisions.producer
			, paths: [
				...closure(revisions.producer, [
					"tests/helpers/zero-payload-checked-record-php-wasm-installed-tests.mjs"
					, "tests/helpers/zero-payload-checked-record-php-wasm-lean-tests.mjs"
				])
				, ...fixture, ...phpCallers, "src/analyze/NativeExports.lean"
				, "lean-toolchain", "package-lock.json", "package.json"
			]
		}
		, {
			role: "consumer", revision: revisions.consumer
			, paths: [
				...closure(revisions.consumer, [
					"tests/helpers/zero-payload-checked-record-php-wasm-fixture.mjs"
				])
				, ...phpCallers
			]
		}
		, {
			role: "checker", revision: revisions.checker
			, paths: [
				...closure(revisions.checker, [
					"scripts/check-zero-payload-checked-record-php-wasm-ci.mjs"
					, "scripts/check-zero-payload-checked-record-php-wasm-compiler-ci.mjs"
					, "tests/zero-payload-checked-record-php-wasm.test.mjs"
				])
				, boundedApt
				, ".github/workflows/zero-payload-checked-record-php-wasm.yml"
				, "flake.lock", "flake.nix"
				, "scripts/bootstrap-php-wasm-ci.sh"
				, "scripts/bootstrap-toolchains.sh", "scripts/build-lean-runtime.sh"
				, "scripts/env.sh", "scripts/install-playwright-browsers.sh"
				, "scripts/run-zero-payload-checked-record-php-wasm-ci.sh"
			]
		}
		, {
			role: "archiver", revision: revisions.archiver
			, paths: closure(revisions.archiver, [
				"scripts/archive-zero-payload-checked-record-php-wasm-evidence.mjs"
				, "tests/helpers/zero-payload-checked-record-hosted-evidence-sources-tests.mjs"
			])
		}
	]);
};
