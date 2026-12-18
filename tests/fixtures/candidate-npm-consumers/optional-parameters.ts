/** A real strict caller: omissions invoke defaults, explicit values do not. */
import * as api from "optional-parameters";

function check(ok: boolean): void { if(!ok) throw Error("Incorrect default or explicit value"); }
let invalid=0;
function refused(f: ()=>unknown): void {
	try { f(); } catch(e) { if(!(e instanceof TypeError)) throw e;invalid++;return; }
	throw Error("Expected a TypeError");
}
check(api.word()===7 && api.word(0xffffffff)===0xffffffff);
check(api.natural()===184467440737095516160n && api.natural(0n)===0n);
check(api.character()==="λ" && api.character("猫")==="猫");
check(api.text()==="Lean\nBridge" && api.text("")==="");
const some=api.present();check(some.tag==="some" && some.value===9);
check(api.present({tag:"none"}).tag==="none" && api.maybe().tag==="none");
const explicit=api.maybe({tag:"some",value:0});check(explicit.tag==="some" && explicit.value===0);
check(api.unitValue()===undefined && api.unitValue(undefined)===undefined);
// @ts-expect-error Host null is not omission.
refused(()=>api.word(null));
// @ts-expect-error Nat must be an exact bigint.
refused(()=>api.natural(11));
// @ts-expect-error The outer Option uses a tagged representation.
refused(()=>api.present(null));
// @ts-expect-error Null is not Unit.
refused(()=>api.unitValue(null));
refused(()=>api.character("ab"));
check(api.word(11)===11);console.log(JSON.stringify({defaults:7,invalid,recovered:11}));
