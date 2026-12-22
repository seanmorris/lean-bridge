/** @file Verify public C host call tips against installed declarations, then run the consumer guide. */
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import { prepareSdkBin } from "./sdk-consumer-bin.mjs";
import { runNativeTool as run } from "./native-effect-consumers.mjs";

/**
 * Exercise only the installed SDK. Keep opt-in evidence separate from earlier receipts.
 *
 * @param options - Relocated Workshop package, scenario and original receipt.
 * @param options.sdk - Relocated installation directory.
 * @param options.scenario - Synchronous objects, workers, records, or closures.
 * @param options.route - Ordinary, reviewed, or mixed worker package.
 * @param options.receipt - Verified receipt digest.
 * @param options.output - Directory for the inspection result.
 * @param options.client - Temporary consumer directory.
 * @param options.env - Compiler environment.
 */
export const inspectCHost = async ({sdk, scenario, route, receipt, output, client, env}) => {
	const header = await readFile(join(sdk, "include/workshop.h"), "utf8");
	const api = JSON.parse(await readFile(join(sdk, "share/lean-bridge/binding-ir.json"), "utf8"));
	assert.ok(api.declarations.length > 0);
	for(const d of api.declarations)
	{
		const async = ["promise", "async-iterator"].includes(d.resultMode);
		const symbol = "workshop_" + d.name + (async ? "_start" : "");
		const start = header.indexOf("workshop_status " + symbol + "(");
		assert.ok(start > 0, symbol);
		const comment = header.slice(header.lastIndexOf("/**", start), start);
		assert.ok(comment.includes("Lean: " + d.source.declaration + "."), symbol);
		assert.ok(comment.endsWith("*/\n"), symbol);
		if(async) assert.ok(comment.includes("Check _poll for readiness"), symbol);
		if(d.resultMode === "async-iterator") assert.ok(comment.includes("Use _pull"), symbol);
		const args = header.slice(start, header.indexOf(");", start)).split(", ");
		for(const [i, {name}] of d.parameters.entries())
		{
			const label = args[i + 1].split(" ").at(-1);
			assert.ok(label === name || label === name + "_", symbol + ": " + label + " for " + name);
		}
	}
	assert.ok(header.includes("(*box_read)(void *context, workshop_box receiver, uint32_t *out)"));
	if(scenario === "records")
	{
		assert.ok(header.includes("workshop_pair_make(workshop_box lead, workshop_view sample, workshop_integer_view sequence, workshop_box spare,"));
		assert.equal(header.includes("Original meter retained by the C owner."), route === "reviewed");
	}
	if(scenario === "closures") assert.ok(header.includes("Use workshop_reader_call to invoke the function and workshop_reader_drop to release it."));
	if(scenario === "workers") assert.ok(header.includes("Check _take for callback failures."));
	const guide = (await readFile("docs/consume/c.md", "utf8")).split("## Supply C objects to Lean\n")[1];
	const snippets = guide.split("```c\n").slice(1, 4).map(part => part.split("```")[0]);
	const [read, closure, record] = snippets;
	const example = scenario === "records" ? `
    struct meter other = {16};
    workshop_box right = {0};
    assert(workshop_box_adopt(&other, NULL, &right) == workshop_OK);
    workshop_view sample = {0};
    workshop_integer_view sequence = {0};
    ${record}
    assert(workshop_box_drop(&right) == workshop_OK);`
		: scenario === "closures" ? `
    assert(read_plus_two(binding, left, &n, &diag) == workshop_OK && n == 42);`
			: `
    assert(workshop_read(binding, left, &n, &diag) == workshop_OK && n == 40);`;
	const source = `#include <workshop.h>
#include <assert.h>
struct meter { uint32_t level; };
${read}
${scenario === "closures" ? closure : ""}
static uint32_t unused(void *ctx, uint32_t n, workshop_box *out) {
    (void)ctx; (void)n; (void)out; return 1;
}
static uint32_t set(void *ctx, workshop_box b, uint32_t n) {
    (void)ctx; (void)b; (void)n; return 1;
}
static uint32_t clone_box(void *ctx, workshop_box b, workshop_box *out) {
    (void)ctx; return workshop_box_clone(b, out) == workshop_OK ? 0 : 1;
}
${scenario === "workers" ? `static uint32_t dial(void *ctx, workshop_dial d, uint32_t *out) {
    (void)ctx; (void)d; (void)out; return 1;
}` : ""}
int main(void) {
    workshop_hosts methods = {.box_read=read_meter, .box_create=unused, .box_get_level=read_meter,
        .box_set_level=set, .box_identity=clone_box${scenario === "workers" ? ", .dial_read=dial" : ""}};
    workshop_binding binding = {0};
    struct meter meter = {40};
    workshop_box left = {0};
    assert(workshop_with_hosts(&methods, NULL, &binding) == workshop_OK);
    assert(workshop_box_adopt(&meter, NULL, &left) == workshop_OK);
    ${scenario === "records" ? "" : "uint32_t n=0; workshop_diagnostic diag={0};"}
    ${example}
    assert(workshop_box_drop(&left) == workshop_OK);
    assert(workshop_close(&binding) == workshop_OK);
}
`;
	const dir = join(client, "guide-" + route);
	await mkdir(dir);
	const exe = join(await prepareSdkBin(join(dir, "demo"), sdk), "example");
	const pc = { ...env, PKG_CONFIG_LIBDIR: join(sdk, "lib/pkgconfig"), PKG_CONFIG_PATH: "", LD_LIBRARY_PATH: "" };
	const flags = (await run("pkg-config", ["--cflags", "--libs", "workshop"], dir, pc)).trim().split(/\s+/u);
	await writeFile(join(dir, "example.c"), source);
	await run("cc", ["-std=c11", "-Werror", "-Wall", "-Wextra", "example.c", ...flags, "-o", exe], dir, pc);
	await run(exe, [], dir, { PATH: "/without-tools", LEAN_NUM_THREADS: "1" });
	await mkdir(output, {recursive: true});
	await writeFile(join(output, route + ".json"), canonicalJson({
		route, scenario, receipt, declarations: api.declarations.length
		, headerSha256: sha256(header), guideClientSha256: sha256(source)
	}));
};
