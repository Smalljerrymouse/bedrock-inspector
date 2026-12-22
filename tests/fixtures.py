"""Synthetic inputs only. Run from repository root."""
import io, json, zipfile
from pathlib import Path

out = Path('tests/generated')
out.mkdir(exist_ok=True)

def pack(files, method=zipfile.ZIP_DEFLATED):
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w', compression=method) as z:
        for name, obj in files.items():
            z.writestr(name, obj if isinstance(obj, bytes) else json.dumps(obj))
    return data.getvalue()

def manifest(n):
    return {'format_version': 2, 'header': {'name': '茶园'+str(n), 'description':'test',
            'uuid': f'10000000-0000-4000-8000-{n:012d}', 'version':[1,0,0], 'min_engine_version':[1,20,0]},
            'modules':[{'type':'resources' if n==3 else 'data','uuid':f'20000000-0000-4000-8000-{n:012d}', 'version':[1,0,0]}]}

def item(n):
    return {'minecraft:item':{'description':{'identifier':'tea:cup'},'components':{'minecraft:max_stack_size':n}}}

a=pack({'manifest.json':manifest(1),'items/cup.json':item(1)})
b=pack({'b/manifest.json':manifest(2),'b/items/cup.json':item(2),'b/recipes/x.json':{
    'minecraft:recipe_shapeless':{'description':{'identifier':'tea:make'},'ingredients':[{'item':'tea:absent'}],'result':{'item':'tea:cup'}}}})
c=pack({'manifest.json':manifest(3),'textures/item_texture.json':{'texture_data':{'cup':{'textures':'textures/items/Cup'}}},
        'textures/items/cup.png':b'placeholder'},zipfile.ZIP_STORED)
(out/'tea.mcaddon').write_bytes(pack({'one.mcpack':a,'two.mcpack':b,'three.mcpack':c}))
(out/'clean.mcpack').write_bytes(a)
(out/'unsafe.zip').write_bytes(pack({'../manifest.json':manifest(4)}))
(out/'broken.zip').write_bytes(b'not a zip')
(out/'folder').mkdir(exist_ok=True)
(out/'folder'/'manifest.json').write_text(json.dumps(manifest(5)),encoding='utf8')
# Combined report exercises ZIP deflation, overlap comparison and cross-pack resolution.
def shaped(key, result):
    return {'format_version':'1.21.20','minecraft:recipe_shaped':{
        'description':{'identifier':'demo:'+key.lower()},'pattern':[key+key],
        'key':{key:{'item':'minecraft:stick'}},'tags':['crafting_table'],
        'result':{'item':'minecraft:'+result}}}

one=manifest(6)
two=manifest(3)
one['dependencies']=[{'uuid':two['header']['uuid'],'version':[1,1,0]}]
three=manifest(7)
three['modules'][0]['type']='resources'
img=b'duplicate bytes'
(out/'review.mcaddon').write_bytes(pack({
    'craft.mcpack':pack({'manifest.json':one,'recipes/a.json':shaped('A','paper'),
                         'recipes/b.json':shaped('B','apple'),'scripts/main.js':b'throw new Error("never run")'}),
    'images.mcpack':pack({'manifest.json':two,'textures/items/mug.png':img,
                          'texts/zh_CN.lang':b'a=Hello','texts/en_US.lang':b'b=Tea'}),
    'backup.mcpack':pack({'manifest.json':three,'textures/items/mug.png':img,
                          'textures/items/empty.png':b'', 'config.json':b'{/* test */"x":1,"x":2,}'})
}))

# Patch regression. The referenced JS entry is deliberately absent.
def extras(n, resource=False):
    m=manifest(n)
    if resource:
        m['modules'][0]['type']='resources'
    if n==8:
        m['modules'].append({'type':'script','language':'javascript','entry':'scripts/missing.js',
                             'uuid':'30000000-0000-4000-8000-000000000100','version':[1,0,0]})
    return m

def bp(n,item):
    return pack({'manifest.json':extras(n),
        'loot_tables/chests/grove.json':{'pools':[{'rolls':1,'entries':[{'type':'item','name':'minecraft:'+item}]}]}})

def rp(n,flag):
    docs={'manifest.json':extras(n,True),
          'materials/entity.material':{'materials':{'version':'1.0.0','leaf:entity':{'defines':[flag]}}}}
    if n==10:
        docs['entity/bird.json']={'minecraft:client_entity':{'description':{
            'identifier':'demo:bird','animations':{'walk':'animation.demo.bird.walk'},'scripts':{'animate':['walk']}}}}
    return pack(docs)

(out/'checkup.mcaddon').write_bytes(pack({'grove.mcpack':bp(8,'apple'),'forest.mcpack':bp(9,'paper'),
                                          'leaf.mcpack':rp(10,'LEAF'),'oak.mcpack':rp(11,'OAK')}))
