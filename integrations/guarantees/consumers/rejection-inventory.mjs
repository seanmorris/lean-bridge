/** @file Audit every rejected call, including unexpected compiler failures. */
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
		const expected = controls.find(c => c.line === d.line && d.file === file);
		const validColumn = Number.isSafeInteger(d.column) && d.column >= 1 && d.column <= expected?.source.length;
		if(!expected || !remaining.has(expected) || expected.code !== d.code || !validColumn)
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
