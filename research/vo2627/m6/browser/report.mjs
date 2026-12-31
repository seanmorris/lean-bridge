/** @file Render a portable browser report from the verified observations. */
import { evidence } from "./package.mjs";

const data = ["ordinary", "reviewed"].map(route => ({
	route, reports: evidence(route, "browsers").reports
	, denied: evidence(route, "installed").denied
}));
const embedded = JSON.stringify(data).replaceAll("<", "\\u003c");
console.log(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>Ticket and YAML · Browser results</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#162936;background:#f6f8f8;font:16px/1.55 system-ui,sans-serif}
main{width:min(960px,92%);margin:auto;padding:38px 0 70px}
header{border-top:4px solid #19745c;padding:22px 0 8px}
small,dt{color:#536573;font-size:13px}small{letter-spacing:.07em;font-weight:650}
h1,h2,h3{line-height:1.22;letter-spacing:-.025em}h1{font-size:clamp(32px,5vw,48px);margin:10px 0}h2{font-size:23px;margin-top:32px}
p{max-width:78ch;margin:10px 0 16px}strong{color:#10634e}label{display:grid;gap:4px;color:#425462;font-size:14px}
form,.grid,dl{display:grid;gap:16px;grid-template-columns:repeat(2,minmax(0,1fr))}
form{background:#143544;color:white;padding:20px;border-radius:12px}form label{color:#ebf6f5}
select,input{font:inherit;width:100%;padding:10px;background:white;color:#152a38;border:1px solid #a9bec5;border-radius:6px}
dl{grid-template-columns:repeat(3,minmax(0,1fr));gap:0;border-block:1px solid #cfdadd;margin:24px 0}
dl div{padding:12px 0}dd{margin:0;font-size:29px;font-weight:650;color:#12644b}
article,details{padding:16px 20px;border-radius:10px;border:1px solid #dbe3e6;background:#fff}
h3{margin:4px 0 11px}article p{font-size:15px;margin:6px 0}details{margin:10px 0}
summary{cursor:pointer;font-weight:600}ul{columns:2;column-gap:30px;padding-left:20px;font-size:14px}
li{margin:0 0 7px;break-inside:avoid;overflow-wrap:anywhere}code{font-size:.88em;overflow-wrap:anywhere}
:focus-visible{outline:3px solid #c77d03;outline-offset:3px}footer{font-size:14px;color:#405965;margin-top:26px}
@media(max-width:620px){form,.grid{grid-template-columns:1fr}ul{columns:1}main{padding-top:16px}dt{min-height:44px}dd{font-size:24px}}
</style></head>
<body><main><header>
<small>LEAN BRIDGE &nbsp; / &nbsp; M6 &nbsp; / &nbsp; 30 DECEMBER 2026</small>
<h1>Ticket and YAML browser results</h1>
<p><strong>All six runs passed.</strong> Both authoring routes produced the same results in Chromium, Firefox and WebKit. The tests exercised generated View packages on Linux x86-64, including React cleanup and dedicated worker replacement.</p>
</header>
<form onsubmit="return false">
<label>Authoring route<select id="route"><option>Ordinary exports</option><option>Reviewed interface</option></select></label>
<label>Browser engine<select id="engine"><option>Chromium</option><option>Firefox</option><option>WebKit</option></select></label>
</form>
<noscript>Open this local report with JavaScript enabled to inspect each run.</noscript>
<section aria-live="polite" id="summary"></section>
<h2>What reached the page</h2>
<p>Each React client mounted three times. The tests delayed the middle reply until after cleanup. Only the first and last results appeared.</p>
<div class="grid" id="results"></div>
<h2>Inspect the checks</h2>
<label>Filter by operation<input type="search" id="find" placeholder="Try “stale”, “transfer” or “YAML”"></label>
<div id="lists"></div>
<details><summary>Generated component identities</summary><div id="ids"></div></details>
<footer>Counts above apply to one browser run. Installer refusals apply once per route. Each installation also caught seven invalid TypeScript calls. The raw records are in <code>research/vo2627/m6/browser/evidence/</code> in the replay archive. The 17-profile package review remains separate.</footer>
</main>
<script>
const data = ` + embedded + `;
const byId = id => document.getElementById(id);
const element = (tag,text) => {
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 return node;
};
function show(){
 const route=data[byId("route").selectedIndex], browser=byId("engine");
 const report=route.reports[browser.selectedIndex], o=report.observed;
 const counts=element("dl");
 for(const [name,n] of [["Checks passed",o.checks.length],["Expected rejections",o.rejected.length],["Workers created",report.workers]]){
  const div=element("div");div.append(element("dt",name),element("dd",n));counts.append(div);
 }
 byId("summary").replaceChildren(element("h2",browser.value+" "+report.version+" · "+byId("route").value),counts);
 byId("results").replaceChildren();
 byId("ids").replaceChildren();
 for(const [key,name,id] of [["ticket","Ticket","ticket"],["document","YAML","yaml"]]){
  const panel=element("article"), effect=o.react[key], worker=o.worker[key];
  panel.append(element("h3",name),element("p","Rendered "+effect.commits.join(" → ")),
   element("p","Cancelled request "+effect.cancelled+" · "+effect.cleaned+" cleanups"),
   element("p","Worker replacement returned "+worker.replacement+" after "+worker.original),
   element("p","Remaining leases · "+o[key].leases));
  byId("results").append(panel);
  byId("ids").append(element("p",name),element("code",o.identities[id]));
 }
 const query=byId("find").value.trim().toLowerCase();
 byId("lists").replaceChildren();
 for(const [name,items] of [["Successful checks",o.checks],["Expected rejections",o.rejected],["Installer refusals",route.denied]]){
  const shown=items.filter(item=>item.toLowerCase().includes(query));
  const group=element("details"), list=element("ul");
  group.open=!!query && !!shown.length;
  for(const item of shown)list.append(element("li",item));
  group.append(element("summary",name+" · "+shown.length+" of "+items.length),list);byId("lists").append(group);
 }
}
for(const id of ["route","engine","find"])byId(id).addEventListener("input",show);
show();
</script></body></html>`);
