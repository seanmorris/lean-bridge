// Public, downstream-only field observations; imported by each installed-package caller.
export const observations: {shape:string; field:string; method:string; valid:number; rejected:boolean; recovered:boolean}[] = [];
export function field(shape:string, name:string, method:string, examples:readonly (()=>boolean)[], malformed:()=>unknown):void {
	if (examples.length < 2 || !examples.every(check => check())) throw Error(shape + ": wrong result for " + name);
	let rejected = false;
	try { malformed(); } catch { rejected = true; }
	if (!rejected) throw Error(shape + ": accepted malformed " + name);
	if (!examples[0]()) throw Error(shape + ": not usable after field rejection");
	observations.push({shape,field:name,method,valid:examples.length,rejected,recovered:true});
}
