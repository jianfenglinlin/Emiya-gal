'use strict';
// 在浏览器单文件和 Node 测试中共用同一份实现。
const PersonSearch=((api)=>{
 const looks=typeof module!=='undefined'?require('./looks.js'):Looks;
 const {clean,heroine,locked,evaluate,matchTerm,resolveTerms,compareItems,parseQuery,bestClues}=api;
 const skip=new Set('i739 i1941 i1408 i227 i226 i1057 i1055 i1278 i4201 i2959 i2127 i1214 i78 i502 i3118 i3119 i3120 i313 i290 i442 i3794'.split(' '));
 const relationships=new Set('i958 i959 i314 i445 i444 i413 i294 i295 i296 i1046 i307 i1136 i355 i332 i328 i322'.split(' '));
 const archetypes=new Set('i1251 i1997 i1617 i217 i218 i365 i220 i221 i224 i229 i724 i1409 i648 i1727 i626 i1156 i1046'.split(' '));
 const weights={i39:2.3,i40:1.7,i1:1.15,i35:1,i37:.26,i38:.4,i41:1.1};
 function make(data,index){
   const people=new Map(),df=new Map();
   for(const e of index)for(const p of e.people){
     let row=people.get(p.id);
     if(!row){
       row={id:p.id,keys:p.keys,set:p.set,works:[],names:data.chars[p.id].names};
       people.set(p.id,row);
       for(const k of p.set)df.set(k,(df.get(k)||0)+1);
     }
     row.works.push({e,p});
   }
   const importance=new Map();
   for(const [k,n] of df){
     const type=k==='i406'?'i39':data.traits[k][1],weight=weights[type];
     if(n<2||!weight||skip.has(k))continue;
     const idf=1+Math.min(2.7,Math.log(people.size/n)*.52);
     const scale=archetypes.has(k)?2.7:relationships.has(k)?2.2:k==='i19'||k==='i21'?1.6:1;
     importance.set(k,idf*weight*scale);
   }
   const desc=(a,b)=>importance.get(b)-importance.get(a);
   for(const row of people.values()){
     row.works.sort((a,b)=>b.e.g.played-a.e.g.played);
     row.target=row.works.find(({e,p})=>heroine(p)&&!locked(e));
     row.hair=looks.colorKey(row.set);
     row.features=[...row.set].filter(k=>importance.has(k)).sort(desc);
     row.weight=row.features.reduce((s,k)=>s+importance.get(k),0);
   }
   return {people,importance,data,index};
 }
 function similar(db,id,limit=5,focus='all'){
   const {people,importance,data}=db,source=people.get(id),list=[];
   const byLooks=focus==='looks';
   if(!source?.weight||byLooks&&!source.hair)return [];
   const skipVN=new Set(source.works.map(w=>w.e.v.id));
   const focused=k=>focus==='all'||(focus==='looks'?['i1','i35'].includes(data.traits[k][1]):data.traits[k][1]==='i39'||k==='i406');
   const features=source.features.filter(focused);
   const plan=byLooks?looks.plan(features.map(id=>[id,id])):null;
   const keys=plan?plan.keys:features;
   const total=row=>focus==='all'?row.weight:row.features.reduce((v,k)=>v+(focused(k)?importance.get(k):0),0);
   if(!keys.length)return [];
   const base=byLooks?0:total(source);
   for(const row of people.values()){
     if(!row.target||row.id===id||byLooks&&row.hair!==source.hair||row.works.some(w=>skipVN.has(w.e.v.id)))continue;
     const shared=keys.filter(k=>row.set.has(k));
     // 校服、配饰等不能单独构成相似。综合和性格保持原有加权 Jaccard。
     if(shared.length<2||!shared.some(k=>['i39','i40','i1','i35'].includes(data.traits[k][1])))continue;
     const overlap=byLooks?0:shared.reduce((s,k)=>s+importance.get(k),0);
     const sim=byLooks?plan.score(shared):overlap/(base+total(row)-overlap);
     const {e}=row.target;
     list.push({e,person:row.id,shared,sim,hit:[],miss:[],near:[],value:sim});
   }
   list.sort((a,b)=>b.sim-a.sim||b.shared.length-a.shared.length||a.person.localeCompare(b.person));
   const used=new Set(),out=[];
   for(const item of list){
     if(used.has(item.e.v.id))continue;
     used.add(item.e.v.id);out.push(item);
     if(out.length>=limit)break;
   }
   return out;
 }
 function lookup(db,query){
   const q=clean(query),out=[];
   for(const row of db.people.values()){
     let rank=row.id===q||row.keys.includes(q)?3:row.keys.some(s=>s.startsWith(q))?2:row.keys.some(s=>s.includes(q))?1:0;
     if(rank)out.push({rank,row});
   }
   return out.sort((a,b)=>b.rank-a.rank||b.row.works[0].e.g.played-a.row.works[0].e.g.played);
 }
 function find(db,raw,{sort='smart'}={}){
   const query=raw.trim(),q=clean(query),strong=[],loose=[],empty=parseQuery('');
   // 尝试定位句子中的完整人名，只接受最长且唯一的姓名，不猜测重名角色。
   if(/类似|相似|同款|一样|很像|差不多|(?<!偶)像|那样/.test(query)){
     const possible=[];
     for(const row of db.people.values()){
       let len=0;
       for(const k of row.keys)if(k.length>=2&&q.includes(k))len=Math.max(len,k.length);
       if(len)possible.push({row,len});
     }
     possible.sort((a,b)=>b.len-a.len);
     if(possible.length&&possible[0].len!==possible[1]?.len){
       const id=possible[0].row.id;
       return {strong:similar(db,id),loose,terms:empty,anchor:id};
     }
   }
   const like=query.match(/^(.+?)(?:的)?(?:类似|相似|同款)(?:的)?(?:女主角?|人物|角色|女生|女孩|妹子)?[？?。]*$/u)||query.match(/^(?:(?:我想|请|帮我|给我|想|要|找|推荐|一个|个|几个|有没有|和|跟|与|能不能|类似于)*)(?:类似于?|像|跟|和|与)(.+?)(?:相似|类似|一样|很像|差不多|那样|这种|这样的|般)?(?:的)?(?:女主角?|人物|角色|女生|女孩|妹子)?[？?。]*$/u);
   if(like&&(/类似|相似|同款|一样|很像|差不多|像|那样/.test(query))&&clean(like[1])){
     const found=lookup(db,like[1]);
     if(found.length===1||found[0]?.rank===3&&found[1]?.rank!==3){
       const anchor=found[0].row;
       return {strong:similar(db,anchor.id),loose,terms:empty,anchor:anchor.id};
     }
     if(found.length>1)return find(db,like[1],{sort});
   }
   const terms=resolveTerms(query,db.index),names=q?lookup(db,q):[];
   const female=/(?:女主角?|妹子|女生|女孩)/.test(query)&&!terms.yes.some(t=>t.kind==='theme');
   const useNames=!!q&&!female&&(names[0]?.rank===3||!terms.yes.length&&!terms.no.length);
   const cmp=compareItems(sort);
   if(useNames){
     for(const {rank,row} of names){
       const {e}=row.works[0];
       strong.push({e,person:row.id,value:e.rank+rank*20,hit:[],miss:[],near:[]});
     }
   }else if(!query||/^(?:女主角?|女生|妹子|女孩)$/.test(q)){
     for(const row of db.people.values()){
       if(female&&!row.target)continue;
       const {e}=female?row.target:row.works[0];strong.push({e,person:row.id,value:e.rank,hit:[],miss:[],near:[]});
     }
   }else if(q&&(terms.yes.length||terms.no.length)){
     for(const row of db.people.values()){
       let best;
       for(const {e,p} of row.works){
         if(female&&!heroine(p))continue;
         if(terms.no.some(t=>matchTerm(t,e,p,true,true)))continue;
         const cand=evaluate(e,p,terms,true);
         if(cand.unsupported||!cand.hit.length&&!cand.near.length&&terms.yes.length)continue;
         if(!best||cmp(cand,best)<0)best=cand;
       }
       if(best)(best.miss.length?loose:strong).push(best);
     }
   }
   return {strong:strong.sort(cmp),loose:bestClues(loose,terms).sort(cmp),terms:useNames?empty:terms};
 }
 return {make,find,similar};
})(typeof module!=='undefined'?require('./engine.js'):{clean,heroine,locked,evaluate,matchTerm,resolveTerms,compareItems,parseQuery,bestClues});
if(typeof module!=='undefined')module.exports=PersonSearch;

