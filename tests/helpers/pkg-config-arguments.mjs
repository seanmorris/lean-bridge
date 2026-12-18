/** @file Read the installed SDK's compiler arguments without evaluating a shell or rewriting paths. */

/**
 * Preserve the argument boundaries that pkg-config escapes for paths containing spaces.
 *
 * @param run - Fixture's isolated command runner.
 * @param module - Installed pkg-config module name.
 * @param cwd - Consumer working directory.
 * @param env - Environment selecting only the intended SDK.
 */
export async function pkgConfigArguments(run, module, cwd, env)
{
	const {stdout} = await run("/usr/bin/pkg-config", ["--cflags", "--libs", module], cwd, env);
	const parser = "import json,shlex,sys;print(json.dumps(shlex.split(sys.argv[1])))";
	return JSON.parse((await run("/usr/bin/python3", ["-I", "-c", parser, stdout], cwd, env)).stdout);
}
