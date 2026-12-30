"""Admit the engine and WIT overlay beside an independently approved native SDK."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from native.control import admit, archive, digest, install, inventory, read, require, write

def run(root, *args):
    return sp.check_output(args, cwd=root, text=True, timeout=180)

def tools():
    return {name:digest(Path(shutil.which(name))) for name in ('cc','ld','readelf','nm')}

def exercise(root, route, measurement):
    for file in ('arena.c','view-client.h','client.h','counts.h','timing.c'):
        shutil.copyfile(HERE/file,root/file)
    run(root,sys.executable,str(HERE/'callers.py'),str(root))
    names = ('copies','dictionaries','views','arena')
    for name in (*names,'timing'):
        run(root,'cc','-std=c11','-Wall','-Wextra','-Werror','-O1','-Iwit/include','-Ipackage/include',
            '-Iengine/include','-c',name+'.c')
    reports=[]
    for order in (['copies','views'],['views','copies']):
        observed={}
        for name in (*names,'timing'):
            run(root,'cc',name+'.o','-pthread','-Lwit/lib','-Lengine/lib','-Lpackage/lib',
                '-Wl,--no-as-needed,-rpath,$ORIGIN/wit/lib:$ORIGIN/engine/lib:$ORIGIN/package/lib',
                *['-lvo_'+d for d in order],'-lprobe_wit','-lwasmtime','-o',name)
            # The two native DSOs are preloaded to vary resolution order.
            # No consumer may call a graph operation or a native View directly.
            symbols = run(root,'nm','-u',name)
            require(not re.search(r'\b(?:vo_\w+|probe_\w+_graph)\b',symbols),symbols)
            require('probe_wasmtime_open' in symbols,name)
            needed=re.findall(r'Shared library: \[libvo_(\w+)\.so\]',run(root,'readelf','-d',name))
            require(needed==order,needed)
            deps=run(root,'ldd','./'+name)
            for directory, libs in [('package',['vo_views','vo_copies','vo_graph','leanshared']),
                                    ('wit',['probe_wit']),('engine',['wasmtime'])]:
                for lib in libs:
                    path='lib'+lib+'.so'
                    paths=[line.split('=>')[1].split()[0] for line in deps.splitlines() if line.strip().startswith(path+' ')]
                    require(len(paths)==1 and Path(paths[0]).resolve()==root/directory/'lib'/path,(path,paths))
            if name=='timing':
                if measurement is not None:
                    for seed in range(len(reports),9,2):
                        measurement[seed]={'order':order, **json.loads(run(root,'./timing',str(seed)))}
                continue
            observed[name]=json.loads(run(root,'./'+name))
        reports.append({'needed':order,'results':observed})
        print(route,order,[v['checks'] for v in observed.values()],flush=True)
    require(reports[0]['results']==reports[1]['results'],'load orders')
    return reports

def confirm(release, route, sdk):
    require(release['route']==route and release['native']==digest(sdk),'route')
    require(release['wasmtime']=='42.0.1' and release['tools']==tools(),'toolchain')

def replay(mode, route, source, native, root):
    sdk=HERE.parent/'native/evidence'/route/'release.json'
    require((native/'release.json').read_bytes()==sdk.read_bytes(),'native record')
    target=HERE/'evidence'/route
    wit=source/'wit.tgz'
    engine=source.parent/'engine.tgz'
    saved=target/'release.json'
    if mode!='record':
        release=read(saved)
        confirm(release,route,sdk)
        require((source/'release.json').read_bytes()==saved.read_bytes(),'WIT record')
        archive(wit,release['wit'])
        archive(engine,release['engine'])
    install(route,native,root)
    for item in (engine,wit):
        run(root,'tar','--no-same-owner','-xzf',str(item))
    component=root/'wit/component'
    if mode=='record':
        target.mkdir(exist_ok=True,parents=True)
        release={'route':route,'native':digest(sdk),'wit':digest(wit),'engine':digest(engine),
                 'files':inventory(root/'wit'),'distribution':inventory(root/'engine'),
                 'wasmtime':'42.0.1','wasmTools':'1.245.1','tools':tools()}
        write(saved,release)
        write(source/'release.json',release)
    confirm(release,route,sdk)
    admit(root/'wit',release['files'])
    admit(root/'engine',release['distribution'])
    model=read(component/'model.json')
    require(model['route']==route and model['sourcePlan']==digest(component/'route.json'),'generated source')
    require(read(component/'route.json')['plan']['generator']['id']=='wit-wasi','generator')
    require(model['binary']==digest(component/'probe.wasm'),'component')
    require(model['dictionary']==read(root/'package/metadata/dictionary.json'),'dictionary')
    require(model['methods']==read(root/'package/metadata/component.json')['methods'],'methods')
    require((component/'probe.wasm').read_bytes() in (root/'wit/lib/libprobe_wit.so').read_bytes(),'embedded component')
    rejected=[]
    def refuse(name, check):
        try:
            check()
        except ValueError:
            rejected.append(name)
            return
        raise RuntimeError('accepted '+name)
    refuse('route',lambda: confirm(release,'reviewed' if route=='ordinary' else 'ordinary',sdk))
    refuse('wrong archive',lambda: archive(wit,release['engine']))
    refuse('wrong engine',lambda: archive(engine,release['wit']))
    for folder,items in [('wit',release['files']),('engine',release['distribution'])]:
        for item in items:
            if folder=='engine' and item not in ('lib/libwasmtime.so','include/wasmtime.h'): continue
            path=root/folder/item
            original=path.stat().st_size
            try:
                with path.open('ab') as f: f.write(b'!')
                refuse(folder+'/'+item,lambda:admit(root/folder,items))
            finally:
                os.truncate(path,original)
        admit(root/folder,items)
    measurement={} if mode in ('measure','record') else None
    results=exercise(root,route,measurement)
    report={'route':route,'release':digest(saved),'refusals':rejected,'runs':results}
    write(root/'results.json',report)
    if mode=='record': write(target/'results.json',report)
    require(read(target/'results.json')==report,'recorded results')
    if measurement is not None:
        samples=[measurement[i] for i in range(9)]
        write(root/'times.json',samples)
        if mode=='record': write(target/'times.json',samples)

if __name__=='__main__':
    mode,route,source,native,root=sys.argv[1:]
    require(mode in ('install','measure','record') and route in ('ordinary','reviewed'),'mode')
    replay(mode,route,Path(source).resolve(),Path(native).resolve(),Path(root).resolve())
