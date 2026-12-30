/**
 * Synchronous Linux Node runtime for the verified fixture. The public
 * generator validates shapes and cycles before the private frame is built.
 *
 * @file
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const binary = fileURLToPath(new URL("./runner", import.meta.url));
const hash = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const tablePath = new URL("./table.json", import.meta.url);
const expected = { table: "TABLE_SHA", runner: "RUNNER_SHA" };
const fingerprint = () => {
	const s = statSync(binary, { bigint: true });
	return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join();
};
const installed = fingerprint();

const cap = 16 * 1024 * 1024;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const requireValue = (ok, message = "Invalid copied frame") => {
	if(!ok) throw new TypeError(message);
};
requireValue(hash(binary) === expected.runner, "Runtime identity changed");
requireValue(hash(tablePath) === expected.table, "Table identity changed");
const { version, identity, types, roots } = JSON.parse(readFileSync(tablePath));
requireValue(version === 1 && process.platform === "linux" && process.arch === "x64");

/**
 * Encode one operation, run the packaged typed Lean adapter and decode a
 * freshly allocated value. The wire has no shared objects or raw pointers.
 *
 * @param name - Full public binding ID.
 * @param args - Shape-checked arguments.
 */
function call(name, args)
{
	const root = roots[name];
	requireValue(Object.hasOwn(roots, name) && args.length === root.parameters.length);
	const chunks = [];
	let length = 0;
	const push = b => {
		length += b.length;
		requireValue(length <= cap, "Frame budget exceeded");
		chunks.push(b);
	};
	const word = n => {
		const b = Buffer.allocUnsafe(4);
		b.writeUInt32LE(n);
		push(b);
	};
	let remaining = 262144;
	const encode = (index, v, depth) => {
		requireValue(depth <= 128 && --remaining >= 0);
		const t = types[index];
		const child = (id, value) => encode(id, value, depth + 1);
		const fields = rows => {
			for(const [key, id] of rows) child(id, v[key]);
		};
		switch(t.kind)
		{
			case "nat":
			{
				requireValue(typeof v === "bigint" && v >= 0n);
				const hex = v.toString(16);
				const limbs = v === 0n ? 0 : Math.ceil(hex.length / 8);
				requireValue(limbs <= cap / 4);
				word(limbs);
				if(limbs) push(Buffer.from(hex.padStart(limbs * 8, "0"), "hex").reverse());
				break;
			}
			case "string":
			{
				requireValue(v.isWellFormed() && v.length <= cap);
				const bytes = Buffer.from(v, "utf8");
				word(bytes.length);
				push(bytes);
				break;
			}
			case "array":
				word(v.length);
				for(let j = 0; j < v.length; ++j) child(t.element, v[j]);
				break;
			case "tuple":
				t.fields.forEach(([, id], i) => child(id, v[i]));
				break;
			case "option":
				word(Number(v.tag === "some"));
				if(v.tag === "some") fields(t.fields);
				break;
			case "variant":
			{
				const tag = t.cases.findIndex(([label]) => label === v.kind);
				word(tag);
				fields(t.cases[tag][1]);
				break;
			}
			case "record":
				fields(t.fields);
				break;
			default:
				throw new TypeError("Unsupported transport");
		}
	};
	word(version);
	push(Buffer.from(identity, "ascii"));
	word(root.op);
	root.parameters.forEach((id, j) => encode(id, args[j], 0));
	requireValue(fingerprint() === installed, "Runtime identity changed");
	const result = spawnSync(binary, [], {
		input: Buffer.concat(chunks, length), maxBuffer: cap, timeout: 15000
		, env: { LEAN_NUM_THREADS: "1" }
	});
	requireValue(result.status === 0, "Lean rejected " + name);
	const data = result.stdout;
	let offset = 0;
	const take = n => {
		requireValue(offset + n <= data.length);
		offset += n;
		return data.subarray(offset - n, offset);
	};
	const next = () => take(4).readUInt32LE();
	remaining = 262144;
	const read = (index, depth) => {
		requireValue(depth <= 128 && --remaining >= 0);
		const t = types[index];
		const child = id => read(id, depth + 1);
		const fields = rows => Object.fromEntries(rows.map(([key, id]) => [key, child(id)]));
		switch(t.kind)
		{
			case "nat":
			{
				const n = next();
				return n ? BigInt("0x" + take(n * 4).reverse().toString("hex")) : 0n;
			}
			case "string": return utf8.decode(take(next()));
			case "tuple": return t.fields.map(([, id]) => child(id));
			case "record": return fields(t.fields);
			case "variant":
			{
				const [kind, rows] = t.cases[next()];
				return { kind, ...fields(rows) };
			}
			case "option":
			{
				const flag = next();
				requireValue(flag < 2);
				return flag ? { tag: "some", ...fields(t.fields) } : { tag: "none" };
			}
			case "array":
			{
				const count = next();
				requireValue(count <= remaining);
				return Array.from({ length: count }, () => child(t.element));
			}
			default: throw new TypeError("Unknown copied shape");
		}
	};
	const value = read(root.result, 0);
	requireValue(offset === data.length);
	return value;
}

export const runtime = Object.freeze({ call });
