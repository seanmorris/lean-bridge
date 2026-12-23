/**
 * Require the exact ESLint results of the archived TypeScript rejection tests.
 * Keep the raw results intact for editors and failure reports.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import pins from "../../config/installed-release-style.v1.json" with { type: "json" };

// The false branches are type-checked but must never execute.
const condition = (line, column) => ({
	ruleId: "no-constant-condition", severity: 2, messageId: "unexpected"
	, message: "Unexpected constant condition."
	, line, column, endLine: line, endColumn: column + 5
});
const fixtures = {
	"candidate-npm-consumers/dependentsignatures.ts": [condition(4, 4)]
	, "candidate-npm-consumers/specialized.ts": [condition(3, 4)]
	, "candidate-npm-consumers/structuralsubtypes.ts": [condition(14, 5)]
	, "candidate-workshop-delivery/typed.mts": [condition(12, 8)]
	, "javascript-threaded-host-callbacks/object-positions.mts": [condition(13, 5)]
	, "repaired-pulls-failures/typed.mts": [condition(16, 4)]
	, "repaired-workshop-io/typed.mts": [
		condition(6, 5)
		// The assignment tests that synchronous Meter is not Promise<Meter>.
		, {
			ruleId: "@typescript-eslint/no-unused-vars"
			, severity: 2, messageId: "unusedVar"
			, message: "'pending' is assigned a value but never used."
			, line: 10, column: 9, endLine: 10, endColumn: 16
		}
	]
	, "structured-types/tariff-fields.mts": [condition(30, 5)]
	, "structured-types/ticket-positions.mts": [condition(7, 9)]
	, "structured-types/ticket-result-only.mts": [condition(10, 5)]
};
const clients = [
	...Object.entries(fixtures).map(([name, messages]) => ["tests/fixtures/" + name, messages])
	, ["integrations/guarantees/consumers/borrow.mts", [condition(17, 5)]]
	, ["integrations/guarantees/consumers/callbacksubtypes.mts", [condition(12, 5)]]
	, ["integrations/guarantees/consumers/intervals.mts", [condition(15, 5)]]
	, ["integrations/guarantees/consumers/transfer.mts", [condition(18, 5)]]
];

/**
 * Fail on a missing client, changed source or diagnostic, or any other finding.
 *
 * @param results - Unfiltered results from a single whole-repository ESLint pass.
 */
export const checkReleaseLint = results => {
	const expected = new Map(clients.map(([path, messages]) => [resolve(path), { path, messages }]));
	const checks = [];
	for(const { filePath, messages, source } of results)
	{
		const client = expected.get(filePath);
		if(!client)
		{
			assert.deepEqual(messages, [], filePath);
			continue;
		}
		assert.deepEqual(messages, client.messages, client.path);
		assert.equal(createHash("sha256").update(source).digest("hex"), pins[client.path], client.path);
		expected.delete(filePath);
		for(const { ruleId, line, column } of messages)
			checks.push(client.path + ":" + line + ":" + column + " " + ruleId);
	}
	assert.equal(expected.size, 0, "Missing lint clients: " + [...expected.keys()].join(", "));
	return checks;
};
