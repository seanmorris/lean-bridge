/**
 * Public C/GMP spelling and separation from the shared raw adapter.
 *
 * @file
 */
import assert from "node:assert/strict";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { generateCBindingPackage } from "../src/backends/c/generate.mjs";
import { generateGmpProjection } from "../src/backends/c/gmp-projection.mjs";
import { gmpIdentity, gmpSource } from "../src/backends/c/gmp.mjs";
import { callableReviewedIr } from "./helpers/callable-fixture.mjs";
import { nativeFinReviewedIr } from "./helpers/reviewed-fin-fixture.mjs";
import { saveLakeFile } from "./helpers/lake-workspace.mjs";
import { runCopied } from "./helpers/copied-fixture-install.mjs";

test("GMP source is pinned to the authenticated upstream release", async () => {
	assert.equal((await gmpSource()).length, 2094196);
	assert.equal(gmpIdentity.version, "6.3.0");
});

test("GMP initializer and dependency-header collisions reject at admission", () => {
	const ir = callableReviewedIr();
	ir.declarations[0].name = "natInit";
	assert.throws(() => generateGmpProjection(ir), /generated GMP aggregate initializer/);
	const named = callableReviewedIr(); named.component.name = "gmp"; named.component.id = "gmp@1.0.0";
	assert.throws(() => generateGmpProjection(named), /supplied gmp.h/);
});

test("C/GMP tickets are specific to refined inputs and preserve old packages", async t => {
	const ir = nativeFinReviewedIr();
	assert.doesNotMatch(generateGmpProjection(ir).files["include/native_fin.h"], /_try_new/);
	for(const d of ir.declarations)
		d.source.extensions["lean-lang.org/parameter-names"] = d.parameters.map(p => p.name);
	const generated = generateGmpProjection(ir), header = generated.files["include/native_fin.h"];
	assert.equal(header.match(/_try_new\(/gu).length, 12); // Six public functions and their forwarding calls.
	assert.match(header, /native_fin_label_try_new\(mpz_srcptr value0, mpz_srcptr value1, native_fin_string const\* value2/);
	assert.doesNotMatch(header, /native_fin_wrap_input|native_fin_wrap_try_new/);
	const root = await mkdtemp(join(tmpdir(), "c-gmp-checked-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	for(const [path, text] of Object.entries(generateCBindingPackage(ir))) await saveLakeFile(root, "raw/" + path, text);
	for(const [path, text] of Object.entries(generated.files)) await saveLakeFile(root, "public/" + path, text);
	try
	{
		await access("/usr/include/x86_64-linux-gnu/gmp.h");
		await access("/usr/bin/cc");
	}
	catch
	{
		t.diagnostic("Installed suites compile the packaged GMP header instead.");
		return;
	}
	await runCopied("/usr/bin/cc", [
		"-std=c11", "-Wall", "-Wextra", "-Werror", "-fsyntax-only"
		, "-Iraw/include", "-Ipublic/include", "public/src/native_fin_gmp.c"
	], root, { PATH: "/usr/bin:/bin" });
});

test("C/GMP headers and trampolines compile without changing the private C projection", async t => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-c-gmp-contract-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const ir = callableReviewedIr();
	ir.declarations.find(fn => fn.name === "callNat").parameters[0].name = "result";
	const raw = generateCBindingPackage(ir), generated = generateGmpProjection(ir);
	assert.deepEqual(raw, generateCBindingPackage(ir));
	assert.match(generated.files["include/callables.h"], /mpz_srcptr _lb_arg0/);
	assert.match(generated.files["include/detail/callables_gmp.h"], /typedef mpz_t callables_gmp_nat/);
	assert.match(raw["include/callables.h"], /const uint32_t \*data/);
	const named = structuredClone(ir);
	const setNames = (name, ...args) => {
		const fn = named.declarations.find(d => d.name === name);
		fn.source.extensions["lean-lang.org/parameter-names"] = args;
		return fn;
	};
	setNames("callNat", "size_t", "int").documentation.summary = "Read π. /* not a directive */ ???/ <tag>";
	setNames("twiceNat", "out", "error");
	setNames("callBool", "someName", "some_name");
	setNames("twiceBool", "callables_nat", "mpz_ptr");
	const projected = generateGmpProjection(named).files;
	const header = projected["include/callables.h"];
	for(const args of ["size_t_, int_", "out_, error_", "some_name, some_name_2", "callables_nat_, mpz_ptr_"])
		assert.ok(header.includes("(" + args + ", out, error)"), args);
	assert.ok(header.includes("Read π. / * not a directive * / ? ? ?/ ＜tag＞"));
	assert.equal(projected["src/callables_gmp.c"], generated.files["src/callables_gmp.c"]);
	assert.equal(projected["include/detail/callables_gmp.h"], generated.files["include/detail/callables_gmp.h"]);
	for(const [path, text] of Object.entries(raw)) await saveLakeFile(root, `raw/${path}`, text);
	for(const [path, text] of Object.entries(generated.files)) await saveLakeFile(root, `public/${path}`, text);
	try
{ await access("/usr/include/x86_64-linux-gnu/gmp.h"); await access("/usr/bin/cc"); }
	catch
{ t.diagnostic("System GMP development header unavailable; installed suites compile the packaged header instead."); return; }
	const flags = ["-std=c11", "-Wall", "-Wextra", "-Werror", "-I", join(root, "raw/include"), "-I", join(root, "public/include")];
	await runCopied("/usr/bin/cc", [...flags, "-c", join(root, "public/src/callables_gmp.c"), "-o", join(root, "facade.o")], root, { PATH: "/usr/bin:/bin" });
	await saveLakeFile(root, "public.c", '#include "callables.h"\nint main(void) { mpz_t value; mpz_init(value); callables_nat_clear(value); mpz_clear(value); }\n');
	await runCopied("/usr/bin/cc", ["-std=c11", "-Wall", "-Wextra", "-Werror", "-I", join(root, "public/include"), "-c", "public.c", "-o", "public.o"], root, { PATH: "/usr/bin:/bin" });
	await saveLakeFile(root, "public/include/callables.h", header);
	const check = name => runCopied("/usr/bin/cc", [
		"-std=c11", "-Wall", "-Wextra", "-Werror"
		, "-I", join(root, "public/include"), "-fsyntax-only", name
	], root, { PATH: "/usr/bin:/bin" });
	await check("public.c");
	await saveLakeFile(root, "wrong.c", '#include "callables.h"\nvoid wrong(int *n) { callables_call_nat(n, 0, 0, 0); }\n');
	await assert.rejects(check("wrong.c"), error => {
		assert.match(error.details.stderr, /wrong\.c/);
		assert.match(error.details.stderr, /incompatible-pointer-types/);
		return true;
	});
});
