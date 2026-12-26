/**
 * @file The adoption guide's ten fixed documents, copied from site-smgen/l4yaml/scenarios.mjs. The YAML
 * demo's tests run them beside its own samples. A test in site/library-demo.test.mjs keeps the copy equal
 * to the guide's.
 */
export const scenarios = [
	{
		title: "Task list"
		, variants: [
			["Inline", "tasks: [lint, test]\n", "The brackets put both tasks in one list."]
			, ["Indented", "tasks:\n  - lint\n  - test\n", "The dashes describe the same two tasks. The dumper keeps the block style."]
			, ["Missing bracket", "tasks: [lint, test\n", "The opening bracket needs a matching ]. Select Inline to close the list."]
		]
	}
	, {
		title: "Aliases"
		, variants: [
			["Reuse a list", "base: &base [a, b]\ncopy: *base\n", "The &base anchor names the list. The *base alias reads it again. Look at the two lists in the output."]
			, ["Unknown name", "base: &base [a, b]\ncopy: *missing\n", "The alias asks for missing, but the only anchor is named base."]
		]
	}
	, {
		title: "Comments"
		, variants: [
			["Outside quotes", "label: ship # today\n", "A space followed by # starts a comment. The comment disappears from the output."]
			, ["Inside quotes", "label: \"ship # today\"\n", "Inside quotes, # and the words after it belong to the label."]
		]
	}
	, {
		title: "Documents"
		, variants: [
			["One", "---\none\n", "The three dashes mark the start of a document."]
			, ["Two", "---\none\n---\ntwo\n", "The second --- starts a new document. The single-document parser rejects this stream."]
			, ["Empty", "", "The input is empty. L4YAML returns a null value and writes it with an explicit !!null tag."]
		]
	}
];
