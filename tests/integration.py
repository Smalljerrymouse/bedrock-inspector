from pathlib import Path
import json, subprocess
import fixtures

def scan(filename, status):
    result = subprocess.run(['node','cli.js','--json',str(Path('tests/generated')/filename)],capture_output=True)
    assert result.returncode == status, result.stderr
    return json.loads(result.stdout)

assert scan('clean.mcpack',0)['total']==0
assert scan('folder',0)['total']==0
assert sorted(x['code'] for x in scan('tea.mcaddon',0)['issues'])==['CASE','DUP','REF']
for name in ['broken.zip','unsafe.zip']:
    assert 'READ' in [x['code'] for x in scan(name,1)['issues']]
r=scan('review.mcaddon',1)
assert r['version']=='0.6.1'
assert sorted(i['code'] for i in r['issues'])==['DEP_VERSION','DUP','EMPTY_IMAGE','JSON_KEY','LANG_KEYS','RECIPE']
assert r['coverage']['compared']==2 and r['coverage']['scripts']==1
assert r['coverage']['relaxed']==1 and r['coverage']['relaxedFiles'][0].endswith('config.json')
assert {x['topic'] for x in r['issues']}=={'files','packs','recipes','assets'}
assert r['counts']==dict(error=2,warn=2,note=2)
assert r['packs'][0]['dependencies'][0]['actual']=='1.0.0'
plain=subprocess.run(['node','cli.js','tests/generated/review.mcaddon'],capture_output=True)
assert plain.returncode==1 and '脚本' in plain.stdout.decode() and '0.6.1' in plain.stdout.decode()

args=['node','cli.js','tests/generated/checkup.mcaddon','tests/generated/world_behavior_packs.json','tests/generated/world_resource_packs.json']
check=subprocess.run([*args,'--json'],capture_output=True)
assert check.returncode==1,check.stderr
review=json.loads(check.stdout)
assert sorted(x['code'] for x in review['issues'])==['DUP','DUP','EXTERNAL','SCRIPT_ENTRY','WORLD_VERSION']
assert review['counts']==dict(error=1,warn=3,note=1)
assert [x['status'] for w in review['worldLists'] for x in w['entries']]==['mismatch','matched','matched','matched']
assert review['coverage']['scriptEntries']==1 and review['coverage']['materials']==2
assert not review['coverage']['unassigned']
assert len(scan('world_resource_packs.json',1)['worldLists'])==1
plain=subprocess.run(args,capture_output=True)
assert plain.returncode==1 and '世界清单' in plain.stdout.decode() and '脚本入口' in plain.stdout.decode()
assert subprocess.run(['node','cli.js','tests/generated/unrelated.json'],capture_output=True).returncode==2
print('PASS 9 CLI scenarios, nested packs, world lists, JSON, plain output and exit codes 0/1/2')
def command(*args,status=0):
    result=subprocess.run(['node','cli.js',*args],capture_output=True)
    assert result.returncode==status,(args,result.stderr)
    return result.stdout.decode()

old,new=['tests/generated/'+f+'.mcaddon' for f in ('prior','next')]
p=json.loads(command('--json','--preview','2',old))
assert p['kind']=='preview' and p['disabled']==[2]
assert len(p['changes']['added'])==2 and p['changes']['lost'][0]['id']=='tea:bowl'
assert p['before']['total']==0 and p['after']['total']==2
assert '[2]' in command(old) and 'tea:bowl' in command('--preview','2',old)
assert not json.loads(command('--preview','1,2','--json',old))['after']['packs']
args=['--compare',old,'--to',new]
r=json.loads(command(*args,'--json'))
assert r['kind']=='upgrade' and r['before']['total']==0 and r['after']['total']==1
assert r['pairs'][1]['sameVersionChanged'] and r['pairs'][1]['after']==[1]
assert r['changes']['lost'][0]['id']=='tea:bowl' and r['changes']['introduced'][0]['id']=='tea:cup'
assert [f['path'] for f in r['changes']['files']]==['items/bowl.json','items/plate.json']
assert [d['id'] for d in r['changes']['modified']]==['tea:plate']
plain=command(*args)
assert '版本号未变' in plain and 'tea:bowl' in plain and 'items/bowl.json' in plain
for invalid in [['--preview','0',old],['--preview','1,',old],['--preview','3',old],
                ['--compare',old],['--compare',old,'--to'],['--compare',old,'--to','tests/generated/broken.zip'],
                ['--preview','2',*args],['--compare',old,'--to',new,'--to',old]]:
    command(*invalid,status=2)
