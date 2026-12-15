/** @file Observe the original PHP-Wasm install and browser request inventory without replacing either consumer. */
import assert from "node:assert/strict";
import {mkdir,readFile,symlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const suite="php-wasm-recursive-callable-packages",accept="php-wasm-recursive-callable-packages.mjs",installer="php-wasm-graph-packages.mjs",hosts="php-wasm-recursive-callable-hosts.mjs";
/**
 * Prepare the recursive PHP-Wasm client in an isolated test directory.
 *
 * @param cwd - Working directory of the source checkout.
 * @param scratch - Temporary workspace for the replay.
 * @param folder - Working directory for the trial.
 * @param repair - Select the repaired product instead of the original control.
 */
export async function stageZendRecursiveTest(cwd,scratch,folder,repair=false)
{
	const tests=join(scratch,"tests"),helpers=join(tests,"helpers"),source=join(cwd,"tests/helpers");
	await mkdir(helpers,{recursive: true});await symlink(join(cwd,"src"),join(scratch,"src"),"dir");
	const test=join(tests,suite+".test.mjs"),bytes=await readFile(join(cwd,"tests",suite+".test.mjs"));
	const body=await readFile(join(source,accept));await writeFile(test,bytes,{flag: "wx"});
	const observed=repair?(await import("./repaired-zend-recursive-builds.mjs")).observedZendRecursiveFixture(body):body;
	await writeFile(join(helpers,accept),observed,{flag: "wx"});
	const links=[...bytes.toString().matchAll(/from ["']\.\/helpers\/([a-z0-9-]+\.mjs)["']/gu),...body.toString().matchAll(/from ["']\.\/([a-z0-9-]+\.mjs)["']/gu)].map(m=>m[1]);
	for(const f of [accept,installer,hosts])assert.equal(links.filter(k=>k===f).length,1);
	for(const f of new Set(links.filter(k=>![accept,installer,hosts].includes(k))))await symlink(join(source,f),join(helpers,f));
	const uri=p=>JSON.stringify(pathToFileURL(p).href),root=JSON.stringify(folder);
	await writeFile(join(helpers,installer),[
		"import {installPhpWasmGraphPackages as install} from "+uri(join(source,installer))+";"
		, "import {retainPackageSetEvidence as retain} from "+uri(join(source,"package-set.mjs"))+";"
		, "import {observeJvmHandoff} from "+JSON.stringify(new URL("./candidate-handoff-observer.mjs",import.meta.url).href)+";"
		, "import {resolve} from 'node:path';"
		, "export async function installPhpWasmGraphPackages(options){const release=resolve(options.release.output,'../..');await observeJvmHandoff(release,release,"+root+",retain,'php-wasm');return install(options);}"
		, ""
	].join("\n"),{flag: "wx"});
	await writeFile(join(helpers,hosts),[
		"import {checkPhpWasmRecursiveHosts as run} from "+uri(join(source,hosts))+";"
		, "import {phpWasmInventory} from "+uri(join(source,"type-corpus-php-wasm-install.mjs"))+";"
		, "import {canonicalJson} from "+uri(join(cwd,"src/capsule/node.mjs"))+";"
		, "import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';import {join} from 'node:path';"
		, "export async function checkPhpWasmRecursiveHosts(options){const report=await run(options);const route=options.request.path;assert.ok(['ordinary','reviewed'].includes(route));await writeFile(join("+root+",route==='ordinary'?'ordinary-source':'reviewed-ir','deployment.json'),canonicalJson(await phpWasmInventory(options.deployment)),{flag:'wx'});return report;}"
		, ""
	].join("\n"),{flag: "wx"});
	return test;
}
