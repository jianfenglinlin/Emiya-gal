'use strict';
// 从动画简介得到的标签通常远少于 VNDB 的角色特征。
// 以参考人物的已选特征为分母，避免把介绍比较详细的候选人排到后面。
const AnimeSearch=(()=>{
 const looks=typeof module!=='undefined'?require('./looks.js'):Looks;
 const {personalityClues,CN}=typeof module!=='undefined'?require('./lexicon.js'):GAL_DICTIONARY;
 const norm=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
 const extras={
   // 补充项来自使用者的描述，只记录参考人物的特征。推荐目标均由下方 rank 计算。
   60525:{names:['曼哈顿咖啡','曼哈頓咖啡','曼城茶座'],tags:['杂乱发']}
 };
 const aliases={'杂乱发':['杂乱','乱毛','杂乱的头发','凌乱','蓬乱','蓬松乱发','乱糟糟','shaggy'],'遮眼刘海':['遮眼','遮眼发'],'安静':['三无','寡言'],'内敛':['社恐'],'银发':['银毛'],'蓝发':['蓝毛'],'白发':['银发','白毛','银毛'],'双马尾':['双尾']};
 const namesOf=r=>[r[1],r[2],...(r[3]||[]).flatMap(s=>s.split(/[、,，/／]/)),...(extras[r[0]]?.names||[])].map(norm).filter(Boolean);
 const parseID=s=>Number(s.trim().match(/^(?:(?:https?:\/\/)?(?:bgm\.tv|bangumi\.tv|chii\.in)\/character\/|(?:bgm|id|#)\s*)?(\d{1,9})\/?(?:[?#].*)?$/i)?.[1])||0;
 function textQuery(raw){
   if(!/类似|相似|我喜欢|我想|推荐|帮我|找一个|找个|^像|一样|同款|差不多|那样|里面的|里的|中的|》的/.test(raw))return raw.trim();
   return raw.trim().replace(/^(?:(?:请|帮我|给我|推荐|我喜欢|我想要|我想|找一个|找个|找|类似于|类似|长得像|像|跟|和|与)\s*)+/,'')
     .replace(/(?:相似|类似|一样|很像|同款|那样|差不多)?(?:的)?(?:galgame|gal)?(?:女主角?|角色|人物|女孩|女生)[?？。]*$/i,'').replace(/^.*?(?:里面的|里的|中的|》的)/,'').trim();
 }
 function make(a,db,terms){
   const rules=a.rules.map(([label,ids,pattern],k)=>({k,label,ids,re:new RegExp(pattern,'gu')}));
   // 允许手动补充简介里不易可靠识别的细节，不改变既有特征的编号和综合权重。
   const more={i26:'及肩发',i23:'及腰长发',i109:'黑瞳',i53:'棕瞳',i108:'金瞳',i111:'灰瞳',i727:'粉瞳',i927:'青瞳',i117:'白瞳'};
   for(const [id,label] of Object.entries(more)){
     if(!rules.some(r=>r.label===label))rules.push({k:rules.length,label,ids:[id],manualOnly:true});
   }
   const byLabel=new Map(rules.map(r=>[r.label,r.k])),labels=new Map();
   for(const r of rules){
     const term=terms.find(t=>t.label===r.label);
     if(term?.clues)r.combo=term;
     for(const w of [r.label,...(term?.words||[]),...(aliases[r.label]||[])])labels.set(norm(w),r.k);
   }
   const idx=new Map(a.rows.map(r=>[r[0],r])),byName=new Map(),short=[];
   const pool=[...db.people.values()].filter(r=>r.target).map(r=>({id:r.id,set:r.set,hair:r.hair,e:r.target.e,keys:r.keys,bgm:db.data.chars[r.id].bgm}));
   const weights=rules.map(r=>{
     const n=pool.filter(p=>r.ids.some(k=>p.set.has(k))||(r.combo&&!r.ids.length&&personalityClues(r.combo,p.set).length)).length;
     return 1+Math.min(4,Math.log((pool.length+1)/(n+1)));
   });
   let loaded=false;
   function prepare(){
     if(loaded)return;
     for(const row of a.rows){
       const keys=[...new Set(namesOf(row))];
       short.push([row,keys]);
       for(const k of keys){
         const hit=byName.get(k);
         if(!hit)byName.set(k,[row]);else hit.push(row);
       }
     }
     loaded=true;
   }
   function lookup(raw,fuzzy=true){
     const id=parseID(raw);
     if(id)return idx.has(id)?[idx.get(id)]:[];
     if(!raw.trim())return fuzzy?a.rows.slice(0,8):[];
     const name=textQuery(raw),key=norm(name),original=norm(raw);
     if(!key&&!original)return [];
     prepare();
     const exact=byName.get(original)||byName.get(key);
     if(exact)return exact.slice(0,30);
     if(!fuzzy||!key)return [];
     const start=[],middle=[],qualified=[];
     for(const [r,names] of short){
       if(names.some(n=>n.startsWith(key)))start.push(r);
       else if(names.some(n=>n.includes(key)))middle.push(r);
       else if(key.length>=4&&names.some(n=>n.length>=2&&key.endsWith(n)&&r[4].some(id=>{
         const s=norm(a.titles[id]);return s&&s.includes(key.slice(0,-n.length));
       })))qualified.push(r);
     }
     return [...qualified,...start,...middle].slice(0,25);
   }
   function supplement(row){return (extras[row[0]]?.tags||[]).map(s=>byLabel.get(s)).filter(Number.isInteger)}
   function extract(raw){
     const text=String(raw).normalize('NFKC').split('***')[0].slice(0,650);
     return rules.filter(r=>{
       if(r.manualOnly)return false;
       r.re.lastIndex=0;
       for(const m of text.matchAll(r.re)){
         if(!/(?:不|没|并非|不是|并不|不是个|没有|并没有|不太|讨厌|不像|并不算|并非是|嫌いな)$/.test(text.slice(0,m.index).trimEnd()))return true;
       }
       return false;
     }).map(r=>r.k);
   }
   function manual(text){
     const words=text.trim().split(/[\s、，,;；]+/u);
     return [...new Set(words.flatMap(w=>{
       if(labels.has(norm(w)))return [labels.get(norm(w))];
       return extract(w).concat(rules.filter(r=>r.manualOnly&&w.includes(r.label)).map(r=>r.k));
     }))];
   }
   // 「蓝发」等宽泛词在综合模式下允许近色。在外貌模式中只用标签的准确颜色。
   function hairKey(selected){
     return looks.colorKey(new Set(Array.from(selected,k=>rules[k]?.ids[0])));
   }
   function rank(row,selected,focus='all',limit=5){
     const byLooks=focus==='looks';
     const available=[...new Set(selected)].filter(k=>{
       const r=rules[k];
       if(!r)return false;
       if(focus==='all'||(r.combo&&focus==='personality'))return true;
       return r.ids.some(id=>{
         const g=db.data.traits[id]?.[1];
         return focus==='looks'?['i1','i35','i37','i38'].includes(g):g==='i39'||id==='i406';
       });
     });
     const color=byLooks?hairKey(available):'';
     if(!available.length||byLooks&&!color)return [];
     const plan=byLooks?looks.plan(available.map(k=>[k,rules[k].ids[0]])):null;
     const keys=plan?plan.keys:available;
     const sum=keys.reduce((v,k)=>v+weights[k],0),matches=[];
     const originals=[row[1],row[2]].map(norm).filter(Boolean);
     for(const p of pool){
       if(byLooks&&p.hair!==color)continue;
       if(p.bgm===row[0]||originals.some(k=>p.keys.includes(k)))continue;
       const matched=keys.filter(k=>rules[k].ids.some(id=>p.set.has(id)));
       const near=[];
       let partial=0;
       for(const k of keys){
         const t=rules[k].combo;
         if(!t||matched.includes(k))continue;
         const ids=personalityClues(t,p.set);
         if(!ids.length)continue;
         const backed=t.tags.some(g=>g.some(id=>p.e.vtags.has(id)));
         const via=ids.map(id=>CN[id]).filter(Boolean);
         if(backed)via.push('作品标有'+t.label);
         const factor=backed?.76:Math.min(.66,.35+.07*ids.length);
         near.push({wanted:t.label,via,combo:true});
         partial+=factor*(.5*weights[k]/sum+.5/keys.length);
       }
       if(!matched.length&&!near.length)continue;
       const total=matched.reduce((v,k)=>v+weights[k],0);
       const sim=byLooks?plan.score(matched):.5*total/sum+.5*matched.length/keys.length+partial;
       const shared=matched.map(k=>rules[k].ids.find(id=>p.set.has(id)));
       matches.push({person:p.id,e:p.e,shared,matched,sim,total:keys.length,hit:[],miss:[],near});
     }
     matches.sort((a,b)=>b.sim-a.sim||b.matched.length-a.matched.length||b.e.g.played-a.e.g.played||a.person.localeCompare(b.person));
     const seen=new Set(),out=[];
     for(const x of matches){
       if(seen.has(x.e.v.id))continue;
       seen.add(x.e.v.id);out.push(x);
       if(out.length===limit)break;
     }
     return out;
   }
   // 与本地快照共用相同规则。只取公开姓名、简介与特征字段，不注入外部 HTML。
   function fromApi(x){
     if(!Number.isSafeInteger(x?.id)||x.id<1||x.nsfw||typeof x.name!=='string')return null;
     const old=idx.get(x.id),info=Array.isArray(x.infobox)?x.infobox:[];
     const val=k=>info.find(f=>f?.key===k)?.value;
     const cn=val('简体中文名')||x.name_cn||old?.[1]||'';
     const more=info.filter(f=>/^(?:发色|髪色|瞳色|萌点|特征|髮色|性格|发型|髪型)$/.test(f?.key)&&typeof f.value==='string').map(f=>{
       const v=f.value.trim();
       if(/^[发髪髮]色$/.test(f.key)&&!/[发髪髮]/.test(v))return v+(f.key==='髪色'?'髪':'发');
       return f.key==='瞳色'&&!/[瞳眼眸]/.test(v)?v+'瞳':v;
     });
     const features=extract([x.summary||'',...more].join('\n'));
     const row=[x.id,typeof cn==='string'?cn.slice(0,64):'',x.name.slice(0,64),old?.[3]||[],old?.[4]||[],features.length?features:old?.[5]||[],0];
     row.live=true;row.fallback=!features.length&&!!old?.[5]?.length;
     return row;
   }
   return {lookup,extract,manual,rank,hairKey,fromApi,rules,supplement,idx,byLabel,titles:a.titles};
 }
 async function remote(raw,signal,request=fetch){
   const id=parseID(raw),q=(textQuery(raw)||raw.trim()).slice(0,90);
   if(!q)throw Error('请输入角色名或 Bangumi 角色编号');
   const path=id?'characters/'+id:'search/characters?limit=10&offset=0';
   const options=id?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({keyword:q,filter:{nsfw:false}})};
   const res=await request('https://api.bgm.tv/v0/'+path,{...options,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
   if(!res.ok)throw Error('Bangumi HTTP '+res.status);
   const x=await res.json();
   return id?[x]:Array.isArray(x.data)?x.data:[];
 }
 return {make,remote,parseID,textQuery};
})();
if(typeof module!=='undefined')module.exports=AnimeSearch;

