/** @file Reconstruct an unchanged hosted caller from the verifier checkout without retaining any CI downloads. */
import {readFile} from "node:fs/promises";

/**
 * The caller must still match the independently pinned hosted source digest before compiling.
 *
 * @param suite - One of the four known callback suites.
 */
export async function checkoutCallbackCaller(suite)
{
	switch(suite)
	{
		case "cpp-callables":return readFile(new URL("../../tests/fixtures/callable-consumers/cpp.cpp",import.meta.url));
		case "cpp-structured-callables":return readFile(new URL("../../tests/fixtures/structured-callable-consumers/cpp.cpp",import.meta.url));
		case "c-callables":return Buffer.from((await import("../../tests/helpers/callable-c-consumer.mjs")).callableCConsumer());
		case "c-structured-callables":return Buffer.from((await import("../../tests/helpers/structured-callable-c-consumer.mjs")).structuredCallableCConsumer());
		default:throw new Error("Unknown callback suite: "+suite);
	}
}
