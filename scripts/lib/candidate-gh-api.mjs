/** @file Preserve GitHub evidence bytes in pipes without changing terminal display settings. */
import { execFileSync } from "node:child_process";

let usage;
/**
 * Raw job logs and ZIPs are captured to a buffer or a file, never printed.
 * New GitHub CLI versions refuse their escape bytes unless explicitly allowed;
 * older versions do not recognize the flag. JSON endpoints need neither.
 *
 * @param path - Repository-relative Actions endpoint.
 * @param help - Optional CLI help for compatibility tests.
 */
export function candidateApiArgs(path,help)
{
	const args=["api","--hostname","github.com"];
	if(/^(?:jobs\/[1-9]\d*\/logs|artifacts\/[1-9]\d*\/zip)$/u.test(path))
	{
		const flags=help ?? (usage ??= execFileSync("gh",["api","--help"],{encoding: "utf8"}));
		if(flags.includes("--allow-escape-sequences")) args.push("--allow-escape-sequences");
	}
	return [...args,"repos/seanmorris/lean-bridge/actions/"+path];
}
