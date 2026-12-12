import {withHosts} from "@lean-bridge/workshop-host-example";
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {Meter,observe,finish} from "./calls.mjs";
const api=withHosts({Box: Meter});
try {
	const result=await observe(false,b=>{
		const cursor=api.open_cursor(b);
		const asyncCursor: AsyncIterableIterator<Meter>=cursor;
		// @ts-expect-error A pull is asynchronous and cannot be consumed as a synchronous iterator.
		const synchronous: Iterator<Meter>=cursor;
		void asyncCursor;void synchronous;return cursor;
	});
	console.log(JSON.stringify(result));
} finally {
	try {await finish(api);} finally {await closeTaskRuntime();}
}
