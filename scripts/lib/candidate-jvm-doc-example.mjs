/** @file Read the named, independently runnable source in the structured-callback section. */
import assert from "node:assert/strict";

/**
 * A section can contain inline usage fragments before and after the executable example.
 * Do not silently compile the first fenced snippet or cross a section boundary.
 *
 * @param guide - Original downstream guide.
 * @param profile - Java or Kotlin.
 */
export function structuredExampleSource(guide,profile)
{
	assert.ok(["java","kotlin"].includes(profile));
	const sections = guide.split(/^### Structured callback values\r?$/gmu);
	assert.equal(sections.length,2,"Missing or ambiguous structured callback section");
	const section = sections[1].split(/^#{1,3} /mu)[0];
	const file = profile==="java" ? "StructuredExample.java" : "StructuredExample.kt";
	const lines = section.split(/\r?\n/u), labels = lines.flatMap((line,i)=>line==="`"+file+"`:" ? [i] : []);
	assert.equal(labels.length,1,"Missing or ambiguous "+file+" label");
	let i = labels[0]+1; while(i<lines.length && !lines[i].trim()) i++;
	assert.equal(lines[i],"```"+profile,"Expected the named "+profile+" source");
	const close = lines.indexOf("```",i+1); assert.ok(close>i+1,"Unterminated "+file);
	const source = lines.slice(i+1,close).join("\n")+"\n";
	assert.match(source,profile==="java" ? /^class StructuredExample \{/mu : /^object StructuredExample \{/mu);
	return source;
}
