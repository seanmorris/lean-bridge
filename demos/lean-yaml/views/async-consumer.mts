/** @file Browser consumer combining a worker View and a detached snapshot. */
import { connectYamlViews, type AsyncYamlView } from "./async.mjs";

const { Worker, document } = globalThis;
const api = connectYamlViews(new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" }));
try
{
	const stream = await api.parse("jobs: [lint, test]\ncount: 9007199254740993\n");
	const doc: AsyncYamlView | undefined = await stream.at(0);
	const count = await doc?.get("count");
	const jobs = await doc?.get("jobs");
	if(!count || !jobs) throw new Error("Expected two entries");
	const edited = await jobs.withIndex(1, count);
	try
	{
		await stream.dispose();
		const item = await edited.at(1);
		const value = await item?.snapshot();
		if(value?.kind !== "int" || value.n !== 9007199254740993n) throw new Error("Lost integer precision");
		document.body.dataset.value = String(value.n);
	}
	finally
	{
		await edited.dispose();
	}
}
finally
{
	await api.close();
}
