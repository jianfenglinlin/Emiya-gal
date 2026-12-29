'use strict';
const {TERMS,RELATED,CN,spotlight,personalityClues}=typeof module!=='undefined'?require('./lexicon.js'):GAL_DICTIONARY;
const clean=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const termByLabel=new Map(TERMS.map(t=>[t.label,t]));
const lex=new Map();
for(const t of TERMS)for(const alias of t.words){
 const w=alias.normalize('NFKC').toLowerCase();
 if(!lex.has(w[0]))lex.set(w[0],[]);
 lex.get(w[0]).push([w,t]);
}
for(const list of lex.values())list.sort((a,b)=>b[0].length-a[0].length);
const isRole=t=>t.kind==='person'||t.kind==='relation';
const allGroups=(groups,set)=>groups.length>0&&groups.every(group=>group.some(x=>set.has(x)));
const ascii=c=>/[a-z0-9]/.test(c||'');
function parseQuery(q){
 const s=q.normalize('NFKC').toLowerCase().replace(/金发碧眼/g,'金发 蓝瞳')
   .replace(/(黑|蓝|紫|金|白|银|粉|绿|红|棕)色?(?:且|的|又)?(杂乱|凌乱|蓬乱|散乱)的?([长短])?头?发/g,(_,color,texture,len)=>color+'发 杂乱发 '+(len?len+'发':''))
   .replace(/(?:杂乱|凌乱|蓬乱|散乱)的?([长短])头?发/g,'杂乱发 $1发')
   .replace(/(黑|蓝|紫|金|白|银|粉|绿|红|棕)色?(长|短)发/g,'$1发 $2发');
 const groups=[],no=[],yes=[],chunks=[];
 let end=0,neg=false;
 for(let i=0;i<s.length;){
   const pair=lex.get(s[i])?.find(([w])=>s.startsWith(w,i)&&!(ascii(w[0])&&ascii(s[i-1]))&&!(ascii(w.at(-1))&&ascii(s[i+w.length])));
   if(!pair){i++;continue}
   const [w,t]=pair,gap=s.slice(end,i);
   chunks.push(gap);
   const exclude=/(?:不想要?|不要|不喜欢|排除|讨厌|不含|避开|不希望|拒绝|雷点?|别|不带|不接受|禁止|不需要|排雷|没有|无|[-!])[\s:：]*(?:出现|包含|包括|有|带|是|攻略|看|玩|任何|的|这种|一点|再|\s)*$/.test(gap);
   neg=exclude||(neg&&/^[\s、和与及或也都再跟者还有以]*$/.test(gap));
   if(neg){if(!no.includes(t))no.push(t)}
   else if(!yes.includes(t)){
     if(groups.length&&/^\s*(?:或(?:者|是)?|还是|\/|\|)\s*$/.test(gap))groups.at(-1).push(t);
     else groups.push([t]);
     yes.push(t);
   }
   end=i+=w.length;
 }
 chunks.push(s.slice(end));
 const unknown=chunks.flatMap(x=>x.split(/[\s\p{P}\p{S}]+/u)).map(x=>x.replace(/(?:我想要|我想|帮我|推荐|请给我|给我|有没有|不要|不想|排除|避开|不含|雷点|最好|有点|一点|一个|一部|一些|可以|攻略|类似|那种|游戏|作品|人物|角色|女主角?|galgame|gal|剧情|或者|、|想|的|和|与|或|要|玩|看|找|搜|有|带|也|能|是|来|个|点|可|再|系|向|啊|吧|但|很|都|还|以及|且|求)/gu,'')).filter(x=>x.length>1);
 return {yes,no,groups,unknown:[...new Set(unknown)]};
}
// 仅完整输入才查原站英文标签及别名，避免 NTR 等短词混进作品名。
function buildVocabulary(data){
 const map=new Map();
 for(const [id,[label,kind]] of Object.entries(data.tags)){
   for(const w of [label,...(data.aliases?.[id]||[])]){
     const k=clean(w);
     if(k.length<3||map.has(k))continue;
     map.set(k,{label,words:[label],kind:'story',bgm:[],tags:[[id]],traits:[]});
   }
 }
 return map;
}
function resolveTerms(raw,index){
 let terms=parseQuery(raw);
 const t=index.vocabulary?.get(clean(raw));
 if(t&&!terms.no.length&&(!terms.yes.length||terms.unknown.length))terms={yes:[t],no:[],groups:[[t]],unknown:[]};
 return terms;
}
function makeIndex(data){
 const memo=new Map(),pool=new Map();
 function parents(set){
   const out=new Set(set);
   for(const id of out)for(const up of data.parents?.[id]||[])out.add(up);
   return out;
 }
 function character([id,sp,role='primary']){
   if(!pool.has(id)){
     const ch=data.chars[id],keys=new Set(Object.values(ch.names).map(clean).filter(Boolean));
     const roman=ch.names.latin?.split(' ');
     if(roman?.length>1)keys.add(clean([...roman].reverse().join('')));
     pool.set(id,{id,keys:[...keys],sex:ch.sex||'?',set:new Set(ch.t.filter(t=>!t[1]).map(t=>t[0])),full:new Set(ch.t.map(t=>t[0]))});
   }
   return {...pool.get(id),role,sp};
 }
 const list=data.games.map(g=>{
   const v=data.vns[g.vn_id];
   if(!memo.has(v.id)){
     const vtags=new Set(v.tags.filter(t=>!t[3]).map(t=>t[0])),allTags=new Set(v.tags.map(t=>t[0]));
     const everyone=(v.people||v.cast).map(character);
     memo.set(v.id,{vtags,allTags,broad:parents(vtags),fullBroad:parents(allTags),everyone,people:everyone.filter(p=>!p.sp)});
   }
   const titles=[g.name,g.name_cn,v.title,v.alt,g.eTitle,...Object.values(v.titles),...v.alias.split('\n')].map(clean).filter(Boolean);
   const quality=g.bgm_score*.36+(v.rating_100==null?g.bgm_score:v.rating_100/10)*.42+(g.median==null?g.bgm_score:g.median/10)*.22;
   return {g,v,...memo.get(v.id),titles,bgm:new Set(g.tags.map(clean)),quality,rank:quality+Math.log10(g.played+1)*.93};
 });
 list.vocabulary=buildVocabulary(data);
 return list;
}
const heroine=p=>p&&(!p.role||p.role==='primary')&&(!p.sex||p.sex==='f')&&!p.set.has('i3794');
const locked=e=>e.vtags.has('g709')||e.vtags.has('g2223');
const fitsScope=(t,p)=>p&&(!t.scope||t.scope==='any'||p.role===t.scope);
function matchTerm(t,e,p,deny=false,individual=false){
 const tags=deny?e.allTags:e.vtags,vt=allGroups(t.tags,tags);
 const trait=p&&allGroups(t.traits,deny?p.full:p.set);
 if(t.kind==='story'||t.kind==='theme'){
   if(t.kind==='theme'&&fitsScope(t,p)&&trait&&(t.scope!=='primary'||vt))return '人物特征';
   if(individual&&t.kind==='theme')return '';
   if(vt)return 'VNDB';
   if(t.bgm.some(x=>e.bgm.has(clean(x))))return 'Bangumi';
   if(t.kind==='story'&&allGroups(t.tags,deny?e.fullBroad:e.broad))return '下级标签';
   return '';
 }
 if(p&&t.label==='萝莉'&&p.sex!=='f')return '';
 if(deny&&p&&t.clues&&!t.traits.length&&(individual||!t.tags.length)&&
    (individual||heroine(p))&&(t.label!=='雌小鬼'||p.sex==='f')&&personalityClues(t,p.set).length)return '组合线索';
 if(!p)return !individual&&vt?'女主标签':'';
 if(!trait||(!individual&&!heroine(p)))return '';
 if(t.kind==='relation'&&!vt&&!individual)return '';
 return vt&&heroine(p)?'角色 + 女主标签':'角色特征';
}
function excluded(e,t){
 if(matchTerm(t,e,null,true))return true;
 return t.kind!=='story'&&e.everyone.some(p=>matchTerm(t,e,p,true));
}
function evaluate(e,p,terms,individual=false){
 const hit=[],miss=[],near=[];
 let bonus=0;
 const required=terms.groups.filter(g=>g.every(isRole)).length;
 for(const group of terms.groups){
   let found=false;
   for(const t of group){
     if(!p&&required>1&&isRole(t))continue;
     const primaryTheme=terms.yes.some(x=>x.kind==='theme'&&x.scope==='primary');
     if(!individual&&primaryTheme&&required&&(!p||p.role!=='primary'||!p.set.has('i51'))&&isRole(t))continue;
     const src=matchTerm(t,e,p,false,individual||primaryTheme&&required>0&&t.kind==='person');
     if(!src)continue;
     hit.push({label:t.label,src});
     bonus+=src==='角色 + 女主标签'?.65:src==='角色特征'||src==='人物特征'?.38:src==='下级标签'?.05:.16;
     found=true;break;
   }
   if(found)continue;
   miss.push(group.map(x=>x.label).join(' 或 '));
   // 仅使用一跳关联。相邻概念不算命中，不参与排雷。
   for(const t of group){
     // 性格线索需要同一人的公开特征。作品级标签只说明存在对应女主。
     if(t.clues){
       if(!p||(!individual&&!heroine(p))||(t.label==='雌小鬼'&&p.sex!=='f'))continue;
       const ids=personalityClues(t,p.set);
       if(!ids.length)continue;
       const workEvidence=allGroups(t.tags,e.vtags)&&heroine(p);
       const via=[...new Set(ids.map(id=>CN[id]||id))];
       if(workEvidence)via.push('作品标有'+t.label);
       const strength=(workEvidence?4:0)+(ids.includes('i1251')?2:0)+Math.min(4,ids.length);
       near.push({wanted:t.label,via,combo:true,strength});
       bonus+=.25*strength;
       break;
     }
     const evidence=(RELATED[t.label]||[]).map(x=>termByLabel.get(x)).filter(x=>x&& !terms.yes.includes(x)&&!terms.no.includes(x)&&matchTerm(x,e,p,false,individual));
     if(evidence.length){
       near.push({wanted:t.label,via:evidence.map(x=>x.label)});
       bonus+=Math.min(2,evidence.length)*.28;
       break;
     }
   }
 }
 // 对有推测规则的必选词，不能仅凭查询中的其他条件召回。
 const unsupported=terms.groups.some(g=>g.every(t=>t.clues)&&!g.some(t=>
   hit.some(h=>h.label===t.label)||near.some(n=>n.wanted===t.label)));
 const evidence=near.reduce((n,x)=>n+(x.strength||0),0);
 return {e,person:p?.id||null,hit,miss,near,bonus,evidence,unsupported,value:e.rank+bonus};
}
// 有完整的组合候选时，优先只显示其余条件也满足的记录。
// 若组合无解，保留原有部分匹配，让灰色标签指出差了哪项。
function bestClues(loose,terms){
 if(!terms.yes.some(t=>t.clues))return loose;
 const covered=loose.filter(x=>x.near.some(n=>n.combo)&&x.miss.every(label=>
   x.near.some(n=>n.combo&&label.split(' 或 ').includes(n.wanted))));
 return covered.length?covered:loose;
}
function compareItems(sort){
 const val=h=>sort==='played'?h.e.g.played:sort==='bgm'?h.e.g.bgm_score:sort==='vn'?h.e.v.rating_100??-1:sort==='egs'?h.e.g.median??-1:h.value;
 return (a,b)=>b.hit.length-a.hit.length||b.near.length-a.near.length||(sort==='smart'?((b.evidence||0)-(a.evidence||0)):0)||val(b)-val(a)||b.value-a.value||b.e.g.played-a.e.g.played;
}

