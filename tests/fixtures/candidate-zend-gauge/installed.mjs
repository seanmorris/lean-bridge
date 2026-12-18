/** @file Ordinary PHP 8.4 host application, used unchanged in Node and Chromium. */

/**
 * Run the installed record application with the selected PHP autoloader.
 *
 * @param Host - PHP interpreter constructor for this environment.
 * @param mode - Embedded or Composer loading.
 * @param program - Application PHP source.
 * @param files - Installed relative paths for Composer.
 * @param bytes - Read the original installed bytes at a relative path.
 */
export async function exercise(Host,mode,program,files,bytes)
{
	const descriptors=await Promise.all([import("@example/php-workshop"),import("@example/php-sidekick")].map(async p=>(await p).default));
	const php=new Host({version: "8.4",autoTransaction: false,sharedLibs: descriptors.map(d=>mode==="composer"?d.extensions:d)});
	let stdout="",stderr="";
	php.addEventListener("output",e=>{stdout+=e.detail.join("");});
	php.addEventListener("error",e=>{stderr+=e.detail.join("");});
	await php.binary;
	const dirs=new Set();
	if(mode==="composer")for(const file of files)
	{
		const parts=file.split("/");parts.pop();let path="";
		for(const part of parts)
		{path+="/"+part;if(!dirs.has(path))
		{await php.mkdir(path);dirs.add(path);}}
		await php.writeFile("/"+file,await bytes(file));
	}
	await php.writeFile("/gauge.php",program);
	const entries=[...mode==="composer"?["/vendor/autoload.php"]:descriptors.map(d=>d.autoload),"/gauge.php"];
	const code=await php.run("<?php "+entries.map(p=>"require '"+p+"';").join(" "));
	return {code,stdout,stderr};
}
