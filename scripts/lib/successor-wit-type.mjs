/** @file Resolve wasm-tools' type references without accepting a missing, cyclic or different terminal type. */
import assert from "node:assert/strict";

/**
 * The text interface and the compiled component may encode the same WIT type through different aliases.
 *
 * @param doc - Decoded WIT document.
 * @param ref - Reference to a compound type in that document.
 */
export function witTypeDefinition(doc,ref)
{
	const seen=new Set();
	while(!seen.has(ref))
	{
		assert.ok(Number.isSafeInteger(ref)&&ref>=0&&ref<doc.types.length,"Missing WIT type: "+ref);
		seen.add(ref);
		const definition=doc.types[ref];
		if(!Object.hasOwn(definition.kind,"type"))return definition;
		assert.deepEqual(Object.keys(definition.kind),["type"]);ref=definition.kind.type;
	}
	assert.fail("Cyclic WIT type alias");
}
