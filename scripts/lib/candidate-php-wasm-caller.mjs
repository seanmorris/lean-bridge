/** @file Capture the actual PHP and JS programs in the relocated callback consumer, before cleanup. */
import assert from "node:assert/strict";
import { copyFile,mkdir,readFile,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { archiveDigest } from "./candidate-oracle-handoff.mjs";

/**
 * The original handoff is gone at this point. Require its receipt
 * and compare the host entry points to the installed php-wasm npm dependency.
 *
 * @param options - Original fixture invocation (including its explicit browser).
 * @param receipt - Consumer handoff bytes captured immediately before installation.
 * @param result - Original twelve executions and closed deployment inventory.
 * @param folder - First or second producer output directory.
 */
export async function retainWasmCaller(options,receipt,result,folder)
{
	assert.ok(result.unchangedDeployment && result.handoffRemovedBeforeExecution); assert.equal(result.executions.length,12);
	const matched=[];
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const dir=join(folder,route);
		const original=await readFile(join(dir,"handoff/package-set-receipt.json")).catch(e=>{if(e.code!=="ENOENT") throw e;});
		if(original?.equals(receipt)) matched.push(dir);
	}
	assert.equal(matched.length,1);
	const dest=join(matched[0],"caller"),installed=join(options.consumer,"php-wasm");
	await mkdir(dest);
	for(const name of ["strict.php","weak.php","driver.mjs","node.mjs","browser.mjs","entry.mjs","index.html"])
		await copyFile(join(installed,name),join(dest,name));
	assert.equal(sha256(await readFile(join(dest,"driver.mjs"))),result.driverSha256);
	const host=resolve(options.environment.LEAN_BRIDGE_PHP_WASM_HOST??"build/php-wasm-host/node_modules/php-wasm"),entries={};
	for(const name of ["package.json","PhpNode.mjs","PhpWeb.mjs"])
	{
		entries[name]=await archiveDigest(join(host,name)); assert.equal(entries[name],await archiveDigest(join(installed,"node_modules/php-wasm",name)));
	}
	const tools={node: await archiveDigest(process.execPath),browser: await archiveDigest(options.environment.CHROMIUM_PATH),host: entries};
	await writeFile(join(dest,"tools.json"),canonicalJson(tools),{flag: "wx"});
}
