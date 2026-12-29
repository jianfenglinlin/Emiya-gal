"""离线打包。将源码目录放在 gal_merge.py 同级，运行 python build.py --root .. 。"""
from pathlib import Path
from anime_build import build_anime
from contextlib import contextmanager
from collections import defaultdict
import unicodedata
import argparse, sqlite3, base64, json, re, subprocess, tempfile, os

HERE=Path(__file__).resolve().parent
TABLES=['chars','chars_names','chars_vns','chars_traits','traits','vn','images','releases','releases_vn','releases_images','tags','tags_parents']

@contextmanager
def unpack(path):
    if path.is_dir():
        yield path/'db'
        return
    with tempfile.TemporaryDirectory() as td:
        exe=str(Path(os.environ['SystemRoot'])/'System32/tar.exe') if os.name=='nt' else 'tar'
        subprocess.run([exe,'-xf',str(path.resolve()),'-C',td,*['db/'+t+s for t in TABLES for s in ('','.header')]],check=True)
        yield Path(td)/'db'

def rows(d,table,*cols):
    fields=(d/(table+'.header')).read_text(encoding='utf-8-sig').strip().split('\t')
    idx=[fields.index(k) for k in cols]
    with (d/table).open(encoding='utf-8') as fp:
        for line in fp:
            row=line.rstrip('\r\n').split('\t')
            yield tuple(row[i] if row[i]!=r'\N' else '' for i in idx)

def data_uri(path):
    m={'.jpg':'jpeg','.png':'png','.jpeg':'jpeg','.webp':'webp'}[path.suffix.lower()]
    return 'data:image/'+m+';base64,'+base64.b64encode(path.read_bytes()).decode('ascii')

def name_key(name):
    return ''.join(c for c in unicodedata.normalize('NFKC',name).casefold() if c.isalnum())

def add_bgm_names(root, games, vns, chars):
    """只采纳同作品、原名完全一致且唯一的角色记录，不按相似度猜测译名。"""
    links=root/'subject-characters.jsonlines'
    raw=root/'character.jsonlines'
    if not (links.exists() and raw.exists()):return
    by_game={g['bgm_id']:g['vn_id'] for g in games}
    groups=defaultdict(set)
    for vid,v in vns.items():
        for cid,sp,role in v['people']:
            if sp:continue
            for name in chars[cid]['names'].values():
                k=name_key(name)
                if len(k)>1:groups[vid,k].add(cid)
    mapping=defaultdict(set)
    with links.open('rb') as f:
        for line in f:
            if not line.strip():continue
            row=json.loads(line)
            if row['subject_id'] in by_game:mapping[row['character_id']].add(by_game[row['subject_id']])
    names=defaultdict(set)
    with raw.open('rb') as f:
        for line in f:
            if not line.strip():continue
            m=re.match(rb'\{"id":(\d+),',line)
            if m and int(m[1]) not in mapping:continue
            r=json.loads(line)
            if r['id'] not in mapping:continue
            m=re.search(r'\|[ \t]*简体中文名[ \t]*=[ \t]*([^\r\n|{}]+)',r.get('infobox') or '')
            if not m:continue
            cn=m[1].strip()
            if not 1<=len(cn)<=48 or not name_key(cn):continue
            for vid in mapping[r['id']]:
                ids=groups.get((vid,name_key(r['name'])),set())
                if len(ids)==1:names[next(iter(ids))].add((cn,r['id']))
    for cid,options in names.items():
        if len(options)==1:
            cn,bid=next(iter(options))
            chars[cid]['names'].setdefault('zh-Hans',cn)
            chars[cid]['bgm']=bid

