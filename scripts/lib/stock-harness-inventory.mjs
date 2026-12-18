/** @file Discover stock replay process boundaries and unresolved dynamic helpers before assigning any acceptance-audit credit. */
import assert from "node:assert/strict";
import {readFile,readdir,realpath,stat} from "node:fs/promises";
import {dirname,join,posix,relative,resolve,sep} from "node:path";
import ts from "typescript";
import {sha256} from "../../src/capsule/node.mjs";
const childApis=new Set(["exec","execSync","execFile","execFileSync","spawn","spawnSync","fork"]);
const toolModule="tests/helpers/native-effect-consumers.mjs";
const copiedModule="tests/helpers/copied-fixture-install.mjs";
const runnerModule="src/build/process-runner.mjs";
const captures=new Set(["runCopied","processBuildRunner"]);
const trackedHelpers=new Map([
	[toolModule,["runNativeTool","runNativeApplication"]]
	, [copiedModule,["runCopied"]]
	, [runnerModule,["processBuildRunner"]]
	, ["tests/helpers/installed-sdk-application.mjs",["runSdkApplication","runCorpusApplication"]]
	, ["scripts/lib/stock-clean-exec.mjs",["runCleanStockApplication"]]
	, ["scripts/lib/stock-jvm-application.mjs",["runInstalledJvm"]]
	, ["scripts/lib/stock-checked-child.mjs",["runCheckedStockChild","runCheckedStockProcess"]]
]);

// Follow only finite literal alternatives, without evaluating application
// code. An unknown operand must not turn a partial path into a real script.
const scriptValues=(node,bindings)=>{
	if(ts.isStringLiteralLike(node))return [node.text];
	if(ts.isIdentifier(node))return [...bindings.get(node.text)??[]];
	if(ts.isParenthesizedExpression(node))return scriptValues(node.expression,bindings);
	if(ts.isConditionalExpression(node))
		return [...scriptValues(node.whenTrue,bindings),...scriptValues(node.whenFalse,bindings)];
	if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken)
	{
		const left=scriptValues(node.left,bindings),right=scriptValues(node.right,bindings);
		assert.ok(left.length*right.length<=256,"Review large computed script dispatch explicitly");
		return left.flatMap(prefix=>Array.from(right,suffix=>prefix+suffix));
	}
	return [];
};
/**
 * List real subprocess APIs, including aliases and promisified launchers; this is discovery, not proof that diagnostics are checked.
 *
 * @param path - Repository-relative JavaScript module path.
 * @param source - Actual module source, never executed by this scanner.
 */
