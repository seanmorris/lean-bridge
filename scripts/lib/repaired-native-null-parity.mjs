/** @file Compare HostNull's shared native payload after each package passes its own install checks. */
import assert from "node:assert/strict";
import {checkManagedNullParity} from "./successor-managed-null-maven-positions.mjs";

const routes = ["ordinary","reviewed"];
const project = "tests/fixtures/onboarding/host-null/";
const layouts = {
	c: ["config","pkg-config"]
	, cpp: ["config","pkg-config"]
	, rust: []
	, "wit-wasi": ["pkg-config"]
};
const relocate = (files,prefix)=>Object.fromEntries(Object.entries(files)
	.map(([path,digest])=>[prefix+path.split("/").at(-1),digest]));

/**
 * Compare only shared inputs. Package receipts, API hashes, and the PHP-Wasm
 * runtime have different contracts and are verified by their own consumers.
 *
 * @param records - Decoded receipts from the authenticated installer inputs.
 */
export function checkNativeNullParity(records)
{
	const jvm = records["jvm-host-null.json"].rows;
	const net = records["dotnet-host-null.json"].rows;
	const scripting = records["scripting-host-null.json"].rows;
	const systems = records["systems-host-null.json"].records;
	const php = records["php-native-null.json"].rows;
	checkManagedNullParity(jvm,net);
	assert.deepEqual(scripting.map(row=>row.route),routes);
	assert.deepEqual(Object.keys(systems).sort(),routes);
	assert.deepEqual(php.map(row=>row.route),["ordinary-source","reviewed-ir"]);
	for(const [index,route] of routes.entries())
	{
		const reference = jvm[index], sdk = systems[route], cli = php[index], script = scripting[index];
		const runtime = reference.runtimeIdentity;
		for(const file of ["HostNullDemo.lean","lakefile.toml","lean-toolchain","package.json"])
		{
			const path = project+file;
			assert.equal(script.inputs[path],reference.inputs[path],path);
			assert.equal(sdk.sources[path],reference.inputs[path],path);
		}
		if(route==="reviewed") assert.equal(script.reviewSha,reference.embedded.review);
		assert.equal(script.runtime,runtime);
		assert.deepEqual(script.resolver.packages.map(p=>p.runtimeIdentity),[runtime,runtime]);
		assert.equal(cli.runtime,runtime);
		assert.deepEqual(cli.packages.map(p=>p.runtimeIdentity),[runtime]);
		const native = relocate(reference.embedded.runtime,"native/linux-x64/");
		assert.deepEqual(cli.libraries,native,route+" PHP CLI");
		for(const [host,modes] of Object.entries(layouts))
		{
			const pkg = sdk.packages[host], label = route+" "+host;
			assert.equal(pkg.runtime,runtime,label);
			const expected = host==="rust"?native:relocate(native,"lib/");
			if(host==="wit-wasi")
			{
				for(const file of ["lib/libwasmtime.so","lib/libhost_null_demo_wasmtime.so"])
				{
					assert.match(pkg.libraries[file],/^[a-f0-9]{64}$/u);
					expected[file] = pkg.libraries[file];
				}
			}
			assert.deepEqual(pkg.libraries,expected,label);
			for(const mode of modes)
			{
				const run = sdk.local.cmake.results[host+"/"+mode];
				for(const stage of ["built","installed","relocated"])
					assert.deepEqual(run[stage].selected,expected,label+" "+mode+" "+stage);
			}
		}
	}
}
