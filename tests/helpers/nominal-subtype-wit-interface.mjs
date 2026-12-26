/**
 * Check the compiled component's exported API and native import interfaces.
 *
 * @file
 */
import assert from "node:assert/strict";

/**
 * Inspect wasm-tools JSON instead of assuming functions are flat world exports.
 * Exact source and type definitions are separately authenticated by the package checker.
 *
 * @param document - Actual compiled component, decoded by the selected wasm-tools.
 * @param projection - Projection of the independently checked compiler model.
 */
export const assertNominalSubtypeWitInterfaces = (document, projection) => {
	assert.equal(document.worlds.length, 1); assert.equal(document.interfaces.length, 2);
	const world = document.worlds[0], checks = projection.checked?.checks ?? [];
	const expected = [...projection.surface.functions, ...checks.flatMap(c => [c.factory, c.call])];
	const native = document.interfaces.find(item => item.name === "native");
	const typeName = reference => {
		if(typeof reference === "string") return reference;
		assert.ok(Number.isSafeInteger(reference) && reference >= 0);
		const type = document.types[reference];
		assert.equal(typeof type.name, "string");
		return type.name;
	};
	for(const [direction, name] of [["imports", "native"], ["exports", "api"]])
	{
		const selected = document.interfaces.flatMap((item, index) => item.name === name ? [index] : []);
		assert.equal(selected.length, 1); const index = selected[0], item = document.interfaces[index];
		assert.deepEqual(world[direction], { [`interface-${index}`]: { interface: { id: index } } });
		assert.equal(document.packages[item.package].name, projection.manifest.wit.package);
		assert.deepEqual(Object.keys(item.functions).sort(), expected.map(fn => fn.witName).sort());
		const resourceType = label => {
			const id = item.types[label], type = document.types[id];
			assert.equal(type.name, label);
			assert.deepEqual(type.owner, { interface: index });
			if(name === "api") assert.deepEqual(type.kind, { type: native.types[label] });
			return id;
		};
		if(checks.length)
		{
			const issue = resourceType(projection.checked.issue.witName);
			if(name === "native") assert.deepEqual(document.types[issue].kind, { record: {
				fields: projection.checked.issue.fields.map(field => ({ name: field.witName, type: field.type.wit }))
			} });
			for(const { witName, factory, call } of checks)
			{
				const id = resourceType(witName);
				if(name === "native") assert.equal(document.types[id].kind, "resource");
				const result = document.types[item.functions[factory.witName].result].kind.result;
				assert.equal(result.err, issue);
				assert.deepEqual(document.types[result.ok].kind, { handle: { own: id } });
				const input = item.functions[call.witName].params;
				assert.equal(input.length, 1);
				assert.equal(input[0].name, "input");
				assert.deepEqual(document.types[input[0].type].kind, { handle: { borrow: id } });
			}
		}
		for(const fn of expected)
		{
			const actual = item.functions[fn.witName]; assert.equal(actual.name, fn.witName); assert.equal(actual.kind, "freestanding");
			if(!checks.some(check => check.call === fn))
				assert.deepEqual(actual.params.map(site => ({ name: site.name, type: typeName(site.type) })), fn.parameters.map(site => ({ name: site.witName, type: site.copy.wit })));
			if(!checks.some(check => check.factory === fn))
				assert.equal(typeName(actual.result), fn.resultCopy.wit);
		}
	}
};
