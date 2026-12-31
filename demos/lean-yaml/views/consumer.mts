/** @file Strict TypeScript consumer of the separately installed YAML packages. */
import bindings from "@lean-bridge/yaml-views";
import { yamlViews, type YamlView, type OwnedYamlView } from "./api.mjs";
import type { YamlType } from "@lean-bridge/yaml";

const result = yamlViews(bindings).parse("a: 42");
try
{
	const document: YamlView | undefined = result.unwrap().at(0);
	const value = document?.get("a");
	if(document && value)
	{
		const updated: OwnedYamlView = document.withKey("b", value);
		try
		{
			const copy: YamlType = updated.snapshot();
			if(copy.kind !== "map") throw Error("Expected a mapping");
		} finally
		{
			updated.dispose();
		}
	}
} finally
{
	result.dispose();
}
