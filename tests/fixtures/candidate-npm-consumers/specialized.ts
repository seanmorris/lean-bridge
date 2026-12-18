import * as api from "specialized";

if(false) {
	// @ts-expect-error Open polymorphic entry points are not exported.
	api.echo("Nat",1n);
	// @ts-expect-error The concrete call has no type or dictionary argument.
	api.chooseWord("UInt32",false,9);
	// @ts-expect-error TypeScript must distinguish Nat from UInt32.
	api.doubleNat(1);
}
const word: number=api.echoWord(4294967295);
const text: string=api.echoText("λ"),large=2n**200n;
const natural: bigint=api.echoNat(large),sum: bigint=api.doubleNat(large);
const selected: number=api.chooseWord(false,9),explicit: string=api.firstTextWord("left",42);
const open=["echo","choose","first","duplicate"].filter(k=>k in api);
let refused=0;
for(const call of [()=>api.echoWord(-1),()=>api.echoWord(2**32),()=>api.echoText(5 as unknown as string),()=>api.echoNat(-1n)]) {
	try {call();} catch(e) {if(!(e instanceof Error)) throw e;refused++;continue;}
	throw new Error("Invalid specialization input was accepted");
}
console.log(JSON.stringify({open,values:[word,text,String(natural)],selected,explicit,sum:String(sum),refused,recovery:api.chooseWord(true,23)}));
