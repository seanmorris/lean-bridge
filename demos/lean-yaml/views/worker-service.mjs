/** @file Keep YAML resources on their originating worker. */
import { yamlViews } from "./api.mjs";

/**
 * Serve a dedicated connection. The request sequence supplies non-reusable
 * references local to this connection. A reply never includes a Lean handle.
 *
 * @param api - Initialized owned package.
 */
export function serveYamlViews(api)
{
	const views = yamlViews(api);
	const values = new Map(), owners = new Map();
	let last = 0, closed = false;
	const read = id => {
		const record = values.get(id);
		if(!record) throw new ReferenceError("Expired YAML View");
		return record;
	};
	const release = id => {
		const owner = owners.get(id);
		if(!owner) throw new ReferenceError("Expected a live YAML owner");
		owners.delete(id);
		for(const key of owner.children.values()) values.delete(key);
		return owner.resource.dispose();
	};
	const close = () => {
		closed = true;
		const errors = [];
		for(const key of owners.keys())
		{
			try
			{ release(key); }
			catch(error)
			{ errors.push(error); }
		}
		try
		{ api.close(); }
		catch(error)
		{ errors.push(error); }
		if(errors.length) throw new AggregateError(errors, "Failed to close YAML worker");
		return true;
	};
	return ({ id, op, target, argument, replacement }) => {
		if(closed || !Number.isSafeInteger(id) || id <= last) throw new ReferenceError("Invalid YAML worker sequence");
		last = id;
		const borrow = (value, owner) => {
			if(value === undefined) return undefined;
			if(owner.children.has(value)) return owner.children.get(value);
			owner.children.set(value, id);
			values.set(id, { value, owner });
			return id;
		};
		const own = (resource, value = resource) => {
			const owner = { resource, children: new Map() };
			owners.set(id, owner);
			return borrow(value, owner);
		};
		if(op === "close") return close();
		if(op === "dispose") return release(target);
		if(op === "parse")
		{
			const result = views.parse(argument);
			try
			{ return own(result, result.unwrap()); }
			catch(error)
			{ result.dispose(); throw error; }
		}
		const { value, owner } = read(target);
		switch(op)
		{
			case "kind": return value.kind;
			case "size": return value.size;
			case "snapshot": return value.snapshot();
			case "retain": return own(value.retain());
			case "get": return borrow(value.get(argument), owner);
			case "at": return borrow(value.at(argument), owner);
			case "keyAt": return borrow(value.keyAt(argument), owner);
			case "withKey": return own(value.withKey(argument, read(replacement).value));
			case "withIndex": return own(value.withIndex(argument, read(replacement).value));
			default: throw new TypeError("Unknown YAML View operation");
		}
	};
}

/**
 * Install the listener synchronously so that startup never loses the first call.
 *
 * @param port - Dedicated worker endpoint with postMessage and onmessage.
 */
export function listenForYamlViews(port)
{
	const ready = import("@lean-bridge/yaml-views").then(({ default: api }) => serveYamlViews(api));
	port.onmessage = async ({ data }) => {
		try
		{
			const dispatch = await ready;
			port.postMessage({ id: data.id, value: dispatch(data) });
		}
		catch(error)
		{
			port.postMessage({ id: data.id, error: { name: error.name, message: error.message } });
		}
	};
}
