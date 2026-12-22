/** @file Load the installed Composer tree in a browser PHP interpreter. */
import { PhpWeb } from "./node_modules/php-wasm/PhpWeb.mjs";
import { api } from "./bundled/consumer.mjs";
import { executePhpWasmCorpus } from "./driver.mjs";

const query = new URL(globalThis.location.href).searchParams;
const mode = query.get("mode");
const mount = async php => {
	const directories = new Set();
	for(const file of await (await fetch("./vendor.json")).json())
	{
		let path = "";
		for(const part of file.split("/").slice(0, -1))
		{
			path += "/" + part;
			if(!directories.has(path)) await php.mkdir(path);
			directories.add(path);
		}
		await php.writeFile("/" + file, new Uint8Array(await (await fetch("./" + file)).arrayBuffer()));
	}
};
try
{
	globalThis.phpCorpus = await executePhpWasmCorpus({
		Php: PhpWeb, api, loading: query.get("loading"), mode, mount
		, request: await (await fetch("./request-composer.json")).text()
		, source: await (await fetch("./" + mode + ".php")).text()
	});
}
catch(error)
{
	globalThis.phpCorpus = { error: error.stack };
}
