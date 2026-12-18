/** @file Run a regular PHP client on the application's installed upstream PHP interpreter. */
import component from "@example/tariff-quotes";

/**
 * Mount the app's chosen autoloader and return the PHP client's output.
 *
 * @param options - Host and application settings.
 * @param options.Host - The installed PHP interpreter class.
 * @param options.program - Downstream PHP source.
 * @param options.loading - Startup or lazy extension loading.
 * @param options.vendor - Composer files when the application uses its own autoloader.
 */
export async function runInstalled({Host,program,loading,vendor})
{
	if(!["startup","lazy"].includes(loading))throw new Error("Unexpected PHP loading mode");
	const lazy=loading==="lazy",descriptor=lazy?component.lazy:component;
	const extension=vendor?descriptor.extensions:descriptor;
	const php=new Host({version: "8.4",autoTransaction: false,sharedLibs: lazy?[]:[extension],dynamicLibs: lazy?[extension]:[]});
	let stdout="",stderr="";
	php.addEventListener("output",e=>{stdout+=e.detail.join("");});
	php.addEventListener("error",e=>{stderr+=e.detail.join("");});
	await php.binary;
	const directories=new Set();
	for(const [file,bytes] of vendor??[])
	{
		let dir="";
		for(const part of ("vendor/"+file).split("/").slice(0,-1))
		{
			dir+="/"+part;
			if(!directories.has(dir))
			{await php.mkdir(dir);directories.add(dir);}
		}
		await php.writeFile("/vendor/"+file,bytes);
	}
	const autoload=vendor?"/vendor/autoload.php":descriptor.autoload;
	await php.writeFile("/consumer.php",program);
	const status=await php.run("<?php require '"+autoload+"'; require '/consumer.php';");
	if(status || stderr)throw new Error(JSON.stringify({status,stderr,stdout}));
	return stdout;
}