err=json.loads(command('--compare','tests/generated/review.mcaddon','--to',old,'--json',status=1))
assert err['before']['counts']['error']==2 and err['after']['counts']['error']==0
assert err['changes']['counts']['detached']>0
print('PASS multi-pack previews, independent upgrades, previous errors, plain and JSON, 8 invalid argument/input cases')
garden,start=['tests/generated/'+f+'.mcpack' for f in ('garden','start')]
def reach(*args):
    return json.loads(command('--json',*args))['reachability']
assert reach(garden)['counts']==dict(route=0,conditional=1,cycle=2,unknown=1)
assert reach(garden,start)['counts']==dict(route=3,conditional=1,cycle=0,unknown=0)
assert reach('--no-common',garden,start)['counts']['route']==0
manual=reach('--no-common','--start','garden:seed,minecraft:stick',garden)
assert manual['counts']==dict(route=3,conditional=0,cycle=0,unknown=1)
assert '循环待解' in command(garden) and 'seller.json' in command(garden)
delta=json.loads(command('--json','--preview','2',garden,start))
assert len(delta['changes']['routes'])==3 and not delta['changes']['added']
change=json.loads(command('--compare',garden,start,'--to',garden,'--json'))
assert change['changes']['routes']==delta['changes']['routes']
assert not json.loads(command('--start','garden:seed','--json','--compare',garden,start,'--to',garden))['changes']['routes']
for args in [['--start'],['--start','bare'],['--start','garden:seed,'],['--start','#minecraft:logs']]:
    command(*args,garden,status=2)
print('PASS recipe paths, custom starts, conditional trade, loop and path changes without missing IDs')
work,later=['tests/generated/'+x+'.mcpack' for x in ('workshop','workshop2')]
ask=['--plan','shop:box','--count','9']
base=json.loads(command('--json',*ask,work))
assert len(base['production']['gains'])==len(base['production']['costs'])==1
plan=base['plan']['current']
assert plan['batchCount']==6 and plan['rawUnits']==6
assert plan['materials']==[dict(id='minecraft:bamboo',count=6)]
stock=['--stock','shop:paper=2,minecraft:bamboo=1','--budget','2']
held=json.loads(command('--json',*ask,*stock,work))['plan']['current']
assert held['overBudget'] and held['rawUnits']==3
alt=json.loads(command('--json',*ask,'--recipe','shop:extra',work))['plan']['current']
assert alt['rawUnits']==8 and alt['recipe']=='shop:extra'
change=json.loads(command('--json',*ask,'--compare',work,'--to',later))
assert change['plan']['delta']['rawUnits']==3
assert not change['after']['production']['gains']
assert json.loads(command('--json',*ask,'--preview','1',work))['plan']['current']['status']=='unavailable'
plain=command(*ask,work)
assert 'minecraft:bamboo × 6' in plain and '疑似净增' in plain and 'shop:extra' in plain
for bad in [['--count','5'],['--plan','shop:box','--count','1.1'],[*ask,'--stock','shop:paper=-1'],
            [*ask,'--budget','0'],['--plan','shop:box','--count','0'],['--plan','bad'],[*ask,'--stock','bad']]:
    command(*bad,work,status=2)
print('PASS production costs, finite stock, variant recipes, loop evidence, preview, compare and 7 invalid requests')
combo=[*ask,'--plan','shop:paper','--count','3']
order=json.loads(command('--json',*combo,work))['plan']
assert [x['count'] for x in order['request']['targets']]==[9,3]
assert order['current']['rawUnits']==6 and order['current']['targets'][1]['shared']==3
assert order['current']['optimization']['alternatives'][0]['rawUnits']==10
pinned=[*ask,'--recipe','shop:extra','--plan','shop:paper','--count','3','--recipe','shop:fold']
assert json.loads(command('--json',*pinned,'--optimize','batches',work))['plan']['current']['rawUnits']==10
assert json.loads(command('--json',*combo,'--compare',work,'--to',later))['plan']['delta']['rawUnits']==3
assert json.loads(command('--json',*combo,'--preview','1',work))['plan']['current']['status']=='unavailable'
assert json.loads(command('--json',*combo,'--stock','minecraft:bamboo=3',work))['plan']['current']['rawUnits']==3
assert json.loads(command('--json','--count','9','--plan','shop:box',work))['plan']['current']['rawUnits']==6
assert json.loads(command('--json',*ask,'--optimize','materials',work))['plan']['current']['optimization']['mode']=='materials'
plain=command(*combo,work)
assert '优先省材料' in plain and '共用产出 3' in plain and '备选' in plain
for bad in [[*combo,'--count','3'],[*ask,'--plan','shop:box'],[*ask,'--optimize','oops'],['--optimize','batches'],
            [*pinned,'--recipe','shop:extra'],[*combo,'--optimize','default','--optimize','batches']]:
    command(*bad,work,status=2)
print('PASS shared orders, objectives, pins, stock, alternatives, comparison, preview and 6 invalid requests')
