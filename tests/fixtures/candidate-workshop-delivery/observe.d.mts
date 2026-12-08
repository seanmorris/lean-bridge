export interface Task<T> extends Promise<T> { cancel(): boolean }
export function observe<T extends {level:number}>(port:{
    input:T; result:T; run(fn:(arg:T)=>T|Promise<T>):Task<T>; read():T;
    wasCallbackError(error:unknown,cause:object):boolean; dispose():Promise<void>;
}):Promise<{turnWhilePending:boolean;reason:string;cancelledSettlements:number;lateInspections:number;recovered:number;completedCancel:boolean}>;