export function inspectStockHarnessSource(path,source)
{
	const helpersByName=new Map(),helperNamespaces=new Map(),guardCalls=[],toolCalls=[],captureCalls=[];
	const file=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),apis=new Map(),namespaces=new Set(),promisifiers=new Set(),asyncLaunchers=new Map(),references=new Set(),dynamic=[];
	const walk=(node,visit)=>{visit(node);ts.forEachChild(node,child=>walk(child,visit));};
	const line=node=>file.getLineAndCharacterOfPosition(node.getStart(file)).line+1;
	const text=node=>node.getText(file).replace(/\s+/gu," ");
	const reference=value=>{if(/\.mjs$/u.test(value)&&/^(?:\.{1,2}\/|scripts\/|src\/|tests\/|(?:stock-|reinstall-|run-stock-))/u.test(value))references.add(value);};
	walk(file,node=>{
		if(ts.isImportDeclaration(node))
		{
			const module=node.moduleSpecifier.text,bindings=node.importClause?.namedBindings;
			const helpers=module.startsWith(".")&&trackedHelpers.get(posix.join(posix.dirname(path),module));
			if(helpers&&bindings)
			{
				if(ts.isNamespaceImport(bindings))helperNamespaces.set(bindings.name.text,helpers);
				else for(const binding of bindings.elements)
				{
					const name=(binding.propertyName??binding.name).text;
					if(helpers.includes(name))helpersByName.set(binding.name.text,name);
				}
			}
			if(module==="node:child_process"||module==="child_process")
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
	const promised=node=>ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&promisifiers.has(node.expression.text)
		?apiOf(node.arguments[0]):undefined;
	walk(file,node=>{
		// Follow the helper passed into worker callbacks as well as the
		// defining module's own calls. These always require caller review.
		if(ts.isParameter(node)||ts.isVariableDeclaration(node))
		{
			if(ts.isObjectBindingPattern(node.name))
			{
				for(const binding of node.name.elements)
				{
					const key=(binding.propertyName??binding.name).text;
					if(captures.has(key)&&ts.isIdentifier(binding.name))helpersByName.set(binding.name.text,key);
				}
			}
			else if(ts.isIdentifier(node.name)&&trackedHelpers.get(path)?.includes(node.name.text)
				&&captures.has(node.name.text))helpersByName.set(node.name.text,node.name.text);
		}
		// A historical import identifies the helper, not its validation policy.
		if(!ts.isVariableDeclaration(node)||!node.initializer)return;
		if(ts.isObjectBindingPattern(node.name)&&ts.isAwaitExpression(node.initializer))
		{
			const load=node.initializer.expression;
			if(!ts.isCallExpression(load)||!["inputs.load","load"].includes(text(load.expression))
				||load.arguments.length!==1||!ts.isStringLiteralLike(load.arguments[0]))return;
			const module=load.arguments[0].text;
			if(module!==toolModule)return;
			for(const binding of node.name.elements)
				if((binding.propertyName??binding.name).text==="runNativeTool")
					helpersByName.set(binding.name.text,"runNativeTool");
		}
		if(ts.isIdentifier(node.name))
		{
			const api=promised(node.initializer);
			if(api)asyncLaunchers.set(node.name.text,api);
		}
	});
	// Node entrypoints may be passed as argv, without an import. Keep all literal
	// bindings for a name so shadowing cannot hide a possible command target.
	const literals=new Map(),siblingDirs=new Set(),dispatchers=new Map(),tables=new Map();
	const bind=(name,values)=>{
		if(!values.length)return;
		if(!literals.has(name))literals.set(name,new Set());
		for(const value of values)literals.get(name).add(value);
	};
	// A launcher can select a row at runtime, e.g. const [file]=clients[stage].
	// Collect every literal row before resolving bindings, even across scopes.
	walk(file,node=>{
		if(!ts.isVariableDeclaration(node)||!ts.isIdentifier(node.name)
			||!node.initializer||!ts.isObjectLiteralExpression(node.initializer))return;
		for(const property of node.initializer.properties)
		{
			if(!ts.isPropertyAssignment(property)||!ts.isArrayLiteralExpression(property.initializer))continue;
			if(!tables.has(node.name.text))tables.set(node.name.text,[]);
			tables.get(node.name.text).push(property.initializer.elements);
		}
	});
	walk(file,node=>{
		if(!ts.isVariableDeclaration(node))return;
		const lookup=node.initializer&&ts.isElementAccessExpression(node.initializer)?node.initializer.expression:null;
		if(ts.isArrayBindingPattern(node.name)&&lookup&&ts.isIdentifier(lookup))
		{
			for(const row of tables.get(lookup.text)??[])
				for(const [index,element] of node.name.elements.entries())
				{
					const cell=row[index];
					if(!cell||ts.isSpreadElement(cell))break;
					if(ts.isBindingElement(element)&&!element.dotDotDotToken&&ts.isIdentifier(element.name)
						&&ts.isStringLiteralLike(cell))bind(element.name.text,[cell.text]);
				}
		}
		if(!ts.isIdentifier(node.name))return;
		const name=node.name.text;
		const parent=node.parent.parent;
		if(ts.isForOfStatement(parent)&&ts.isArrayLiteralExpression(parent.expression))
			bind(name,parent.expression.elements.filter(ts.isStringLiteralLike).map(value=>value.text));
		if(!node.initializer)return;
		const init=node.initializer;
		if(ts.isStringLiteralLike(init))bind(name,[init.text]);
		else if(ts.isBinaryExpression(init)&&ts.isStringLiteralLike(init.right)&&init.right.text.endsWith(".mjs"))
			bind(name,scriptValues(init,literals));
		else if(ts.isCallExpression(init)&&/^fileURLToPath\(new URL\(["']\.\/["'],\s*import\.meta\.url\)\)$/u.test(text(init)))
			siblingDirs.add(name);
		else if(ts.isArrowFunction(init)&&init.parameters.length&&ts.isIdentifier(init.parameters[0].name))
		{
			if(!ts.isCallExpression(init.body)||!apiOf(init.body.expression)||init.body.arguments[0]?.getText(file)!=="process.execPath")return;
			const args=init.body.arguments[1];
			const entry=args&&ts.isArrayLiteralExpression(args)&&args.elements[0];
			if(!entry||!ts.isCallExpression(entry)||entry.expression.getText(file)!=="join"||entry.arguments.length!==2)return;
			if(!siblingDirs.has(entry.arguments[0].getText(file)))return;
			dispatchers.set(name,{parameter: init.parameters[0].name.text,target: entry.arguments[1]});
		}
	});
	const commandTarget=node=>{
		for(const value of scriptValues(node,literals))reference(value);
		if(ts.isCallExpression(node)&&node.expression.getText(file)==="join"&&node.arguments.length===2
			&&text(node.arguments[0])==="dirname(fileURLToPath(import.meta.url))")
			for(const value of scriptValues(node.arguments[1],literals))reference("./"+value);
	};
	const launches=[];walk(file,node=>{
		if(ts.isCallExpression(node)&&node.arguments.length)
		{
			const [command,args]=node.arguments;
			if(command.getText(file)==="process.execPath"&&args)walk(args,commandTarget);
			else if(ts.isIdentifier(node.expression)&&node.expression.text==="run")commandTarget(command);
			const dispatcher=ts.isIdentifier(node.expression)&&dispatchers.get(node.expression.text);
			if(dispatcher)
			{
				const bindings=new Map(literals);
				bindings.set(dispatcher.parameter,scriptValues(command,literals));
				for(const value of scriptValues(dispatcher.target,bindings))reference("./"+value);
			}
		}
		if(!ts.isCallExpression(node))return;
		const callee=node.expression;
		const capture=ts.isPropertyAccessExpression(callee)&&callee.name.text==="capture";
		const ref=capture?callee.expression:callee;
		let helper=ts.isIdentifier(ref)?helpersByName.get(ref.text):undefined;
		if(ts.isPropertyAccessExpression(ref)&&ts.isIdentifier(ref.expression)
			&&helperNamespaces.get(ref.expression.text)?.includes(ref.name.text))helper=ref.name.text;
		if(capture)helper=helper==="processBuildRunner"?"processBuildRunner.capture":undefined;
		else if(helper==="processBuildRunner")return;
		const api=helper??apiOf(callee)??promised(callee)??(ts.isIdentifier(callee)?asyncLaunchers.get(callee.text):undefined);
		if(!api)return;
		let owner=node.parent;
		while(owner&&!ts.isFunctionDeclaration(owner)&&!ts.isArrowFunction(owner)&&!ts.isFunctionExpression(owner))owner=owner.parent;
		const name=owner?.name?.text??(owner?.parent&&ts.isVariableDeclaration(owner.parent)?owner.parent.name.getText(file):null),expression=node.getText(file);
		// Keep a shared guard's callers separate from its one underlying
		// spawn. An invocation is not evidence that the application ran.
		const command=node.arguments[0];
		const executable=command&&ts.isStringLiteralLike(command)?command.text:null;
		const site={line: line(node),api,launcher: callee.getText(file),owner: name,sha256: sha256(expression),call: text(node).slice(0,600),executable};
		if(helper==="runCopied"||helper==="processBuildRunner.capture")
			captureCalls.push({...site,stderr: "caller-must-check"});
		else if(helper==="runNativeTool")toolCalls.push({...site,stderr: "tool-policy-review"});
		else if(helper)guardCalls.push({...site,stderr: helper==="runCheckedStockProcess"?"caller-must-check":"require-empty"});
		else launches.push(site);
	});
	return {sha256: sha256(source),references: [...references].sort(),dynamic,launches,guardCalls,toolCalls,captureCalls};
}
/**
 * Include the documented producer, installer and verifier commands in discovery.
 * Read literal script names and the audit suite's fixed test glob. Never evaluate shell fragments.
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
		// Installed acceptance also runs directly through Node's test runner.
		if(file==="process-harness-audit.md")
		{
			for(const match of text.matchAll(/\bnode --test (tests\/(?:helpers\/)?[a-zA-Z0-9_-]+(?:\.test)?\.mjs)\b/gu))
				roots.add(match[1]);
			if(text.includes("tests/stock-*-audit.test.mjs"))
				for(const name of await readdir(join(root,"tests")))
					if(/^stock-.*-audit\.test\.mjs$/u.test(name))roots.add("tests/"+name);
		}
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
	}
	const ordered=Object.entries(files).sort(([a],[b])=>a.localeCompare(b));
	const sites=key=>ordered.flatMap(([path,entry])=>entry[key].map(site=>({path,...site})));
	return {schemaVersion: 1
		, scope: "stock-harness-boundary-discovery-not-acceptance"
		, roots,files: Object.fromEntries(ordered)
		, launches: sites("launches"),guardCalls: sites("guardCalls")
		, toolCalls: sites("toolCalls"),captureCalls: sites("captureCalls")};
}
