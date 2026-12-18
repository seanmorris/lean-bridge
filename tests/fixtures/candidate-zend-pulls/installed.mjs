/** @file Run the installed PHP iterator through a real Zend request and request shutdown. */
import api from "php-wasm-ledger";

/**
 * Execute one installed PHP application and observe its request teardown.
 *
 * @param options - Official PHP host, loading strategy, public PHP client and optional Composer files.
 */
export async function runInstalled(options)
{
	const {Host,loading,program,vendor}=options;
	const lazy = loading === "lazy", locations = [];
	const binding = lazy ? api.lazy : api, extension = vendor ? binding.extensions : binding;
	const locateFile = name=>{if(/^php8\.4-lb_wasm_io_/u.test(name)) locations.push(name);};
	const php = new Host({version: "8.4",autoTransaction: false,sharedLibs: lazy?[]:[extension],dynamicLibs: lazy?[extension]:[],locateFile});
	let stdout = "", stderr = "";
	php.addEventListener("output",e=>{stdout+=e.detail.join("");});
	php.addEventListener("error",e=>{stderr+=e.detail.join("");});
	await php.binary;
	const autoload = vendor ? "/consumer-vendor/autoload.php" : api.autoload;
	if(vendor)
	{
		const dirs = new Set();
		for(const [path,bytes] of vendor)
		{
			let dir = "";
			for(const part of ("consumer-vendor/"+path).split("/").slice(0,-1))
			{
				dir += "/"+part;
				if(!dirs.has(dir))
				{ await php.mkdir(dir); dirs.add(dir); }
			}
			await php.writeFile("/consumer-vendor/"+path,bytes);
		}
	}
	const run = async code => {
		stdout = ""; stderr = "";
		const status = await php.run(code);
		if(status || stderr) throw new Error(JSON.stringify({status,stdout,stderr}));
		return stdout;
	};
	await run("<?php require_once '"+autoload+"';");
	if(locations.length !== (lazy?0:1)) throw new Error("Unexpected extension load at autoload");
	const embedded = "/vendor/lean-bridge/ledger/bootstrap.php";
	if(!program.includes(embedded)) throw new Error("Missing bootstrap");
	await php.writeFile("/application.php",program.replace(embedded,autoload));
	const trace = JSON.parse(await run("<?php require '/application.php';"));
	if(locations.length!==1) throw new Error("Expected one loaded iterator extension");
	trace.beforeShutdown = await run("<?php if (!isset($GLOBALS['atShutdown'])) throw new Exception('no live cursor'); echo (string)\\LeanLedger\\counts();");
	await php.refresh();
	trace.afterShutdown = await run("<?php require_once '"+autoload+"'; if (isset($GLOBALS['atShutdown'])) throw new Exception('old request'); echo (string)\\LeanLedger\\counts();");
	return JSON.stringify(trace);
}
