/**
 * Independent, closed authoring record for the reviewed route. No reads
 * from the producer, compiler output or generated projection.
 *
 * @file
 */
const prelude = "Init.Prelude";
const string = ["String", "0", prelude];
const apply = (name, instance) => [
	[["Std." + name, "1", "Init.Data.Order.PackageFactories"], string], instance
];
const instances = [
	apply("PreorderPackage.toBEq", apply("LinearPreorderPackage.toPreorderPackage"
		, apply("LinearOrderPackage.toLinearPreorderPackage"
			, ["String.instLinearOrderPackage", "0", "Init.Data.String.Compare"])))
	, ["instHashableString", "0", prelude]
];
const tree = "f26f0c03b1ed35b2d3610ff3b7ed197ed0cf732b4c61827ae4841fa3b6712a4c";
const nested = "7e523f7d0653c0b777eebfc4d547859e374d9f932bfb213590ac50708e96218f";
const entries = "dd0301fd7b431a3caeb72fc0615e381e7de69cdcf6d0ecff501ca49b5b0f3568";
const children = "0ae97b0d616a621a3edb25bfe9d2e0729d25ee45c0d75b5d96048093480b8f15";
const pair = (name, hash, recursive) => ["parameters[0]", "result"].map((direction, i) => {
	const binding = "Selected." + name;
	const field = recursive ? ".Probe.Nested.Tree.branch.children" : "";
	const root = recursive ? "Probe.Nested.nested" : "Probe.entries";
	const path = root + "." + direction;
	const adapter = hash ? ["hashOfPairs", "hashToPairs"] : ["ofPairs", "toPairs"];
	return {
		binding, direction, field, site: binding + "." + direction + field
		, adapter: "LeanBridge.Dictionary." + adapter[i]
		, head: hash ? "Std.HashMap" : "LeanBridge.Dictionary.Entries"
		, module: hash ? "Std.Data.HashMap.Basic" : "Portable"
		, instances: hash ? instances : []
		, value: recursive ? "Probe.Nested.Tree" : "Probe.Tree"
		, valueId: recursive ? nested : tree
		, carrier: recursive ? children : entries
		, carrierSite: path + field, backTo: recursive ? path : null
		, wire: "Selected.Wire." + name
	};
});

export const reviewed = {
	version: 1, bindingIr: 5, capability: "dictionary-copy"
	, key: "String", order: "unicode-scalar", normalization: "none"
	, duplicates: "reject-both", missing: "tagged", ownership: "copy"
	, sites: [
		...pair("hashTrees", true, false), ...pair("entryTrees", false, false)
		, ...pair("nestedTrees", false, true), ...pair("badEntries", false, false)
		, ...pair("badNested", false, true)
	]
};
