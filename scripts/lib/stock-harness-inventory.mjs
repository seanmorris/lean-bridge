/** @file Discover stock replay process boundaries and unresolved dynamic helpers before assigning any acceptance-audit credit. */
import assert from "node:assert/strict";
import {readFile,readdir,realpath,stat} from "node:fs/promises";
import {dirname,join,relative,resolve,sep} from "node:path";
import ts from "typescript";
import {sha256} from "../../src/capsule/node.mjs";
const childApis=new Set(["exec","execSync","execFile","execFileSync","spawn","spawnSync","fork"]);
/**
 * List real subprocess APIs, including aliases and promisified launchers; this is discovery, not proof that diagnostics are checked.
 *
 * @param path - Repository-relative JavaScript module path.
 * @param source - Actual module source, never executed by this scanner.
 */
export function inspectStockHarnessSource(path,source)
{
	const file=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),apis=new Map(),namespaces=new Set(),promisifiers=new Set(),asyncLaunchers=new Map(),references=new Set(),dynamic=[];
	const walk=(node,visit)=>{visit(node);ts.forEachChild(node,child=>walk(child,visit));};
	const line=node=>file.getLineAndCharacterOfPosition(node.getStart(file)).line+1;
	const text=node=>node.getText(file).replace(/\s+/gu," ");
	const reference=value=>{if(/\.mjs$/u.test(value)&&/^(?:\.{1,2}\/|scripts\/|src\/|tests\/|(?:stock-|reinstall-|run-stock-))/u.test(value))references.add(value);};
	walk(file,node=>{
		if(ts.isImportDeclaration(node))
		{
			const module=node.moduleSpecifier.text,bindings=node.importClause?.namedBindings;if(module==="node:child_process"||module==="child_process")
			{
				if(node.importClause?.name)namespaces.add(node.importClause.name.text);if(bindings&&ts.isNamespaceImport(bindings))namespaces.add(bindings.name.text);for(const binding of bindings?.elements??[])
				{const api=(binding.propertyName??binding.name).text;if(childApis.has(api))apis.set(binding.name.text,api);}
			}if(module==="node:util"||module==="util")for(const binding of bindings?.elements??[])if((binding.propertyName??binding.name).text==="promisify")promisifiers.add(binding.name.text);
			if(ts.isStringLiteralLike(node.moduleSpecifier))reference(node.moduleSpecifier.text);
		}if(ts.isExportDeclaration(node)&&node.moduleSpecifier&&ts.isStringLiteralLike(node.moduleSpecifier))reference(node.moduleSpecifier.text);
		if(ts.isStringLiteralLike(node))
		{
			const value=node.text;if(/^(?:tests\/helpers\/|scripts\/(?:stock-|reinstall-|run-stock-)|(?:stock-|reinstall-|run-stock-))/u.test(value))reference(value);
		}if((ts.isCallExpression(node)&&(/(?:^|\.)load$/u.test(node.expression.getText(file))||node.expression.kind===ts.SyntaxKind.ImportKeyword))||(ts.isNewExpression(node)&&node.expression.getText(file)==="URL"))
		{
			const arg=node.arguments?.[0];if(arg&&ts.isStringLiteralLike(arg))reference(arg.text);else if(arg)dynamic.push({line: line(node),expression: text(node).slice(0,300)});
		}
	});
	const apiOf=node=>!node?undefined:ts.isIdentifier(node)?apis.get(node.text):ts.isPropertyAccessExpression(node)&&ts.isIdentifier(node.expression)&&namespaces.has(node.expression.text)&&childApis.has(node.name.text)?node.name.text:undefined;
	walk(file,node=>{
		if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)&&node.initializer&&ts.isCallExpression(node.initializer)&&ts.isIdentifier(node.initializer.expression)&&promisifiers.has(node.initializer.expression.text))
		{const api=apiOf(node.initializer.arguments[0]);if(api)asyncLaunchers.set(node.name.text,api);}
	});
	// Node entrypoints may be passed as argv, without an import. Keep all literal
	// bindings for a name so shadowing cannot hide a possible command target.
	const literals=new Map();
	walk(file,node=>{
		if(!ts.isVariableDeclaration(node)||!ts.isIdentifier(node.name)||!node.initializer||!ts.isStringLiteralLike(node.initializer))return;
		const name=node.name.text;
		if(!literals.has(name))literals.set(name,new Set());
		literals.get(name).add(node.initializer.text);
	});
	const commandTarget=node=>{
		if(ts.isStringLiteralLike(node))reference(node.text);
		if(ts.isIdentifier(node))for(const value of literals.get(node.text)??[])reference(value);
	};
	const launches=[];walk(file,node=>{
		if(ts.isCallExpression(node)&&node.arguments.length)
		{
			const [command,args]=node.arguments;
			if(command.getText(file)==="process.execPath"&&args)walk(args,commandTarget);
			else if(ts.isIdentifier(node.expression)&&node.expression.text==="run")commandTarget(command);
		}
		if(!ts.isCallExpression(node))return;const api=apiOf(node.expression)??(ts.isIdentifier(node.expression)?asyncLaunchers.get(node.expression.text):undefined);if(!api)return;let owner=node.parent;while(owner&&!ts.isFunctionDeclaration(owner)&&!ts.isArrowFunction(owner)&&!ts.isFunctionExpression(owner))owner=owner.parent;const name=owner?.name?.text??(owner?.parent&&ts.isVariableDeclaration(owner.parent)?owner.parent.name.getText(file):null),expression=node.getText(file);launches.push({line: line(node),api,launcher: node.expression.getText(file),owner: name,sha256: sha256(expression),call: text(node).slice(0,600)});
	});return {sha256: sha256(source),references: [...references].sort(),dynamic,launches};
}
/**
 * Include the documented producer, installer and verifier commands in discovery.
 * Only literal repository script names are read. No shell fragments are evaluated.
 *
 * @param root - Verifier checkout containing the package audit and its scripts.
 */
