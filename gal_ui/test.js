'use strict';
// 在解压的源码目录运行 node test.js。只读载入页面内的数据，不执行 HTML。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {search,parseQuery,makeIndex,TERMS}=require('./engine.js');
const file=process.argv[2]||path.join(__dirname,'..','卫宫家今天的GAL.html');
const html=fs.readFileSync(file,'utf8');
if(html.includes('<body class="cinema">')){
 const movie=html.match(/id="skyFilm" data-src="data:video\/mp4;base64,([A-Za-z0-9+/=]+)"([^>]*)>/);
 assert.ok(movie&&movie[2].includes('muted')&&movie[2].includes('loop')&&movie[2].includes('playsinline'));
 assert.equal(Buffer.from(movie[1],'base64').toString('ascii',4,8),'ftyp');
 assert.ok(html.includes('id="sky" src="data:image/')&&html.includes('media-src data:'));
 assert.ok(html.includes('id="motionToggle"')&&html.includes('id="fitToggle"'));
 console.log('内嵌视频、静态背景与控制按钮检查通过');
}
const data=JSON.parse(html.split('<script id="raw" type="application/json">')[1].split('</script>')[0]);
const ix=makeIndex(data);
assert.equal(new Set(ix.map(x=>x.g.bgm_id)).size,ix.length);
assert.ok(ix.length>0&&ix.every(e=>e.v.id===e.g.vn_id));
assert.equal(search(ix,'').strong.length,ix.length);
assert.equal(search(ix,'xxyyzznotfound8847').strong.length,0);
const example='我想攻略金发双马尾的妹妹';
assert.deepEqual(parseQuery(example).yes.map(x=>x.label),['金发','双马尾','妹妹']);
assert.deepEqual(parseQuery('青梅竹马，不要病娇').no.map(t=>t.label),['病娇']);
const matches=search(ix,example).strong;
const rj=ix.find(e=>e.g.bgm_id===231798);
if(rj){
    const hit=matches.find(x=>x.e===rj);
    assert.equal(hit?.person,'c66156');
    assert.equal(hit.hit.length,3);
    assert.equal(search(ix,'在原七海').strong[0].e.g.vn_id,'v22230');
    assert.ok(!search(ix,'金发妹妹 不要双马尾').strong.some(r=>r.e===rj));
    assert.equal(search(ix,'RIDDLE JOKER').strong[0].e.g.vn_id,'v22230');
}
const mock={...ix[0],vtags:new Set(['g3203','g875']),people:[
 {id:'p1',set:new Set(['i958','i5'])},{id:'p2',set:new Set(['i19'])}
]};
assert.equal(search([mock],example).strong.length,0);
assert.equal(search([mock],example).loose[0].hit.length,2);
mock.people[0].set.add('i19');
assert.equal(search([mock],example).strong.length,1);
mock.vtags.delete('g3203');
assert.equal(search([mock],example).strong.length,0);
const sorted=search(ix,'青梅竹马',{sort:'played'}).strong;
assert.ok(sorted.every((r,i)=>!i||sorted[i-1].e.g.played>=r.e.g.played));
const id=ix[0].g.bgm_id;
assert.deepEqual(search(ix,'',{favorites:new Set([id])}).strong.map(r=>r.e.g.bgm_id),[id]);
console.log('测试通过',ix.length,'条目',TERMS.length,'关键词',Object.keys(data.covers).length,'张缓存封面');
const P=require('./people.js');
const {RELATED,clean}=require('./engine.js');
const persons=P.make(data,ix);
const works=q=>search(ix,q).strong.map(x=>x.e.v.id);
for(const term of TERMS){
 assert.equal(parseQuery(term.label).yes[0]?.label,term.label,term.label);
 for(const id of term.traits.flat())assert.ok(/^i\d+$/.test(id));
 for(const id of term.tags.flat())assert.ok(/^g\d+$/.test(id));
}
for(const label of [...Object.keys(RELATED),...Object.values(RELATED).flat()])assert.ok(TERMS.some(t=>t.label===label),label);
for(const words of [['男娘','伪娘','男の娘','OTOKONOKO'],['出轨','劈腿','外遇','Infidelity'],['小三','第三者插足'],['背叛','背刺'],['剧情作','剧情向','重剧情']]){
 const [a,...b]=words;
 if(rj)assert.ok(works(a).length>0,a);
 for(const w of b)assert.deepEqual(works(w),works(a),w);
}
assert.equal(parseQuery('introduction').yes.length,0);
assert.deepEqual(parseQuery('青梅或者妹妹，不要病娇和出轨').groups.map(g=>g.map(t=>t.label)),[['青梅竹马','妹妹']]);
assert.deepEqual(parseQuery('青梅或者妹妹，不要病娇和出轨').no.map(t=>t.label),['病娇','出轨']);
const without=search(ix,'青梅竹马，不要出轨');
for(const r of [...without.strong,...without.loose])assert.ok(!r.e.allTags.has('g1380'));
const affair=search(ix,'小三');
assert.ok(affair.strong.every(r=>r.hit[0].label==='第三者插足'&&!r.near.length));
assert.ok(affair.loose.every(r=>r.near.length&&!r.hit.length));
if(rj){
 const who=q=>P.find(persons,q).strong[0].person;
 assert.equal(who('在原 七海'),'c66156');
 assert.equal(who('Nanami Arihara'),'c66156');
 assert.equal(who('金发双马尾的妹妹'),'c66156');
 const expected=P.similar(persons,'c66156');
 for(const q of ['像在原七海一样的女主','找一个类似在原七海的女主','在原七海同款','喜欢在原七海，有类似的女主吗']){
   assert.deepEqual(P.find(persons,q).strong.map(x=>x.person),expected.map(x=>x.person),q);
 }
 for(const focus of ['all','personality','looks']){
   const arr=P.similar(persons,'c66156',5,focus);
   assert.equal(arr.length,5);
   assert.equal(new Set(arr.map(x=>x.e.v.id)).size,5);
   for(const [i,x] of arr.entries()){
     assert.notEqual(x.e.v.id,'v22230');
     assert.ok(x.e.v.cast.some(a=>a[0]===x.person&&a[1]===0));
     assert.ok(x.shared.length>=2&&x.sim<=1&&x.sim>0&&(!i||arr[i-1].sim>=x.sim));
     for(const k of x.shared){
       assert.ok(persons.people.get('c66156').set.has(k)&&persons.people.get(x.person).set.has(k));
       if(focus==='looks')assert.ok(['i1','i35'].includes(data.traits[k][1]));
       if(focus==='personality')assert.ok(data.traits[k][1]==='i39'||k==='i406');
     }
   }
 }
}
console.log('通过同义词、排除、关联、人物匹配和相似度检查',persons.people.size,'个人物',new Set(TERMS.flatMap(t=>t.words.map(clean))).size,'种词形',Object.keys(data.portraits).length,'张缓存头像');
// 跨作品匹配以本地快照验证，联网测试注入固定响应，不依赖外部网络。
const Anime=require('./anime.js');
const anime=Anime.make(data.anime,persons,TERMS);
const labels=tags=>tags.map(x=>anime.rules[x].label);
const tags=anime.manual('黑色杂乱长发');
assert.deepEqual(new Set(labels(tags)),new Set(['黑发','长发','杂乱发']));
assert.deepEqual(new Set(parseQuery('黑色杂乱长发').yes.map(t=>t.label)),new Set(labels(tags)));
if(anime.idx.has(60525)){
 const seed=anime.lookup('曼城茶座')[0];
 assert.equal(seed[0],60525);
 for(const w of ['像曼城茶座一样的女主','赛马娘里的曼城茶座','Manhattan Café','マンハッタンカフェ','https://bgm.tv/character/60525','60525'])assert.equal(anime.lookup(w)[0][0],60525,w);
 assert.ok(seed[5].every(i=>i<anime.rules.length));
 const chosen=[...seed[5],...anime.supplement(seed)];
 for(const focus of ['all','personality','looks']){
   const rec=anime.rank(seed,chosen,focus);
   assert.ok(rec.length<=5&&rec.length>0);
   assert.equal(new Set(rec.map(x=>x.e.v.id)).size,rec.length);
   if(focus!=='personality'&&persons.people.has('c325')){
     const haru=rec.find(x=>x.person==='c325');
     assert.ok(haru);
     assert.ok(tags.every(t=>haru.matched.includes(t)));
   }
   for(const [i,item] of rec.entries()){
     assert.ok(!i||rec[i-1].sim>=item.sim);
     assert.ok(item.shared.every(k=>persons.people.get(item.person).set.has(k)));
     assert.ok(item.shared.every(k=>focus==='all'||(focus==='looks'?['i1','i35','i37','i38'].includes(data.traits[k][1]):data.traits[k][1]==='i39'||k==='i406')));
   }
 }
 assert.equal(anime.rank(seed,[]).length,0);
 assert.ok(anime.lookup('雷姆').length>1);
}
if(anime.idx.has(12393))assert.ok(!anime.rank(anime.idx.get(12393),anime.idx.get(12393)[5]).some(r=>r.person==='c6487'));
async function testRemote(){
 const x={id:999999,name:'テスト',infobox:[{key:'简体中文名',value:'测试角色'}],summary:'一头漆黑长发，十分认真。'};
 const search=await Anime.remote('测试角色',undefined,async (url,opt)=>{
   assert.ok(url.startsWith('https://api.bgm.tv/v0/search/characters?'));
   assert.equal(opt.method,'POST');assert.equal(opt.credentials,'omit');
   assert.equal(JSON.parse(opt.body).keyword,'测试角色');
   return {ok:true,json:async()=>({data:[x]})};
 });
 const item=anime.fromApi(search[0]);
 assert.equal(item[1],'测试角色');
 assert.deepEqual(labels(item[5]),['黑发','长发','认真']);
 assert.equal(anime.fromApi({...x,nsfw:true}),null);
 assert.equal((await Anime.remote('999999',undefined,async url=>({ok:url.endsWith('/characters/999999'),json:async()=>x})))[0].id,x.id);
 await assert.rejects(Anime.remote('test',undefined,async()=>({ok:false,status:503})));
 console.log('动画匹配与模拟接口测试通过',anime.idx.size,'条角色记录',anime.rules.length,'种特征');
}
testRemote().catch(e=>{console.error(e);process.exitCode=1});
// 热门性格、别名及推断边界。合成样本必须独立于实际数据中的作品标签。
const {spotlight,personalityClues}=require('./lexicon.js');
const traitTerm=name=>TERMS.find(t=>t.label===name);
for(const name of spotlight)assert.equal(parseQuery(name).yes[0].label,name);
for(const [name,...aliases] of [['腹黑','腹黒い','Haraguro'],['雌小鬼','メスガキ','mesugaki'],['天然黑','天然腹黑'],['白切黑','外白内黑']]){
 for(const alias of aliases)assert.deepEqual(parseQuery(alias).yes.map(t=>t.label),[name]);
}
const cheeky=traitTerm('雌小鬼');
assert.ok(['傲娇','萝莉'].every(x=>cheeky.suggest.includes(x)));
assert.ok(['天然黑','白切黑'].every(x=>traitTerm('腹黑').suggest.includes(x)));
assert.deepEqual(personalityClues(cheeky,new Set(['i217','i118'])),[]);
assert.equal(personalityClues(cheeky,new Set(['i406','i1053','i217'])).length,3);
const examplePerson=(id,...ids)=>({id,set:new Set(ids),full:new Set(ids),role:'primary',sex:'f',keys:[]});
const split={...mock,vtags:new Set(),allTags:new Set(),everyone:[],people:[examplePerson('a','i406','i1053'),examplePerson('b','i217')]};
for(const q of ['雌小鬼','雌小鬼 傲娇']){
 const r=search([split],q);
 assert.equal(r.strong.length+r.loose.length,0);
}
split.people[0].set.add('i217');
assert.equal(search([split],'雌小鬼 傲娇').loose[0].person,'a');
if(rj){
 const direct=search(ix,'雌小鬼').strong;
 assert.ok(direct.length&&direct.every(x=>x.e.vtags.has('g3472')&&!x.person));
 const candidates=P.find(persons,'雌小鬼');
 assert.equal(candidates.strong.length,0);
 assert.ok(candidates.loose.length&&candidates.loose.every(x=>x.near[0].combo&&personalityClues(cheeky,persons.people.get(x.person).set).length>=3));
 const filtered=P.find(persons,'傲娇不要雌小鬼').strong,skipIDs=new Set(candidates.loose.map(x=>x.person));
 assert.deepEqual(filtered.map(x=>x.person),P.find(persons,'傲娇').strong.filter(x=>!skipIDs.has(x.person)).map(x=>x.person));
 const black=P.find(persons,'腹黑').strong;
 assert.ok(black.length&&black.every(x=>persons.people.get(x.person).set.has('i1251')));
 for(const q of ['天然黑','白切黑','小恶魔学姐']){
   const {strong,loose}=P.find(persons,q);
   assert.ok(!strong.length&&loose.length&&loose.every(x=>x.near[0].combo));
   if(q==='小恶魔学姐')assert.ok(loose.every(x=>x.hit.some(h=>h.label==='学姐')));
 }
}
if(anime.idx.has(60525)){
 const names=['雌小鬼','天然黑','白切黑','腹黑','直球'];
 assert.deepEqual(new Set(labels(anime.manual(names.join('、')))),new Set(names));
 const inferred=anime.rank(anime.idx.get(60525),anime.manual('天然黑'),'personality');
 assert.ok(inferred.length&&inferred.every(x=>!x.matched.length&&x.near[0].wanted==='天然黑'&&x.near[0].combo));
}
console.log('通过热门性格、同一人物组合、排除及动漫特征测试',spotlight.length,'个快捷词');
// 外貌推荐必须精确匹配发色，不能用高分的其他特征抵消发色差异。
const Looks=require('./looks.js');
const palette=Object.keys(Looks.colors);
const hairOf=id=>palette.filter(k=>persons.people.get(id).set.has(k));
const exactHair=(rows,expected)=>{
 assert.ok(rows.length>0&&rows.length<=5);
 assert.equal(new Set(rows.map(x=>x.e.v.id)).size,rows.length);
 for(const [i,x] of rows.entries()){
   assert.deepEqual(hairOf(x.person),expected);
   assert.ok(expected.every(k=>x.shared.includes(k)));
   assert.ok(x.sim>0&&x.sim<=1&&(!i||rows[i-1].sim>=x.sim));
 }
};
assert.equal(Looks.colorKey(new Set(['i1256','i894','i5'])),'');
assert.equal(Looks.colorKey(new Set(['i10','i6'])),Looks.colorKey(new Set(['i6','i10'])));
const weights=Looks.plan(['i5','i19','i23','i110','i13','i968','i1682','i917'].map(k=>[k,k]));
for(const key of ['i19','i23','i110'])assert.ok(weights.score(['i5',key])>weights.score(['i5','i13','i968','i1682','i917']));
if(rj){
 const blondes=P.similar(persons,'c66156',5,'looks');
 exactHair(blondes,['i5']);
 assert.equal(blondes.length,5);
 const missing=[...persons.people.values()].find(p=>!hairOf(p.id).length);
 if(missing)assert.deepEqual(P.similar(persons,missing.id,5,'looks'),[]);
 const multi=persons.people.get('c6487');
 if(multi?.hair==='i6+i10'){
   const same=P.similar(persons,multi.id,5,'looks');
   exactHair(same,['i6','i10']);
   assert.ok(same.length<5);
 }
}
const demo=[0,'','',[],[],[],0];
assert.deepEqual(anime.rank(demo,anime.manual('长发、蓝瞳、眼镜'),'looks'),[]);
for(const [id,label] of Object.entries(Looks.colors)){
 const selected=anime.manual(label);
 assert.equal(anime.hairKey(selected),id,label);
 if(rj)exactHair(anime.rank(demo,selected,'looks'),[id]);
}
for(const [words,id] of [['粉红色长发','i8'],['灰色短发','i956'],['蓝色的短发','i7'],['酒红色长发','i1018'],['青绿发','i926'],['金色双马尾','i5']]){
 assert.equal(anime.hairKey(anime.extract(words)),id,words);
 assert.equal(anime.hairKey(anime.manual(words)),id,words);
}
const colorOnly=anime.fromApi({id:999998,name:'测试',infobox:[{key:'发色',value:'粉红色'},{key:'瞳色',value:'蓝色'}]});
assert.deepEqual(labels(colorOnly[5]),['粉发','蓝瞳']);
if(anime.idx.has(303)&&rj)exactHair(anime.rank(anime.idx.get(303),anime.idx.get(303)[5],'looks'),['i7']);
console.log('通过同发色、缺失发色、多色、外貌分组权重和手动补充测试',palette.length,'种发色');
