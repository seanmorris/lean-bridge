/** @file Turn the package's typed values into an outline the page can draw. No DOM is needed until `renderDocuments`. */

/**
 * Text and type name of one scalar value.
 *
 * @param value Typed value whose kind is not seq or map.
 */
function scalar(value)
{
	switch(value.kind)
	{
		case "null": return { type: "null", text: "null" };
		case "bool": return { type: "boolean", text: String(value.b) };
		case "int": return { type: "integer", text: value.n.toString() };
		case "float":
			return { type: "float", text: value.f.kind === "finite" ? String(value.f.f) : value.f.kind === "nan" ? ".nan" : value.f.positive ? ".inf" : "-.inf" };
		case "str": return { type: "string", text: JSON.stringify(value.s) };
		default: throw new TypeError("Unexpected value kind " + value.kind);
	}
}

/**
 * One line of text for a value, used where a mapping key is itself a sequence or a mapping.
 *
 * @param value Typed value.
 */
export function inline(value)
{
	if(value.kind === "seq") return "[" + value.items.map(inline).join(", ") + "]";
	if(value.kind === "map") return "{" + value.pairs.map(([key, item]) => inline(key) + ": " + inline(item)).join(", ") + "}";
	return scalar(value).text;
}

/**
 * Count every value in a tree: each scalar, sequence, mapping, and mapping key.
 *
 * @param value Typed value.
 */
export function countValues(value)
{
	if(value.kind === "seq") return value.items.reduce((total, item) => total + countValues(item), 1);
	if(value.kind === "map") return value.pairs.reduce((total, [key, item]) => total + countValues(key) + countValues(item), 1);
	return 1;
}

/**
 * Describe a value as nested rows: a label, a type name, text for a scalar, and child rows for a collection.
 *
 * @param value Typed value.
 * @param label Mapping key or sequence position this value sits under, or an empty string at the top.
 */
export function outline(value, label = "")
{
	if(value.kind === "seq")
		return { label, type: "sequence", size: value.items.length, children: value.items.map((item, index) => outline(item, String(index))) };
	if(value.kind === "map")
		return {
			label, type: "mapping", size: value.pairs.length
			// A scalar key keeps its source text, so the package returns it as a string. Show it without quotes.
			, children: value.pairs.map(([key, item]) => outline(item, key.kind === "str" ? key.s : inline(key)))
		};
	return { label, ...scalar(value) };
}

/**
 * Pick a line to select for a zero-based L4YAML diagnostic.
 *
 * @param message Error text from the package.
 * @param text Document the message is about.
 */
export function errorLine(message, text)
{
	const found = /\bline (\d+)\b/u.exec(message);
	if(!found) return null;
	const line = Number(found[1]);
	const lines = text.split("\n");
	if(line >= lines.length) return null;
	// At EOF after a final newline the scanner points past the last line of content.
	// Select the preceding line so the user can see and edit the incomplete value.
	return line > 0 && line === lines.length - 1 && lines[line] === "" ? line - 1 : line;
}

/**
 * Draw the outline of every document as nested lists.
 *
 * @param document Page document.
 * @param values Typed values, one per YAML document.
 */
export function renderDocuments(document, values)
{
	const make = (name, className, text) => {
		const element = document.createElement(name);
		if(className) element.className = className;
		if(text !== undefined) element.textContent = text;
		return element;
	};
	const row = node => {
		const item = make("li");
		const line = make("div", "yaml-row");
		if(node.label !== "") line.append(make("span", "yaml-key", node.label));
		if(node.children)
			line.append(make("span", "yaml-type", node.type + " of " + node.size));
		else
		{
			const value = make("span", "yaml-value", node.text);
			value.dataset.type = node.type;
			line.append(value, make("span", "yaml-type", node.type));
		}
		item.append(line);
		if(node.children?.length)
		{
			const list = make("ul");
			list.append(...node.children.map(row));
			item.append(list);
		}
		return item;
	};
	const fragment = document.createDocumentFragment();
	if(values.length === 0) fragment.append(make("p", "yaml-empty", "The stream holds no document."));
	values.forEach((value, index) => {
		if(values.length > 1) fragment.append(make("h3", "yaml-document", "Document " + (index + 1) + " of " + values.length));
		const tree = make("ul", "yaml-tree");
		tree.append(row(outline(value)));
		fragment.append(tree);
	});
	return fragment;
}