function search(index,raw,{favorites=null,sort='smart'}={}){
 const query=raw.trim(),q=clean(query),terms=resolveTerms(query,index),browse=!query||query==='全部作品';
 const whoExact=!!q&&index.some(e=>e.people.some(p=>p.keys?.includes(q)));
 const nameMode=!browse&&(!terms.yes.length&&!terms.no.length||((whoExact||index.some(e=>e.titles.includes(q)))&&!terms.no.length&&(!terms.yes.some(t=>t.words.map(clean).includes(q)))));
 const role=terms.groups.some(group=>group.every(isRole)),theme=terms.yes.some(t=>t.kind==='theme');
 const primaryTheme=terms.yes.some(t=>t.kind==='theme'&&t.scope==='primary');
 const seen=new Map(),strong=[],loose=[],cmp=compareItems(sort);
 for(const e of index){
   if(favorites!==null&&!favorites.has(e.g.bgm_id))continue;
   let item={e,hit:[],miss:[],near:[],person:null,bonus:0,value:e.rank};
   if(nameMode){
     const exact=e.titles.includes(q);
     const who=e.people.find(p=>p.keys?.includes(q))||e.people.find(p=>p.keys.some(k=>k.includes(q)));
     if(!q||(!e.titles.some(k=>k.includes(q))&&!clean(e.g.brand).includes(q)&&!who&&!e.bgm.has(q)))continue;
     item.person=who?.id;item.value+=exact?50:who?.keys.includes(q)?25:0;
     item.hit.push({label:exact?'名称完全匹配':who?'角色名':'名称或标签',src:'关键词'});
   }else if(!browse){
     if(role&&locked(e)||terms.no.some(t=>excluded(e,t)))continue;
     let best=null;
     const opts=primaryTheme&&role?e.people.filter(p=>p.role==='primary'&&p.set.has('i51')):role?e.people.filter(heroine):theme?e.people.slice():[];
     if(terms.groups.filter(g=>g.every(isRole)).length<=1||!opts.length)opts.push(null);
     for(const p of opts){
       const cand=evaluate(e,p,terms);
       if(cand.unsupported||terms.yes.length&&!cand.hit.length&&!cand.near.length)continue;
       if(role&&!cand.hit.some(h=>h.src.includes('角色')||h.src==='女主标签')&&!cand.near.some(n=>isRole(termByLabel.get(n.wanted))))continue;
       if(!best||cmp(cand,best)<0)best=cand;
     }
     if(!best)continue;
     item=best;
     if(!item.hit.some(h=>/角色|人物/.test(h.src))&&!item.near.some(n=>n.combo))item.person=null;
   }
   const key=favorites||browse||nameMode?e.g.bgm_id:e.g.vn_id;
   if(!seen.has(key)||cmp(item,seen.get(key))<0)seen.set(key,item);
 }
 for(const item of seen.values())(item.miss.length?loose:strong).push(item);
 return {strong:strong.sort(cmp),loose:bestClues(loose,terms).sort(cmp),terms:nameMode||browse?parseQuery(''):terms};
}
if(typeof module!=='undefined')module.exports={TERMS,CN,RELATED,bestClues,spotlight,personalityClues,makeIndex,parseQuery,search,clean,heroine,locked,evaluate,matchTerm,resolveTerms,compareItems};

