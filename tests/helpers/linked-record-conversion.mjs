/** @file Check the current guide's checked-record row and its evidence together. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";

/**
 * Verify the literal installed claim in this language's linked block.
 *
 * @param path - Consumer guide path.
 * @param guide - Current guide Markdown.
 * @param conversion - Exact claim from the historical promotion.
 */
export const assertLinkedRecordConversion = async (path, guide, conversion) => {
	const language = basename(path, ".md");
	const row = guide.split("\n").find(line => line.startsWith("| `Checked record"));
	assert.ok(row?.includes(`[Tested scope](../reference/type-evidence.md#checked-records-${language})`), path);
	const evidence = await readFile("docs/reference/type-evidence.md", "utf8");
	const parts = evidence.split(`### Checked records (\`${language}\`)\n`);
	assert.equal(parts.length, 2, path);
	const block = parts[1].split(/^#{1,3} /mu)[0];
	assert.ok(block.replaceAll("\n- ", " ").includes(conversion), path);
};
