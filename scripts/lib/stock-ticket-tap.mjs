/** @file Node's test runner forwards test-process stderr as TAP comments on stdout. */
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";

/**
 * Accept only the diagnostics emitted by the installed Ticket test itself.
 *
 * @param tap - Complete terminal TAP output.
 * @param title - Expected single test name.
 * @param jvm - Verified JVM receipts and handoffs; other hosts print no diagnostics.
 */
export function checkTicketTap(tap,title,jvm=null)
{
	checkCorpusTap(tap,title);
	const body=tap.slice(0,tap.lastIndexOf("\n1..1\n"));
	const comments=body.split("\n").filter(line=>line.startsWith("#"));
	const expected=["# Subtest: "+title];
	if(jvm)
	{
		for(const route of ["ordinary","reviewed"])expected.push("# "+route+": "+jvm[route]);
		expected.push("# Handoffs: "+resolve(jvm.handoffs));
	}
	assert.deepEqual(comments,expected,"unexpected Ticket test diagnostic");
}
