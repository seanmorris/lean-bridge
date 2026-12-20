/**
 * Resolve the relative ES module closure of an entry file from its syntax tree.
 *
 * @file
 */
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import ts from "typescript";

/**
 * Walk in source order without using the JS call stack. Bundled modules can
 * contain thousands of nested binary expressions in a single statement.
 *
 * @param {import("typescript").Node} root - First node to visit.
 * @param {(node: import("typescript").Node) => boolean | void} visit - Return true to stop.
 */
export const walkSyntaxTree = (root, visit) => {
	const pending = [root];
	const children = [];
	while(pending.length)
	{
		const node = pending.pop();
		if(visit(node)) return true;
		ts.forEachChild(node, child => { children.push(child); });
		while(children.length) pending.push(children.pop());
	}
	return false;
};

/**
 * Static relative specifiers of import declarations, re-exports with a module
 * specifier, and dynamic `import("...")` calls, wherever they appear in the tree,
 * including inside template interpolations. Strings, template text, comments
 * and regular-expression literals never contribute.
 *
 * @param source - Module text.
 * @param path - Path used for diagnostics only.
 * @param includeAssets - Also collect literal file URLs relative to import.meta.url.
 */
export const moduleSpecifiers = (source, path = "module.mjs", includeAssets = false) => {
	const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
	const found = [];
	const literal = node => node && ts.isStringLiteralLike(node) && !ts.isTemplateExpression(node) ? node.text : null;
	walkSyntaxTree(file, node => {
		if(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) found.push(literal(node.moduleSpecifier));
		else if(ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) found.push(literal(node.arguments[0]));
		else if(includeAssets && ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "URL")
		{
			const [asset, base] = node.arguments ?? [];
			const name = literal(asset);
			if(name && !name.endsWith("/") && !/(?:^|\/)\.{1,2}$/u.test(name) && !/^[a-z][\w+.-]*:|^\/|[?#]/iu.test(name)
				&& base && ts.isPropertyAccessExpression(base) && base.name.text === "url"
				&& ts.isMetaProperty(base.expression) && base.expression.keywordToken === ts.SyntaxKind.ImportKeyword
				&& base.expression.name.text === "meta") found.push(name.startsWith(".") ? name : "./" + name);
		}
	});
	return found.filter(specifier => specifier !== null && /^\.\.?\//.test(specifier));
};

/**
 * Collect every file reachable through relative module specifiers, with the
 * repository's `.mjs` extension inferred for bare relative paths.
 *
 * @param entry - Repository-relative entry module.
 */
export const collectModuleClosure = async entry => {
	const files = new Set();
	const visit = async path => {
		if(files.has(path)) return;
		files.add(path);
		for(const specifier of moduleSpecifiers(await readFile(path, "utf8"), path))
			await visit(normalize(join(dirname(path), extname(specifier) === "" ? `${specifier}.mjs` : specifier)));
	};
	await visit(entry);
	return [...files].sort();
};
