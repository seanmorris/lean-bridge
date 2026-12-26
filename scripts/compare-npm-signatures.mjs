/** @file Compare ordered argument names in two generated npm declaration files. */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/**
 * Identify generated functions and their overloads by name and declaration order.
 * No code from the packages is loaded or executed.
 *
 * @param source Generated TypeScript declarations.
 */
export function npmSignatures(source)
{
	const file = ts.createSourceFile("index.d.ts", source, ts.ScriptTarget.Latest, true);
	if(file.parseDiagnostics.length) throw new SyntaxError("Cannot parse index.d.ts");
	const result = new Map();
	for(const item of file.statements)
	{
		if(!ts.isFunctionDeclaration(item) || !item.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword))
			continue;
		const name = item.name.text;
		const rows = result.get(name) ?? [];
		const parameters = item.parameters.map(p => {
			if(!ts.isIdentifier(p.name)) throw new TypeError("Expected a named parameter in " + name);
			return p.name.text;
		});
		rows.push(parameters);
		result.set(name, rows);
	}
	if(!result.size) throw new Error("No exported functions in index.d.ts");
	return result;
}

/**
 * Report additions, removals, arity changes, and renames, including overloads.
 * Type and lifetime compatibility need separate checks.
 *
 * @param before Previous installed declarations.
 * @param after Candidate installed declarations.
 */
export function compareNpmSignatures(before, after)
{
	const from = npmSignatures(before), to = npmSignatures(after);
	const changes = [];
	for(const name of [...new Set([...from.keys(), ...to.keys()])].sort())
	{
		const left = from.get(name) ?? [], right = to.get(name) ?? [];
		for(let i = 0; i < Math.max(left.length, right.length); i++)
		{
			if(JSON.stringify(left[i]) !== JSON.stringify(right[i]))
				changes.push({ name, overload: i + 1, before: left[i] ?? null, after: right[i] ?? null });
		}
	}
	return changes;
}

if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
{
	const paths = process.argv.slice(2);
	if(paths.length !== 2) throw new Error("Expected previous/index.d.ts and candidate/index.d.ts");
	const changes = compareNpmSignatures(...await Promise.all(paths.map(path => readFile(path, "utf8"))));
	console.log(JSON.stringify(changes, null, 2));
	if(changes.length) process.exitCode = 1;
}
