/** Execute the same downstream PHP application with a generated descriptor or the Composer autoloader. */
import descriptor from "@lean-bridge-test/recursive-php-wasm";

export async function runInstalled({Host,loading,program,vendor})
{
	if(!["startup","lazy"].includes(loading))throw new Error("Unknown loading mode");
	const lazy=loading==="lazy",api=lazy?descriptor.lazy:descriptor;
	const libraries=[],extension=vendor?api.extensions:api;
	const php=new Host({
		version:"8.4",autoTransaction:false,sharedLibs:lazy?[]:[extension],dynamicLibs:lazy?[extension]:[]
		, locateFile:name=>{if(name.startsWith("php8.4-lb_") || name.startsWith("liblean_bridge_php_wasm_copied_"))libraries.push(name);}
	});
	let stdout="",stderr="";
	php.addEventListener("output",e=>{stdout+=e.detail.join("");});
	php.addEventListener("error",e=>{stderr+=e.detail.join("");});
	await php.binary;
	const dirs=new Set();
	for(const [file,bytes] of vendor??[])
	{
		let path="";
		for(const part of ("vendor/"+file).split("/").slice(0,-1))
		{
			path+="/"+part;
			if(!dirs.has(path)){await php.mkdir(path);dirs.add(path);}
		}
		await php.writeFile("/vendor/"+file,bytes);
	}
	const autoload=vendor?"/vendor/autoload.php":api.autoload;
	if(await php.run("<?php require '"+autoload+"';") || stderr)throw new Error("PHP autoload failed: "+stderr);
	if(libraries.length!==(lazy?0:2))throw new Error("Unexpected libraries at autoload: "+libraries);
	await php.writeFile("/envelope.php",program);
	const status=await php.run("<?php require '/envelope.php';");
	if(status || stderr || new Set(libraries).size!==2 || libraries.length!==2)throw new Error(JSON.stringify({status,stderr,libraries}));
	return stdout;
}