export async function packageRepairHarnessRoots(root)
{
	const directory=join(root,"docs/evidence/package-repair-f3376a0");
	const roots=new Set();
	for(const file of ["README.md","process-harness-audit.md"])
	{
		const text=await readFile(join(directory,file),"utf8");
		for(const match of text.matchAll(/\bscripts\/[a-zA-Z0-9_-]+\.mjs\b/gu))roots.add(match[0]);
	}
	for(const name of await readdir(join(root,"scripts")))
		if(/^(?:check|collect|replay)-stock-.+\.mjs$/u.test(name))roots.add("scripts/"+name);
	return [...roots].sort();
}

/**
 * Follow static imports and literal helper paths from every current stock/reinstall entrypoint; preserve opaque loaders for explicit manual review.
 *
 * @param root - Actual verifier checkout root.
 * @param additional - Explicit independently reviewed roots for nonstandard entrypoint names or computed helper paths.
 */
export async function inventoryStockHarness(root,additional=[])
{
	root=await realpath(root);const scripts=(await readdir(join(root,"scripts"))).filter(p=>/^(?:stock-|reinstall-|run-stock-).+\.mjs$/u.test(p)).map(p=>"scripts/"+p),roots=[...new Set([...scripts,...additional])].sort(),pending=[...roots],files={};while(pending.length)
	{
		const path=pending.shift();if(Object.hasOwn(files,path))continue;assert.ok(!path.startsWith("/")&&!path.split("/").includes(".."),path);const parsed=inspectStockHarnessSource(path,await readFile(join(root,path),"utf8"));files[path]=parsed;for(const reference of parsed.references)
		{
			const absolute=resolve(root,/^(?:scripts|src|tests)\//u.test(reference)?reference:join(dirname(path),reference));assert.ok(absolute.startsWith(root+sep),reference);const candidate=relative(root,absolute);try
			{if((await stat(absolute)).isFile()&&!Object.hasOwn(files,candidate))pending.push(candidate);}
			catch(error)
			{if(error.code!=="ENOENT")throw error;}
		}
	}return {schemaVersion: 1,scope: "stock-harness-boundary-discovery-not-acceptance",roots,files: Object.fromEntries(Object.entries(files).sort(([a],[b])=>a.localeCompare(b))),launches: Object.entries(files).flatMap(([path,entry])=>entry.launches.map(site=>({path,...site}))).sort((a,b)=>a.path.localeCompare(b.path)||a.line-b.line)};
}
