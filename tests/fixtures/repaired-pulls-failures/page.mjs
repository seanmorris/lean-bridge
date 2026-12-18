/** @file Perform the irreversible guest diagnostic in a mounted React application, once per heap. */
import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {exercise} from "./calls.mjs";
globalThis.recordReady.resolve(async()=>{
	const target=globalThis.document.querySelector("main"),root=createRoot(target),commit=Promise.withResolvers();
	const App=()=>{
		const [result,setResult]=useState(null);
		useEffect(()=>{
			try
			{setResult(exercise(true));}
			catch(e)
			{commit.reject(e);}
		},[]);
		useEffect(()=>{if(result)commit.resolve(result);},[result]);
		return React.createElement("output",null,result?result.open+" / "+result.step+" / retired":"waiting");
	};
	try
	{
		root.render(React.createElement(App));const result=await commit.promise;
		if(target.textContent!=="open / pull λ / retired")throw Error("React did not commit the typed failure and terminal outcome");
		return {react: result};
	}
	finally
	{root.unmount();}
});