def make_data(db,d,cache):
    con=sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True)
    con.row_factory=sqlite3.Row
    games=[]
    for r in con.execute('''SELECT g.*,e.title eTitle,e.brand brand,e.released eDate,e.median median,
       e.average mean,e.votes eVotes,e.played allcount,e.fetched eTime
       FROM games g JOIN vndb v ON v.id=g.vn_id LEFT JOIN egs e ON e.id=g.egs_id ORDER BY g.played DESC'''):
        g=dict(r)
        for k in ['tags','links']:g[k]=json.loads(g[k])
        games.append(g)
    active={g['vn_id'] for g in games}
    vns={}
    for r in con.execute('SELECT * FROM vndb ORDER BY id'):
        if r['id'] not in active:continue
        v=dict(r)
        p=json.loads(v.pop('payload'))
        names=p.get('titles',{})
        v['titles']=names if isinstance(names,dict) else {t['lang']:t['title'] for t in names}
        v.update(desc=p.get('description',''),source=p.get('file','VNDB API'),tags=[],cast=[],people=[])
        vns[v['id']]=v
    tags={}
    for r in con.execute('SELECT * FROM vn_tags ORDER BY n_votes DESC,mean_vote DESC,tag_id'):
        vid,tid,label,cat,avg,n,sp=r
        if vid not in vns:continue
        tags[tid]=[label,cat]
        vns[vid]['tags'].append([tid,avg,n,sp])
    con.close()
    if not games:raise ValueError('没有可用条目，请先运行 gal_merge.py --local。')
    print('正在读取角色和封面索引……',flush=True)
    pictures={i:(float(s or 0),float(v or 0),int(n or 0)) for i,s,v,n in rows(d,'images','id','c_sexual_avg','c_violence_avg','c_votecount') if i.startswith(('cv','ch'))}
    # 官网默认封面不可用时，只补充明确对应该作品的正式发行版正面图。
    releases=defaultdict(set)
    for rid,vid in rows(d,'releases_vn','id','vid'):
        releases[rid].add(vid)
    official={r for r,patch,ok in rows(d,'releases','id','patch','official') if patch=='f' and ok=='t'}
    extras=defaultdict(list)
    for rid,i,vid,kind in rows(d,'releases_images','id','img','vid','itype'):
        if rid not in official or kind not in ('dig','pkgfront'):continue
        if not vid and len(releases[rid])==1:vid=next(iter(releases[rid]))
        if vid in vns:extras[vid].append((kind,i))
    covers={}
    for vid,img,cover,desc,alias in rows(d,'vn','id','image','c_image','description','alias'):
        if vid not in vns:continue
        v=vns[vid]
        if not v['desc']:v['desc']=desc.replace(r'\n','\n')
        v['alias']=alias.replace(r'\n','\n').strip()
        choices=[]
        for i in dict.fromkeys([cover,img]+[i for k,i in sorted(extras[vid])]):
            if not re.fullmatch('cv[0-9]+',i):continue
            s,viol,n=pictures.get(i,(2,2,0))
            if n and s<0.5 and viol<0.5:
                choices.append(int(i[2:]))
        v['images']=choices[:6]
        for n in v['images']:
            if not cache:continue
            f=next((cache/(str(n)+ext) for ext in ('.jpg','.png','.webp','.jpeg') if (cache/(str(n)+ext)).is_file()),None)
            if f:covers[n]=data_uri(f)
    pairs={}
    for ch,vid,role,sp in rows(d,'chars_vns','id','vid','role','spoil'):
        if vid in vns and role in ('primary','main'):
            pairs[vid,ch]=min((int(sp or 0),role),pairs.get((vid,ch),(3,'')))
    ids={ch for vid,ch in pairs}
    info={}
    for ch,sex,gender,pic in rows(d,'chars','id','sex','gender','image'):
        if ch in ids:
            s,viol,n=pictures.get(pic,(2,2,0))
            safe=bool(n and s==0 and viol==0 and re.fullmatch('ch[0-9]+',pic))
            info[ch]={'id':ch,'names':{},'t':[],'sex':gender or sex,'pic':int(pic[2:]) if safe else None}
    for ch,lang,name,latin in rows(d,'chars_names','id','lang','name','latin'):
        if ch in info:
            if name:info[ch]['names'][lang]=name
            if latin:info[ch]['names'].setdefault('latin',latin)
    mapping={t:(name,gid) for t,gid,sex,name in rows(d,'traits','id','gid','sexual','name') if sex=='f' and (gid in ('i1','i35','i37','i38','i39','i40') or t in ('i51','i48','i86','i3794','i964','i118','i406','i1167'))}
    traits={}
    for ch,tid,sp,lie in rows(d,'chars_traits','id','tid','spoil','lie'):
        if ch in info and tid in mapping and lie!='t':
            traits[tid]=mapping[tid]
            info[ch]['t'].append([tid,int(sp or 0)])
    for (vid,ch),(sp,role) in sorted(pairs.items()):
        if ch in info:
            vns[vid]['people'].append([ch,sp,role])
            if role=='primary' and info[ch]['sex']=='f':vns[vid]['cast'].append([ch,sp])
    add_bgm_names(db.parent.parent,games,vns,info)
    aliases={tid:a.split(r'\n') for tid,a in rows(d,'tags','id','alias') if tid in tags and a}
    parents=defaultdict(list)
    for tid,p in rows(d,'tags_parents','id','parent'):
        if tid in tags and p in tags:parents[tid].append(p)
    portraits={}
    if cache:
        for p in info.values():
            if p['pic']:
                for ext in ['.jpg','.png','.webp']:
                    f=cache/('ch'+str(p['pic'])+ext)
                    if f.is_file():
                        portraits[p['pic']]=data_uri(f)
                        break
    print(len(games),'条目',len(vns),'作品',len(info),'人物',sum('zh-Hans' in x['names'] for x in info.values()),'中文名')
    return dict(anime=build_anime(db.parent.parent),games=games,vns=vns,chars=info,tags=tags,traits=traits,aliases=aliases,parents=parents,portraits=portraits,covers=dict(sorted(covers.items())))