for kind,ids in [('behavior',[8,9]),('resource',[10,11])]:
    selections=[{'pack_id':manifest(n)['header']['uuid'],'version':[1,1 if n==8 else 0,0]} for n in ids]
    (out/('world_'+kind+'_packs.json')).write_text(json.dumps(selections),encoding='utf-8')
(out/'unrelated.json').write_text('[]',encoding='utf-8')
# Two independent snapshots, using renamed containers in reversed order.
meal=manifest(12)
meal['dependencies']=[{'uuid':manifest(13)['header']['uuid'],'version':[1,0,0]}]
kitchen=pack({'manifest.json':meal,'items/meal.json':{'minecraft:item':{
    'description':{'identifier':'tea:meal'},'components':{'minecraft:food':{'using_converts_to':'tea:bowl'}}}}})
def pottery(id):
    return pack({'manifest.json':manifest(13),'items/bowl.json':{
        'minecraft:item':{'description':{'identifier':'tea:'+id}}},
        'items/plate.json':{'minecraft:item':{'description':{'identifier':'tea:plate'},
            'components':{'minecraft:max_stack_size':16 if id=='bowl' else 32}}}})
(out/'prior.mcaddon').write_bytes(pack({'kitchen.mcpack':kitchen,'bowls.mcpack':pottery('bowl')}))
(out/'next.mcaddon').write_bytes(pack({'cups.mcpack':pottery('cup'),'restaurant.mcpack':kitchen}))
# A garden has a seed/leaf loop. The second pack supplies an independent first seed.
def step(name,needs,result):
    return {'format_version':'1.21.0','minecraft:recipe_shapeless':{
        'description':{'identifier':'garden:'+name},'tags':['crafting_table'],
        'ingredients':[{'item':i} for i in needs],'result':{'item':'garden:'+result}}}
garden={'manifest.json':manifest(14)}
for name in ['leaf','seed','tea','cup','glazed']:
    garden['items/'+name+'.json']={'minecraft:item':{'description':{'identifier':'garden:'+name}}}
garden['recipes/grow.json']=step('grow',['garden:seed'],'leaf')
garden['recipes/save.json']=step('save',['garden:leaf'],'seed')
garden['recipes/tea.json']=step('brew',['garden:leaf','minecraft:stick'],'tea')
garden['recipes/glaze.json']=step('glaze',['garden:cup'],'glazed')
garden['entities/seller.json']={'minecraft:entity':{'description':{'identifier':'garden:seller'},
    'components':{'minecraft:economy_trade_table':{'table':'trading/seller.json'}}}}
garden['trading/seller.json']={'tiers':[{'trades':[{'wants':[{'item':'minecraft:emerald'}],'gives':[{'item':'garden:cup'}]}]}]}
(out/'garden.mcpack').write_bytes(pack(garden))
(out/'start.mcpack').write_bytes(pack({'manifest.json':manifest(15),'recipes/start.json':step('start',['minecraft:stick'],'seed')}))
# Stable identifiers across two revisions, independent ingredient counts.
def workshop(changed):
    files={'manifest.json':manifest(16)}
    for item in ['paper','box','coin','bundle']:
        files['items/'+item+'.json']={'minecraft:item':{'description':{'identifier':'shop:'+item}}}
    def card(key,x,q,y,n):
        files['recipes/'+key+'.json']={'format_version':'1.21.0','minecraft:recipe_shapeless':{
            'description':{'identifier':'shop:'+key},'tags':['crafting_table'],
            'ingredients':[{'item':x,'count':q}],'result':{'item':'shop:'+y,'count':n}}}
    card('fold','minecraft:bamboo',3 if changed else 2,'paper',4)
    card('make','shop:paper',3,'box',4)
    card('extra','shop:paper',5,'box',4)
    card('pack','shop:coin',9,'bundle',1)
    card('unpack','shop:bundle',1,'coin',9 if changed else 10)
    return pack(files)

(out/'workshop.mcpack').write_bytes(workshop(False))
(out/'workshop2.mcpack').write_bytes(workshop(True))
# Unequal rows and a confirmed vanilla reference.
rows={'manifest.json':manifest(21)}
for i in range(5):
    rows[f'recipes/layout{i}.json']={'minecraft:recipe_shaped':{'description':{'identifier':f'tea:r{i}'},
        'tags':['crafting_table'],'pattern':['A',' AA'],'key':{'A':{'item':'minecraft:stick'}},
        'result':{'item':'minecraft:paper'}}}
rows['items/place.json']={'minecraft:item':{'description':{'identifier':'tea:tray'},
    'components':{'minecraft:block_placer':{'block':'flowing_water'}}}}
(out/'field.mcpack').write_bytes(pack(rows))
