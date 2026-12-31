"""Run after replay with WORK set to its retained install directory."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

here = Path(__file__).resolve().parent
work = Path(os.environ["WORK"]).resolve()
dotnet = os.environ.get("DOTNET","dotnet")
times = []
for route in ("ordinary","reviewed"):
    root = work/route
    folder = root/"warm"
    folder.mkdir(exist_ok=True)
    shutil.copy(here/"caller/Caller.csproj",folder/"Warm.csproj")
    shutil.copy(here/"Warm.cs",folder)
    shutil.copy(root/"caller/nuget.config",folder)
    env = dict(os.environ, DOTNET_CLI_HOME=str(root/"home"), NUGET_PACKAGES=str(root/"warm-cache"),
               DOTNET_CLI_TELEMETRY_OPTOUT="1", MSBUILDDISABLENODEREUSE="1", DOTNET_NOLOGO="1")
    subprocess.run([dotnet,"build","-c","Release","-v","q","--disable-build-servers"],cwd=folder,env=env,check=True)
    output = folder/"bin/Release/net8.0"
    assembly = hashlib.sha256((output/"VoGraph.dll").read_bytes()).hexdigest()
    if assembly != json.loads((here/"evidence"/(route+"-dotnet.json")).read_text())["assembly"]:
        raise ValueError("unexpected NuGet assembly")
    for order in ("copies,views","views,copies"):
        row = subprocess.check_output([dotnet,output/"Warm.dll",work/("sdk-"+route)/"package",order],
                                      text=True,env=env)
        first,warm = map(int,row.split())
        times.append([route,"dotnet",order.split(",")[0],first,warm])
(work/"timing.json").write_text(json.dumps(times,indent=2)+"\n")