def background(root,poster=None,previous=''):
    """背景素材只读本地文件。重新打包同一段视频时可复用旧网页的静态首帧。"""
    path=root/'背景图.mp4'
    if not path.is_file():
        return '',data_uri(HERE/'spring.png')
    movie='data:video/mp4;base64,'+base64.b64encode(path.read_bytes()).decode('ascii')
    if poster is None:
        poster=next((root/('背景图'+e) for e in ('.webp','.jpg','.png') if (root/('背景图'+e)).is_file()),None)
    if poster:
        return movie,data_uri(poster)
    if previous and movie in previous:
        cached=re.search(r'id="sky" src="(data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)"',previous)
        if cached:return movie,cached[1]
    return movie,data_uri(HERE/'spring.png')

def render(data,root=HERE.parent,poster=None,previous=''):
    movie,still=background(root,poster,previous)
    raw=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    text=(HERE/'template.html').read_text('utf-8')
    js='\n'.join((HERE/n).read_text('utf-8') for n in ['lexicon.js','engine.js','looks.js','people.js','anime.js'])
    ui='\n'.join((HERE/n).read_text('utf-8') for n in ['app.js','profiles.js','anime_ui.js','background.js'])
    for key,value in [('STYLE',(HERE/'style.css').read_text('utf-8')),('SKY',still),
                      ('SCENE','cinema' if movie else ''),('THEME','#18172f' if movie else '#caedff'),
                      ('FILM',movie),('LOGO',(HERE/'logo.svg').read_text('utf-8')),
                      ('ENGINE',js),('UI',ui),('CATALOG',raw)]:
        text=text.replace('@@'+key+'@@',value)
    return text

def main():
    ap=argparse.ArgumentParser(description='生成单文件本地 GAL 搜索器')
    ap.add_argument('--root',type=Path,default=HERE.parent)
    ap.add_argument('--dump',type=Path)
    ap.add_argument('--cache',type=Path,default=HERE/'covers')
    ap.add_argument('--out',type=Path)
    ap.add_argument('--poster',type=Path,help='可选的背景首帧，支持 WebP、JPG 或 PNG')
    args=ap.parse_args()
    z=args.dump or next(iter(sorted(args.root.glob('vndb*.tar.zst'),reverse=True)),None)
    if not z:ap.error('请用 --dump 指定 VNDB 压缩包，或解压后含 db 的文件夹。')
    with unpack(z) as d:
        data=make_data(args.root/'bgm_data/galgames.sqlite3',d,args.cache)
    out=args.out or args.root/'卫宫家今天的GAL.html'
    original=''
    # 重建个人版时沿用旧页面的本地封面，保留新快照仍然匹配的 ID。
    if out.is_file():
        original=out.read_text(encoding='utf8')
        start='<script id="raw" type="application/json">'
        if start in original:
            previous=json.loads(original.split(start,1)[1].split('</script>',1)[0])
            for p in data['chars'].values():
                pic=previous.get('portraits',{}).get(str(p['pic']),'')
                if pic.startswith(('data:image/jpeg;base64,','data:image/png;base64,','data:image/webp;base64,')):data['portraits'].setdefault(p['pic'],pic)
            for v in data['vns'].values():
                for n in v['images']:
                    pic=previous.get('covers',{}).get(str(n),'')
                    if pic.startswith(('data:image/jpeg;base64,','data:image/png;base64,','data:image/webp;base64,')):
                        data['covers'].setdefault(n,pic)
    data['portraits']=dict(sorted(data['portraits'].items()))
    data['covers']=dict(sorted(data['covers'].items()))
    with tempfile.NamedTemporaryFile(dir=out.parent,mode='w',encoding='utf-8',delete=False) as fp:
        fp.write(render(data,args.root,args.poster,original))
    Path(fp.name).replace(out)
    print(out,'已打包封面',len(data['covers']))

if __name__=='__main__':
    main()

