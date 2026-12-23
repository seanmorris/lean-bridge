/** @file Reconcile public Linux SDK link flags with fixtures that deliberately use a different install layout. */
import assert from "node:assert/strict";
import { posix } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";

const response = "lean-bridge-bin-layout.rsp", body = "-Wl,-rpath,$ORIGIN/../lib\n";
const member = "lib/" + response;

/**
 * Check the SDK layout against the frozen producer, not the possibly incomplete
 * package manifest. Older C-family packagers emitted the rpath inline.
 *
 * @param producer - Original native-c-family.mjs bytes.
 * @param files - Unpacked archive members.
 * @param packaged - Verified SDK manifest.
 */
export function nativeLayoutRecords(producer, files, packaged)
{
	const current = producer.includes("./linux-sdk-layout.mjs");
	assert.equal(files.has(member), current, member);
	assert.equal(Object.hasOwn(packaged.files, member), current, member);
	if(!current) return {};

	const option = sdkFixtureOption(packaged.files, "${libdir}");
	const pc = files.get("lib/pkgconfig/" + packaged.pkgConfig + ".pc").toString();
	const cmake = packaged.cmakePackage;
	const config = files.get("lib/cmake/" + cmake + "/" + cmake + "Config.cmake").toString();
	const flags = pc.split("\n").filter(line => line.startsWith("Libs:"));
	assert.equal(flags.length, 1);
	const links = flags[0].split(/\s+/u).slice(1);
	assert.deepEqual(links.filter(flag => !flag.startsWith("-l")), ["-L${libdir}", option]);
	assert.deepEqual(config.split("\n").map(line => line.trim()).filter(line => line.startsWith("INTERFACE_LINK_OPTIONS"))
		, ['INTERFACE_LINK_OPTIONS "@${_LB_PREFIX}/' + member + '"']);
	assert.deepEqual(files.get(member), Buffer.from(body));
	return { [member]: packaged.files[member] };
}

/**
 * Expected metadata for the authenticated release, including historical receipts.
 *
 * @param files - Original package file inventory.
 * @param libdir - Library directory or literal pkg-config variable.
 */
export function sdkFixtureOption(files, libdir)
{
	if(!Object.hasOwn(files, member)) return "-Wl,-rpath," + libdir;
	assert.deepEqual(files[member], {bytes: Buffer.byteLength(body), sha256: sha256(body)});
	return "@" + libdir + "/" + response;
}

/**
 * Resolve the relative directory components emitted by pkg-config for a recorded link option.
 *
 * @param flag - One compiler argument.
 */
export function normalizeSdkOption(flag)
{
	if(flag.startsWith("@")) return "@" + posix.normalize(flag.slice(1));
	if(flag.startsWith("-Wl,-rpath,")) return "-Wl,-rpath," + posix.normalize(flag.slice(11));
	return flag;
}

/**
 * Replace only the SDK's own layout option for a fixture with a nonstandard layout.
 * Stock deployment tests must pass the original flags unchanged.
 *
 * @param flags - Arguments from the installed package.
 * @param installed - Exact SDK root.
 * @param search - Runtime path required by the fixture's own layout.
 */
export function withFixtureRpath(flags, installed, search)
{
	const options = flags.filter(f => f.startsWith("@") || f.startsWith("-Wl,-rpath,"));
	assert.equal(options.length, 1, "expected exactly one SDK layout option");
	const option = normalizeSdkOption(options[0]), lib = posix.join(installed, "lib");
	assert.ok(option === "@" + lib + "/" + response || option === "-Wl,-rpath," + lib, "unexpected SDK library path: " + option);
	return flags.map(f => f === options[0] ? "-Wl,-rpath," + search : f);
}
