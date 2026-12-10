/** @file Authenticate original installed SDKs and uploads without buffering the whole artifact. */
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";

/**
 * Hash one original file incrementally.
 *
 * @param path - Local archive, executable or SDK file.
 */
export async function deploymentFileHash(path)
{
	const h=createHash("sha256");for await(const b of createReadStream(path))h.update(b);return h.digest("hex");
}
