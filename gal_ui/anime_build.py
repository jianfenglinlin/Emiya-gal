"""从本地 Bangumi 快照生成角色名索引。网页只保留匹配特征，不带入角色简介全文。"""
import json,re,unicodedata
from pathlib import Path
from collections import defaultdict

def extract(row,rx):
    text=unicodedata.normalize('NFKC',row.get('summary') or '').split('***')[0][:650]
    fields=re.findall(r'\|\s*(发色|髪色|瞳色|萌点|特征|髮色|性格|发型|髪型)\s*=\s*([^\n\r|]+)',row.get('infobox') or '')
    for key,raw in fields:
        value=raw.strip()
        if key in ('发色','髪色','髮色') and not re.search('[发髪髮]',value):
            value+='髪' if key=='髪色' else '发'
        if key=='瞳色' and not re.search('[瞳眼眸]',value):
            value+='瞳'
        text+='\n'+value
    out=[]
    for i,pattern in enumerate(rx):
        for m in pattern.finditer(text):
            if not re.search(r'(?:不|没|并非|不是|并不|不是个|没有|并没有|不太|讨厌|不像|并不算|并非是|嫌いな)$',text[:m.start()].rstrip()):
                out.append(i)
                break
    return out

def build_anime(root):
    rules=json.loads(Path(__file__).with_name('anime_rules.json').read_text('utf8'))
    rx=[re.compile(pattern) for _,_,pattern in rules]
    output={'rules':rules,'titles':{},'rows':[]}
    if not all((root/f).is_file() for f in ['subject.jsonlines','subject-characters.jsonlines','character.jsonlines']):return output
    shows={}
    with (root/'subject.jsonlines').open('rb') as f:
        for line in f:
            if not line.strip():continue
            if line.startswith(b'{"id":') and re.match(rb'\{"id":\d+,"type":(?!2,)\d+,',line):continue
            r=json.loads(line)
            if r['type']==2 and not r.get('nsfw'):
                shows[r['id']]=(r.get('name_cn') or r['name'])[:85]
    appearances=defaultdict(list)
    with (root/'subject-characters.jsonlines').open('rb') as f:
        for line in f:
            if not line.strip():continue
            r=json.loads(line)
            if r['subject_id'] in shows:
                appearances[r['character_id']].append((r['type'],r['subject_id']))
    with (root/'character.jsonlines').open('rb') as f:
        for line in f:
            if not line.strip():continue
            r=json.loads(line)
            if r['id'] not in appearances or r.get('nsfw') or not r.get('name'):continue
            info=r.get('infobox') or ''
            cn=re.search(r'\|[ \t]*简体中文名[ \t]*=[ \t]*([^\n\r|{}]+)',info)
            cn=cn[1].strip() if cn else ''
            name=r['name'][:64]
            extra=[]
            for a in re.findall(r'\[(?:第二中文名|英文名|罗马字|昵称|别名|中文名|简体中文名)\|([^|\[\]\n]+)\]',info):
                a=a.strip()
                if 1<len(a)<45 and a not in [name,cn,*extra] and 'http' not in a:extra.append(a)
            titles=[]
            for _,sid in sorted(appearances[r['id']]):
                if shows[sid] not in [shows[k] for k in titles]:
                    titles.append(sid)
                    output['titles'][sid]=shows[sid]
                if len(titles)==3:break
            output['rows'].append([r['id'],cn if cn!=name else '',name,extra[:4],titles,extract(r,rx),r.get('collects') or 0])
    output['rows'].sort(key=lambda r:(-r[6],r[0]))
    print('动画人物',len(output['rows']),'可提取特征',sum(bool(r[5]) for r in output['rows']),flush=True)
    return output

