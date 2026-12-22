/** @file Audit every rejected call, including unexpected compiler failures. */
import { isDeepStrictEqual } from "node:util";
import { sha256 } from "../../../src/capsule/node.mjs";

/**
 * Match a compiler run against the intended file, line, and reason for each
 * rejection. Keep both missing and unexpected diagnostics in one inventory.
 *
 * @param target - Source identity, expected controls, and observed diagnostics.
 */
export function rejectionInventory(target)
{
	const { file, controls, diagnostics, status, expectedStatus = 1 } = target;
	const issues = [];
	if(status !== expectedStatus) issues.push("Unexpected compiler exit: " + status);
	const remaining = new Set(controls);
	const observed = [];
	for(const d of diagnostics)
	{
		const expected = controls.find(c => c.line === d.line && d.file === file
			&& (c.column === undefined || c.column === d.column)
			&& c.code === d.code && c.reason === d.reason);
		const validColumn = Number.isSafeInteger(d.column) && d.column >= 1 && d.column <= expected?.source.length;
		if(!expected || !remaining.has(expected) || !validColumn)
		{
			issues.push("Unexpected diagnostic: " + JSON.stringify(d));
			continue;
		}
		remaining.delete(expected);
		observed.push({ position: expected.position, ...d, sourceSha256: sha256(expected.source) });
	}
	for(const c of remaining) issues.push("Missing " + c.code + " at " + file + ":" + c.line + " (" + c.position + ")");
	if(!controls.length) issues.push("No rejection controls");
	return { issues, observed };
}

/**
 * Evaluate dynamic calls separately from compiler diagnostics. Each position
 * must have exactly one result, including the successful recovery call.
 *
 * @param expected - Expected values, exception codes, or paths by public position.
 * @param observed - Pairs emitted by an installed client, before conversion to a map.
 */
export function runtimeInventory(expected, observed)
{
	const issues = [], missing = new Set(Object.keys(expected));
	if(!missing.size) issues.push("No runtime controls");
	for(const [position, value] of observed)
	{
		if(!missing.delete(position)) issues.push("Duplicate or unknown control: " + position);
		else if(!isDeepStrictEqual(expected[position], value))
			issues.push(position + ": expected " + JSON.stringify(expected[position]) + ", got " + JSON.stringify(value));
	}
	for(const position of missing) issues.push("Missing runtime control: " + position);
	return { issues, observed };
}

/**
 * Run every profile and route, even if an installation, compiler, or runtime
 * fails. Never emit a green evidence file when any control is missing.
 *
 * @param entries - Pairs of unique profile/route labels and asynchronous probes.
 */
export async function collectChecks(entries)
{
	const issues = [], results = [];
	for(const [label, run] of entries)
	{
		try
		{
			const result = await run();
			for(const issue of result.issues) issues.push(label + ": " + issue);
			results.push({ label, ...result });
		}
		catch(error)
		{
			issues.push(label + ": " + error.message);
		}
	}
	if(!entries.length) issues.push("No installed clients");
	return { issues, results };
}
