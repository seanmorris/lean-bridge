/**
 * One private Linux child and one in-flight frame per session.
 *
 * @file
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const cap = 16 * 1024 * 1024;
const word = number => {
	if(!Number.isInteger(number) || number < 0 || number > 0xffffffff) throw new RangeError("Expected uint32");
	const b = Buffer.alloc(4);
	b.writeUInt32LE(number);
	return b;
};
const nil = Buffer.alloc(32);
const labels = ["ok", "invalid", "limit", "allocation", "rejected", "stale", "missing", "busy"];
const key = value => {
	if(typeof value !== "string" || !value.isWellFormed() || Buffer.byteLength(value) > cap)
		throw new TypeError("Expected a bounded scalar key");
	return Buffer.from(value);
};

/**
 * Reject current and waiting calls together on timeout, exit or bad framing.
 *
 * @param binary - Path to installed session runner.
 */
function transport(binary)
{
	const child = spawn(binary, [], { env: { LEAN_NUM_THREADS: "1" }, stdio: ["pipe", "pipe", "ignore"] });
	let retired = false, active, tail = Promise.resolve();
	const retire = () => {
		retired = true;
		child.kill("SIGKILL");
		active?.reject(new Error("View session retired"));
		active = undefined;
	};
	const done = new Promise(resolve => child.once("close", () => {
		retire();
		resolve();
	}));
	child.on("error", retire);
	child.stdin.on("error", retire);
	child.stdout.on("error", retire);
	child.stdout.on("data", chunk => {
		if(!active) return retire();
		const job = active;
		job.parts.push(chunk);
		job.size += chunk.length;
		if(job.size < 4) return;
		if(!job.length)
		{
			job.length = Buffer.concat(job.parts, 4).readUInt32LE() + 4;
			if(job.length < 8 || job.length > cap + 8) return retire();
		}
		if(job.size > job.length) return retire();
		if(job.size < job.length) return;
		active = undefined;
		job.resolve(Buffer.concat(job.parts, job.size));
	});
	const send = body => {
		const next = tail.then(async() => {
			if(retired) throw new Error("View session retired");
			let timer;
			try
			{
				const frame = await new Promise((resolve, reject) => {
					active = { resolve, reject, parts: [], size: 0 };
					timer = setTimeout(retire, 15000);
					child.stdin.write(Buffer.concat([word(body.length), body]));
				});
				const status = frame.readUInt32LE(4);
				if(status >= labels.length || (status && frame.length !== 8))
				{
					retire();
					throw new Error("Invalid response");
				}
				return { status, data: frame.subarray(8) };
			}
			finally
			{
				clearTimeout(timer);
			}
		});
		tail = next.catch(() => {});
		return next;
	};
	return { send, retire, done };
}

/**
 * Open the installed component following external package admission.
 *
 * @param root0 - Admitted runtime configuration.
 * @param root0.binary - Path to installed session runner.
 * @param root0.sha - Runner digest.
 * @param root0.id - Generated component identity.
 * @param root0.methods - Closed site table.
 * @param root0.encode - Validated input codec.
 * @param root0.decode - Validated result codec.
 */
export async function connect({ binary, sha, id, methods, encode, decode })
{
	if(process.platform !== "linux" || process.arch !== "x64"
		|| createHash("sha256").update(readFileSync(binary)).digest("hex") !== sha)
		throw new Error("Wrong component");
	const io = transport(binary);
	const handles = new WeakMap(), tickets = new WeakMap();
	const match = (data, size) => {
		if(data.length === size) return data;
		io.retire();
		throw new Error("Bad response size");
	};
	try
	{
		const hello = await io.send(Buffer.concat([word(0), word(1), Buffer.from(id, "ascii")]));
		if(hello.status || hello.data.length) throw new Error("Wrong component");
	}
	catch(error)
	{
		io.retire();
		throw error;
	}
	let closing, pins = 0;
	const call = async(op, method, token = nil, i = 0, other = nil, payload = Buffer.alloc(0)) => {
		if(closing) throw new Error("View session retired");
		const args = [word(op), word(method?.tag ?? 0), word(i), token, other, payload];
		const { status, data } = await io.send(Buffer.concat(args));
		if(status === 6 && (op === 2 || op === 10)) return undefined;
		if(status === 5 && op === 6) return Buffer.alloc(0);
		if(status) throw new Error("View " + labels[status]);
		return data;
	};
	const other = value => {
		const token = handles.get(value);
		if(!token) throw new TypeError("Foreign View");
		return token;
	};
	const dispose = token => async() => {
		if(!closing) match(await call(6, undefined, token), 0);
	};
	const wrap = (method, token) => {
		if(!token) return undefined;
		match(token, 32);
		const child = method.shape === "entries" ? methods[1] : method;
		const run = (op, ...args) => call(op, method, token, ...args);
		const next = async(op, ...args) => wrap(method, await run(op, ...args));
		const edits = {
			replaceFields: async value => next(7, 0, nil, encode(method, value))
			, replaceElement: async(i, v) => next(8, i, other(v))
			, replaceVariant: async v => next(9, 0, other(v))
			, lookup: async name => wrap(child, await run(10, 0, nil, key(name)))
			, insert: async(name, v) => next(11, 0, other(v), key(name))
			, remove: async name => next(12, 0, nil, key(name))
		};
		const view = {
			child: async i => wrap(child, await run(2, i))
			, retain: () => next(3)
			, snapshot: async() => decode(method, await run(4))
			, passBack: () => next(5)
			, close: dispose(token)
			, transfer: async() => {
				const moved = match(await run(13), 32);
				const ticket = Object.freeze({ close: dispose(moved) });
				tickets.set(ticket, { method, moved });
				return ticket;
			}
			, info: async() => {
				const bytes = match(await run(15), 8);
				const kind = ["", "checked", "leaf", "children", "branch", "entries"][bytes.readUInt32LE()];
				return { kind, size: bytes.readUInt32LE(4) };
			}
			, visit: async callback => {
				++pins;
				let pin;
				try
				{
					pin = await next(3);
					return await callback(pin);
				}
				finally
				{
					--pins;
					await pin?.close();
				}
			}
		};
		for(const name of method.operations) if(Object.hasOwn(edits, name)) view[name] = edits[name];
		handles.set(view, token);
		return Object.freeze(view);
	};
	const session = {
		take: async ticket => {
			const entry = tickets.get(ticket);
			if(!entry) throw new TypeError("Foreign ticket");
			return wrap(entry.method, await call(14, entry.method, entry.moved));
		}
		, stats: async() => {
			const data = match(await call(16), 20);
			const keys = ["owners", "live", "snapshots", "passes", "allocations"];
			return Object.fromEntries(keys.map((k, i) => [k, data.readUInt32LE(i * 4)]));
		}
		, failAfter: async i => { match(await call(17, undefined, nil, i ?? 0xffffffff), 0); }
		, retire: () => {
			io.retire();
			return io.done;
		}
		, close: async() => {
			if(pins) throw new Error("View busy");
			closing ??= io.send(word(18)).then(({ status, data }) => {
				if(status || data.length) throw new Error("View shutdown failed");
			}).finally(() => {
				io.retire();
				return io.done;
			});
			return closing;
		}
	};
	for(const method of methods)
	{
		session[method.name] = async value => wrap(method, await call(1, method, nil, 0, nil, encode(method, value)));
	}
	return Object.freeze(session);
}
