/** @file Exercise synchronous delivery through the installed Pulls package. */
import * as api from "@example/pulls";
import {exercise as original} from "./original.mjs";

/**
 * Exercise the original lazy, typed-error and cleanup cases, then the UInt32 endpoints in each realm.
 *
 * @param alternate - Request one additional result in the React and worker callers.
 */
export function exercise(alternate)
{
	const baseline=original(api),before=api.counts(),empty=api.sequence(0),wide=api.sequence(0xffffffff);
	if(api.counts()!==before || !empty.next().done) throw Error("Opening the maximum cursor performed work or the empty cursor yielded");
	const n=alternate?2:1,items=[];
	for(let i=0;i<n;i++) items.push(wide.next().value);
	if(!wide.return().done || !wide.return().done || !wide.next().done) throw Error("Early close was not terminal");
	const cost=api.counts()-before;
	if(items.some((value,i)=>value!==i) || cost!==(n+1)*100+2) throw Error("Wrong pull or cleanup count");
	return {baseline,items,cost};
}
