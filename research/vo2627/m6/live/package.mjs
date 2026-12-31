/**
 * Build deterministic candidate archives. Admission uses separate evidence.
 *
 * @file
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { client, declarations } from "./surface.mjs";

const [, , work, dest] = process.argv;
const local = name => readFileSync(join(import.meta.dirname, name), "utf8");
const read = name => readFileSync(join(work, name));
const json = name => JSON.parse(read(name));
const hash = value => digest(canonical(value));
const request = json("request.json"), model = json("component.json");
const id = hash(model), binary = read("session"), object = read("views.o");
const runtime = local("runtime.mjs"), header = read("views.h");
const runtimeName = "@vo/live-runtime", componentName = "@vo/live-probe";
const manifest = { private: true, version: "0.1.0", type: "module" };

const archives = {}, approvals = {};
/**
 * Emit a fixed-order archive with a separate inventory.
 *
 * @param name - Archive stem.
 * @param files - Installed bytes by path.
 */
function pack(name, files)
{
	const root = join(work, "live-" + name), inventory = {};
	for(const [key, bytes] of Object.entries(files))
	{
		const path = join(root, "package", key);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, bytes, { mode: key === "session" ? 0o755 : 0o644 });
		inventory[key] = digest(bytes);
	}
	const path = resolve(dest, name + ".tgz");
	execFileSync("tar", ["-C", root, "--sort=name", "--mtime=@0", "--numeric-owner"
		, "--owner=0"
		, "--group=0"
		, "--mode=u+rwX,go+rX,go-w"
		, "-czf"
		, path
		, "package"]);
	archives[name] = { sha256: digest(readFileSync(path)), inventory };
}

/**
 * Bind one offer to measured bytes and actual generated dispatch.
 *
 * @param host - M5 host validation source.
 * @param adapter - Host runtime or C header.
 * @param component - Native executable or link object.
 */
function receipt(host, adapter, component)
{
	const pin = {
		kind: "vo-view-release"
		, version: 1
		, base: request.base
		, request: hash(request)
		, runtime: digest(adapter), component: digest(component)
	};
	const bytes = canonical({
		...pin, kind: "vo-view-offer", layout: request.layout
		, lifetime: hash(request.lifetime), checks: hash(request.checks)
		, dispatch: model.methods.map(({ identity, operations }) => ({ identity, operations }))
	});
	approvals[host] = { ...pin, receipt: digest(bytes) };
	return bytes;
}

mkdirSync(dest, { recursive: true });
const common = { "component.json": canonical(model), "request.json": canonical(request) };
pack("runtime", {
	"package.json": canonical({ ...manifest, name: runtimeName, exports: "./runtime.mjs" })
	, "runtime.mjs": runtime
});
pack("node", {
	...common
	, "package.json": canonical({
		...manifest, name: componentName
		, exports: { ".": { types: "./index.d.mts", import: "./index.mjs" } }
		, peerDependencies: { [runtimeName]: manifest.version, "@vo/probe": "0.2.0" }
	})
	, "receipt.json": receipt("node", runtime, binary)
	, "index.d.mts": declarations(model.methods)
	, "index.mjs": client(model.methods, json("node/package/metadata/table.json").types, id, digest(binary)
		, local("../../m4/runtime.mjs"), local("../../m5/host.mjs"))
	, "validators.mjs": read("node/package/internal/validators.mjs")
	, session: binary
});
pack("c", {
	...common, "receipt.json": receipt("c", header, object)
	, "include/views.h": header
	, "include/probe-graph-types.h": read("probe-graph-types.h")
	, "lib/views.o": object
});
writeFileSync(join(dest, "release.json"), canonical({ version: 1, id, approvals, archives }));
