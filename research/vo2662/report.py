"""Render the self-contained reading copy using markdown-it-py 4.3.0."""
import html
import json
import re
from pathlib import Path
from markdown_it import MarkdownIt

base = Path(__file__).resolve().parent
md = MarkdownIt("commonmark", {"html": False}).enable("table")
chapters = {"README.md": "Summary", "decision.md": "Decision", "measurements.md": "Experiments",
            "dependencies.md": "17 profiles", "migration.md": "Migration", "reproduce.md": "Replay"}
def anchor(name):
    return re.sub(r"[^a-zA-Z0-9-]", "-", name.rstrip("/"))

def relative_link(match):
    target = match.group(1)
    assert (base / target).exists(), target
    return 'href="#' + anchor(target) + '"'

def chart():
    observations = json.loads((base / 'evidence/views.json').read_text())["selection"]["results"]
    labels = {"copy": "Copy result", "leaves": "Snapshot each leaf", "array": "Snapshot array"}
    chart = ['<figure><figcaption>Reading a fresh 128-item YAML document</figcaption>',
             '<p>Median milliseconds per parse and selection, including disposal for Views. Shorter bars are faster.</p>']
    for count in (1, 128):
        title = "One selected item" if count == 1 else "All 128 items"
        chart.append('<h3>' + title + '</h3>')
        for row in observations:
            if row["count"] == count:
                mode = row["mode"]
                value = row["medianMs"]
                chart.append(f'<div class="row"><span>{labels[mode]}</span><div class="track">'
                             f'<div class="{mode}" style="width:{100*value/15:.3f}%"></div></div>'
                             f'<b>{value:.2f} ms</b></div>')
    return ''.join(chart) + '<p><a href="#measurements-md">See all four workloads and methods</a></p></figure>'

print("""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recursive generics and portable type identity · VO #2662</title>
<style>
*{box-sizing:border-box} html{scroll-padding-top:5rem}body{margin:0;color:#183248;background:#f5f6f5;
font:17px/1.62 system-ui,sans-serif} header{background:#112e41;color:#fff;position:sticky;top:0;z-index:2}
nav{max-width:1140px;margin:auto;padding:16px 3%;display:flex;gap:1.4em;align-items:center;
overflow:auto;white-space:nowrap;font-size:.89em} nav a{color:#effeff;text-decoration:none}
a{color:#02685f;text-decoration-thickness:1px;text-underline-offset:3px}
a:hover{text-decoration:underline;text-decoration-thickness:2px}
nav b{color:#91e6d8;margin-right:auto;letter-spacing:.03em}main{max-width:1140px;margin:auto;background:white}
section{padding:3em 5% 2em;border-bottom:1px solid #bccdd4}h1,h2,h3{line-height:1.22;text-wrap:balance}
h1{font:700 2.25em/1.14 Georgia,serif;letter-spacing:-.03em;margin:0 0 .6em}
h2{font-size:1.48em;margin:1.65em 0 .58em}h3{font-size:1.12em;margin:1.3em 0 .4em}
#README-md h1{font-size:clamp(2.45rem,5vw,3.7rem);max-width:23ch}
#README-md>p:first-of-type{font-size:.88em;letter-spacing:.012em;color:#18746f}
p,li{max-width:87ch}li{margin-bottom:.65em;padding-left:.25em}
code,pre{font: .9em/1.5 ui-monospace,monospace;background:#edf3f4;border-radius:3px;overflow-wrap:anywhere}
code{padding:.08em .2em}pre{padding:1em;overflow:auto;max-height:65vh}
pre code{padding:0;font-size:1em}.scroll{overflow-x:auto;margin:1.4em 0}
table{border-collapse:collapse;font-size:.9em;line-height:1.47;min-width:670px;width:100%;
font-variant-numeric:tabular-nums}th,td{text-align:left;padding:.76em .85em;vertical-align:top;
border-bottom:1px solid #ccdddf}th{background:#21475b;color:white}tbody tr:nth-child(even){background:#f1f6f7}
td:first-child{font-weight:600;min-width:7.5em}td:first-child code{font-weight:600}
summary{cursor:pointer;margin:.3em 0;font: .91em/1.6 ui-monospace,monospace;overflow-wrap:anywhere}
details:target{background:#f1f8f8}details:target summary{font-weight:700;color:#036458}
figure{margin:2em 0;padding:1.5em;border:1px solid #c3d5d6;border-radius:8px;max-width:850px}
figcaption{font-weight:bold;font-size:1.15em}figure p{font-size:.88em;margin:.4em 0}
.row{display:grid;grid-template-columns:10em 1fr 5em;gap:1em;align-items:center;font-size:.93em;padding:.23em 0}
.row b{text-align:right;font-variant-numeric:tabular-nums}.track{background:#edf2f2}
.track>div{height:1.03em}.copy{background:#275b8a}.leaves{background:#08796b}.array{background:#a46322}
@media(max-width:700px){body{font-size:15px}section{padding:2.4em 5%}figure{padding:1em}
.row{grid-template-columns:7em 1fr 4.6em;gap:.4em;font-size:.88em}nav{padding:1em}h1{font-size:2em}}
@media print{header,details{display:none}body{font-size:10pt;background:white}section{break-before:page;padding:0}
section:first-child{break-before:auto}tr,figure{break-inside:avoid}h2,h3{break-after:avoid}
table{min-width:0;font-size:8pt}*{print-color-adjust:exact}pre{white-space:pre-wrap;max-height:none}}
</style><header><nav><b>Lean Bridge &nbsp; / &nbsp; #2662</b>""")
for name, label in chapters.items():
    print(f'<a href="#{anchor(name)}">{label}</a>')
print('<a href="#evidence">Evidence</a></nav></header><main>')
for name in chapters:
    body = md.render((base / name).read_text())
    body = re.sub(r'href="([^"]+)"', relative_link, body)
    body = body.replace('<table>', '<div class="scroll"><table>').replace('</table>', '</table></div>')
    if name == 'README.md':
        body = body.replace('<h2>Where to inspect', chart() + '<h2>Where to inspect')
    print(f'<section id="{anchor(name)}">{body}</section>')
print('<section id="evidence"><h1>Evidence and fixtures</h1>'
      '<p>Open any item to inspect it. Use the companion archive for executable files and byte-exact checksums.</p>')
names = (base / "SHA256SUMS").read_text().splitlines()
for name in ["SHA256SUMS"] + [s.split("  ./", 1)[1] for s in names]:
    if name in chapters:
        continue
    source = (base / name).read_text()
    print(f'<details id="{anchor(name)}"><summary>{html.escape(name)}</summary>'
          f'<pre>{html.escape(source)}</pre></details>')
print("""</section></main><script>
function showFile(){
 const target=document.getElementById(location.hash.slice(1))
 if(target?.tagName==='DETAILS'){target.open=true;target.scrollIntoView()}
}
window.addEventListener('hashchange',showFile)
showFile()
</script></html>""")
