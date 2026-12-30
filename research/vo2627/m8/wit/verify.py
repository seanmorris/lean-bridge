"""Verify source plans, four callers, store accounting and timing observations."""
import hashlib
import json
from pathlib import Path
from statistics import median
import sys

HERE=Path(__file__).resolve().parent
def read(path):
    return json.loads((HERE/path).read_text())

def sha(path):
    return hashlib.sha256((HERE/path).read_bytes()).hexdigest()

def check(value,detail):
    if not value:
        raise ValueError(detail)

ORDERS=[['copies','views'],['views','copies']]
EXPECTED={'copies':(701,80,172,6),'dictionaries':(203,13,19,8),
          'views':(2897,333,1285,297),'arena':(104,13,4,1)}

def validate_results(report):
    check(len(report['refusals'])==len(set(report['refusals']))==14,'inventory controls')
    check([r['needed'] for r in report['runs']]==ORDERS,'load order')
    first,second=[r['results'] for r in report['runs']]
    check(first==second and first.keys()==EXPECTED.keys(),'callers')
    for name,value in first.items():
        check(value['suite']==name and tuple(value[k] for k in ('checks','rejected','posts','traps'))==EXPECTED[name],name)
        check(value['stores']==value['discarded']==value['posts']+value['traps'],name+' store accounting')
        if name=='arena':
            check(value['shutdownOwners']==1,'shutdown')
        else:
            check(all(value[k]==0 for k in ('native','slots','owners')),'leaked state')
    live=first['views']
    check(live['imports']==live['stores'] and live['rollbacks']==1,'live coverage')
    check((live['resources'],live['consumed'])==(420,409),'resource counts')
    return first

def summarize(samples):
    check(len(samples)==9,'process count')
    rows=[]
    for seed,sample in enumerate(samples):
        check(sample['order']==ORDERS[seed%2] and sample['posts']==4743,'timing post-return count')
        check(len(sample['rounds'])==9,'timing blocks')
        cases=[[] for _ in range(6)]
        for block,values in enumerate(sample['rounds']):
            check(len(values)==6,'cases')
            for step,(mode,ns,total) in enumerate(values):
                check(mode==(block+3+step+seed)%6 and total==(64 if mode<3 else 8256),'workload')
                check(type(ns) is int and ns>0,'elapsed')
                cases[mode].append(ns)
        setup=[sample[k] for k in ('open','firstCopy','root','dispose')]
        check(all(type(n) is int and n>0 for n in setup),'setup')
        rows.append(setup+[median(v) for v in cases])
    return rows

def table(data):
    print('| Route | Open session | First copy | Create root | Dispose session |')
    print('|---|---:|---:|---:|---:|')
    for route,rows in data.items():
        print('| '+route+' | '+' | '.join(f'{median(c)/1000:,.1f}' for c in list(zip(*rows))[:4])+' |')
    print()
    print('| Route | Read | Copy | Fresh View or whole snapshot | Child reads on existing root | Fastest in nine processes |')
    print('|---|---|---:|---:|---:|---:|')
    for route,rows in data.items():
        for label,indices in [('One leaf',[4,5,6]),('All leaves',[7,8,9])]:
            values=[[row[i] for i in indices] for row in rows]
            wins=[row.index(min(row)) for row in values]
            print('| '+route+' | '+label+' | '+' | '.join(f'{median(c)/1000:,.1f}' for c in zip(*values))+
                  ' | '+' / '.join(str(wins.count(i)) for i in range(3))+' |')

def main():
    measurements={}
    plans=read('../../m3/evidence/receipts.json')
    baseline=None
    for route in ('ordinary','reviewed'):
        folder=Path('evidence')/route
        release=read(folder/'release.json')
        report=read(folder/'results.json')
        check(release['route']==route==report['route'],'authoring route')
        check(release['native']==sha('../native/evidence/'+route+'/release.json'),'native SDK')
        check(release['wasmtime']=='42.0.1' and release['wasmTools']=='1.245.1','tool versions')
        check(len(release['files'])==9 and len(release['distribution'])==80,'inventory')
        plan=next(r[route] for r in plans if r['selection']=='default' and r[route]['plan']['generator']['id']=='wit-wasi')
        encoded=json.dumps(plan,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
        check(release['files']['component/route.json']==hashlib.sha256(encoded).hexdigest(),'WIT source plan')
        check(report['release']==sha(folder/'release.json'),'release receipt')
        same=[validate_results(report),release['engine'],release['distribution'],release['tools'],
              *[release['files']['component/probe.'+ext] for ext in ('wasm','wat','wit')]]
        if baseline:
            check(same==baseline,'route mismatch')
            check(release['wit']!=read('evidence/ordinary/release.json')['wit'],'identical overlays')
        baseline=same
        measurements[route]=summarize(read(folder/'times.json'))
    if sys.argv[1:]==['--table']:
        table(measurements)
    else:
        print('Verified two WIT routes, two library orders, four callers and 18 timing runs')

if __name__=='__main__':
    main()
