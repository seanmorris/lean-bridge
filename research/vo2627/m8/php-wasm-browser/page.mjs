/**
 * The half of the Chromium harness that runs inside the page. It starts one
 * PHP-Wasm instance through PhpWeb with the package's modules registered.
 * The other half, in Node, then runs PHP in it and refreshes it.
 *
 * Everything comes from the page's own origin: the php-wasm package under
 * /php-wasm, the package's four modules under /lib, and the headers, the
 * client and the callers under /files. The Node half answers those requests
 * from disk.
 *
 * @file
 */
import { PhpWeb } from "/php-wasm/PhpWeb.mjs";

const origin = globalThis.location.origin;
const requested = [];
let php = null, stdout = "", escape = null;

const describe = error => error instanceof Error ? `${error.name}: ${error.message}` : `${error?.name ?? typeof error}: ${error?.message ?? ""}`;
const pause = milliseconds => new Promise(accept => {
	globalThis.setTimeout(accept, milliseconds);
});
// PHP-Wasm resumes a suspended dl() from a callback of its own. An error
// there reaches no promise of ours, only the window. While a run waits,
// these hand such an error to it.
globalThis.addEventListener("error", event => {
	if(!escape) return;
	event.preventDefault();
	escape(event.error ?? new Error(event.message));
});
globalThis.addEventListener("unhandledrejection", event => {
	if(!escape) return;
	event.preventDefault();
	escape(event.reason);
});

/**
 * Start the instance.
 *
 * @param spec - What to register.
 * @param spec.runtime - File name of the Lean runtime module.
 * @param spec.startup - Roles that php.ini names, in order.
 * @param spec.lazy - Roles registered for dl().
 * @param spec.files - Paths under /files to place under /vo.
 */
globalThis.voStart = async ({ runtime, startup, lazy, files }) => {
	const lib = (name, ini) => ({ name, url: `${origin}/lib/${name}`, ini });
	const extension = role => `php8.4-vo_${role}.so`;
	php = new PhpWeb({
		version: "8.4"
		, ini: "memory_limit=512M"
		, sharedLibs: [lib(runtime, false), lib("libvo_graph.so", false), ...startup.map(role => lib(extension(role), true))]
		, dynamicLibs: lazy.map(role => lib(extension(role), false))
		, files: files.map(path => {
			const cut = path.lastIndexOf("/") + 1;
			return { parent: `/vo/${path.slice(0, cut)}`, name: path.slice(cut), url: `${origin}/files/${path}` };
		})
		, locateFile: name => {
			if(name.endsWith(".so") && name !== "libxml2.so") requested.push(name);
		}
	});
	php.addEventListener("output", event => {
		for(const part of event.detail) stdout += part;
	});
	await php.binary;
	return true;
};

/**
 * Run PHP code and return what it printed and how the run ended.
 *
 * A failing run can announce itself twice: its own promise rejects, and
 * PhpWeb awaits the same run under its lock, where the rejection is handled
 * by nobody and reaches the window as an event. Which comes first is a
 * matter of timing. So the run's own promise decides. After an error event
 * it gets two seconds to settle, and `returned` says whether it did.
 *
 * @param code - PHP source, with its opening tag.
 */
globalThis.voRun = async code => {
	stdout = "";
	let outside = null;
	const arrived = new Promise(accept => {
		escape = error => {
			outside ??= describe(error);
			accept();
		};
	});
	const run = php.run(code).then(exit => ({ exit, crash: null }), error => ({ exit: null, crash: describe(error) }));
	const afterEvent = arrived.then(() => Promise.race([run, pause(2000).then(() => null)]));
	const settled = await Promise.race([run, afterEvent]);
	escape = null;
	const result = settled ?? { exit: null, crash: outside };
	return { ...result, returned: settled !== null, stdout, requested: [...requested] };
};

/**
 * Refresh the instance. Returns null, or a description of what was thrown.
 */
globalThis.voRefresh = async () => {
	try
	{
		await php.refresh();
		return null;
	}
	catch(error)
	{ return describe(error); }
};
