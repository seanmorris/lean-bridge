/** @file Convert typed YAML documents without treating data keys as JavaScript properties of Object.prototype. */

/**
 * Preserve document boundaries. Only scalar keys are representable, and the
 * typed decoder has already preserved their spelling as string nodes.
 *
 * @param result Result of the installed parse function.
 */
export function plainDocuments(result)
{
	if(Object.hasOwn(result, "error")) return result;
	const documents = [];
	const pending = result.ok.map((value, index) => ({ value, owner: documents, key: index, depth: 0 })).reverse();
	let nodes = 0;
	while(pending.length)
	{
		const { value, owner, key, depth } = pending.pop();
		if(++nodes > 262144 || depth > 1024) return { error: "YAML conversion limit exceeded" };
		switch(value.kind)
		{
			case "null": owner[key] = null; break;
			case "bool": owner[key] = value.b; break;
			case "str": owner[key] = value.s; break;
			case "int": owner[key] = value.n; break;
			case "float":
				switch(value.f.kind)
				{
					case "finite": owner[key] = value.f.f; break;
					case "nan": owner[key] = NaN; break;
					case "inf": owner[key] = value.f.positive ? Infinity : -Infinity; break;
					default: throw new TypeError("Unknown YAML float");
				}
				break;
			case "seq":
			{
				const array = [];
				owner[key] = array;
				for(let i = value.items.length - 1; i >= 0; i--)
					pending.push({ value: value.items[i], owner: array, key: i, depth: depth + 1 });
				break;
			}
			case "map":
			{
				const object = Object.create(null);
				owner[key] = object;
				// Reserve keys in source order before filling the values in depth-first order.
				for(const [name] of value.pairs)
				{
					if(name.kind !== "str") return { error: "A complex mapping key requires the typed representation" };
					if(Object.hasOwn(object, name.s)) return { error: "Duplicate YAML key " + JSON.stringify(name.s) };
					object[name.s] = undefined;
				}
				for(let i = value.pairs.length - 1; i >= 0; i--)
				{
					const [name, item] = value.pairs[i];
					pending.push({ value: item, owner: object, key: name.s, depth: depth + 1 });
				}
				break;
			}
			default: throw new TypeError("Unknown YAML value");
		}
	}
	return { ok: documents };
}

/**
 * Display a JavaScript literal with exact integers and special floating point values.
 * Computed keys preserve the meaning of __proto__ in object literals.
 *
 * @param value A plain document or array of documents from the bounded parser.
 */
export function displayPlain(value)
{
	if(Array.isArray(value)) return "[" + value.map(displayPlain).join(", ") + "]";
	if(value !== null && typeof value === "object")
		return "{ " + Object.entries(value).map(([key, item]) => "[" + JSON.stringify(key) + "]: " + displayPlain(item)).join(", ") + " }";
	if(typeof value === "bigint") return value + "n";
	if(typeof value === "number") return Object.is(value, -0) ? "-0" : String(value);
	return JSON.stringify(value);
}
