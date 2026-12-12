import {withHosts} from "@lean-bridge/workshop-host-example";
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {Meter,observe} from "./observe.mjs";
const api=withHosts({Box: Meter});
try {
	if(false) {
		// @ts-expect-error The host class is required.
		api.identity({});
		// @ts-expect-error Immediate IO is not a Promise.
		const pending: Promise<Meter>=api.identity(new Meter(0));
	}
	const call=(value: Meter): Meter=>api.identity(value);
	console.log(JSON.stringify(observe(call)));
} finally {await api.dispose();await closeTaskRuntime();}
