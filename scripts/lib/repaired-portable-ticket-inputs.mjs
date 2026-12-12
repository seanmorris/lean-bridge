/** @file Tie the rebuilt portable Ticket application to its earlier Lean authors and public callers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const trees={ordinary: "4494c4d52675432512f919ec31d928fbfa7bf6bc96c4cd13331551f0f1b39952",reviewed: "51deeaabfb9f2f6ab5b608632455ef7d18fb5963ab306adfb62680a12c69bc87"};
/**
 * Reject drift in the generated author tree, application, observer or installation helpers.
 *
 * @param route - Independent ordinary or reviewed Lean author.
 * @param tree - Hash calculated by the product's author inspector.
 * @param inputs - Content hashes of the fourteen frozen product inputs.
 */
export function checkPortableTicketAuthor(route,tree,inputs)
{
	assert.ok(Object.hasOwn(trees,route));assert.equal(tree,trees[route]);
	assert.equal(sha256(canonicalJson(inputs)),"bed92ef916cc1d0caa80887bff4328d15c8aa4053604f407039e32bf26bbaa58");
}
/**
 * Verify the field applications and separate Rust Ticket program against the earlier hosted runs.
 *
 * @param fields - Hashes of the Python, Ruby and Rust public field programs.
 * @param rustTicket - Contents of the staged Rust exchange application.
 */
export function checkPortableTicketPrograms(fields,rustTicket)
{
	assert.equal(sha256(canonicalJson(fields)),"cb51460aa145da2d7588fc629fadfec526ff7323c48666f7413ca3aa55094734");
	assert.equal(sha256(rustTicket),"b9719e281afab929dfba2ed64ee17c933c9e3d720d3389aa283cbcf08dcef8e5");
}
