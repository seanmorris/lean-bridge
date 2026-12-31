"""Deliberately perturb each kind of semantic and measurement record."""
from verify import read, validate_results, summarize

def refuse(check,report):
    try:
        check(report)
    except ValueError:
        return
    raise RuntimeError('changed record was accepted')

for route in ('ordinary','reviewed'):
    prefix='evidence/'+route+'/'
    for key in ('rollbacks','resources','consumed','imports','stores','discarded','posts','traps','native','owners','slots'):
        data=read(prefix+'results.json')
        for run in data['runs']:
            run['results']['views'][key]+=1
        refuse(validate_results,data)
    for key in ('shutdownOwners','rejected'):
        data=read(prefix+'results.json')
        for run in data['runs']:
            run['results']['arena'][key]+=1
        refuse(validate_results,data)
    data=read(prefix+'results.json')
    data['runs'][1]['needed'].reverse()
    refuse(validate_results,data)
    for field in range(3):
        data=read(prefix+'times.json')
        data[4]['rounds'][7][1][field]=-1
        refuse(summarize,data)
    data=read(prefix+'times.json')
    data[0]['posts']-=1
    refuse(summarize,data)
print('Refused 36 changed WIT reports and timing records')
