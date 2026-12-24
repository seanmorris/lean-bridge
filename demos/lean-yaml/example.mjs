/** @file Read an application setting without changing its type. */
import { parse } from "@lean-bridge/yaml";

/**
 * Read the port as a string for an environment variable.
 *
 * @param text YAML settings supplied by the application.
 */
export function readPort(text)
{
	const result = parse(text);
	if("error" in result) throw new Error(result.error);

	const [settings] = result.ok;
	if(result.ok.length !== 1 || settings.kind !== "map")
		throw new Error("Expected one settings document with named fields.");

	const ports = settings.pairs.filter(([key]) => key.kind === "str" && key.s === "port");
	if(ports.length !== 1) throw new Error("Set port exactly once.");
	const [, port] = ports[0];
	if(port.kind !== "str") throw new Error("Quote the port number.");
	return port.s;
}

console.log("Port:", readPort("port: \"8080\"\nretries: 3\n"));
// Port: 8080
