'use strict';
const $=id=>document.getElementById(id);
const data=JSON.parse($('raw').textContent), index=makeIndex(data), byId=new Map(index.map(e=>[e.g.bgm_id,e]));
$('raw').remove();
const esc=value=>String(value??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const icon=(name,extra='')=>'<svg class="ic '+extra+'" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const nf=v=>v==null?'—':Number(v).toLocaleString('zh-CN');
const format=(v,n=2)=>v==null?'—':Number(v).toFixed(n);
const vnScore=v=>v.rating_100==null?null:v.rating_100/10;
const val=v=>v==null||v===''?'暂无':v;
const title=e=>e.g.name_cn||(clean(e.v.titles['zh-Hans'])===clean(e.g.name)?e.g.name:e.v.titles['zh-Hans'])||e.g.name||e.v.title;
const charName=p=>p.names['zh-Hans']||p.names.ja||p.names.en||Object.values(p.names)[0]||p.id;
const plain=s=>String(s||'').replace(/\[(?:\/?(?:i|b|u|url|quote|spoiler|s|code|raw|summary)(?:=[^\]]*)?)\]/gi,'').trim();
const site=(e)=>[
  ['Bangumi','https://bgm.tv/subject/'+e.g.bgm_id],
  ['VNDB','https://vndb.org/'+e.g.vn_id],
  ['批评空间',e.g.egs_id?'https://erogamescape.org/~ap2/ero/toukei_kaiseki/game.php?game='+e.g.egs_id:'']
];
let favs=new Set(),canSave=true;
try{favs=new Set(JSON.parse(localStorage.getItem('emiya-favorites-v1')||'[]').filter(id=>byId.has(id)))}catch{canSave=false}
const prompts=[
 ['金发双马尾的妹妹','青梅竹马','傲娇学姐','黑长直'],
 ['腹黑','雌小鬼','天然黑','嘴硬心软'],
 ['银发傲娇','青梅竹马 校园','眼镜娘','女仆'],
 ['义妹','傲娇双马尾','纯爱 日常','柚子社']
];
const catalog=PersonSearch.make(data,index);
const personPrompts=[
 ['在原七海','丛雨','像丛雨一样的女主','傲娇学姐'],
 ['三司绫濑','朝武芳乃','牧濑红莉栖','元气学妹'],
 ['白切黑','小恶魔','反差萌','外冷内热'],
 ['类似丛雨的女主','女仆','温柔学姐','幼驯染']
];
const animePrompts=[
 ['曼城茶座','绫波丽','千反田爱瑠','时崎狂三'],
 ['御坂美琴','雷姆','芙莉莲','四宫辉夜'],
 ['后藤一里','中野三玖','晓美焰','喜多川海梦'],
 ['雪之下雪乃','牧濑红莉栖','远坂凛','五更琉璃']
];
let target='work';
let promptPage=0,mode='search',results,showing=[],offset=0,soft=false,sort='smart',pending=null,detailItem,tab='about';
const stateText=()=>canSave?'收藏保存在当前浏览器中。':'浏览器不允许本地存储，收藏仅在本次打开期间有效。';
const keyword=(s,cls='lightPill',symbol='')=>'<button class="'+cls+'" data-act="keyword" data-query="'+esc(s)+'">'+(symbol?icon(symbol):'')+esc(s)+'</button>';
function examples(){
  $('prompts').innerHTML=(target==='anime'?animePrompts:target==='person'?personPrompts:prompts)[promptPage].map((s,i)=>keyword(s,'suggest',['heart','spark','flower','tag'][i])).join('');
}
function notify(s){
 const t=$('toast');($('detail').open?$('detail'):$('results').open?$('results'):document.body).append(t);
 t.textContent=s;t.classList.add('active');clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.classList.remove('active'),2100);
}
function likeButton(e){
 const id=e.g.bgm_id,ok=favs.has(id);
 return '<button class="iconBtn like '+(ok?'on':'')+'" data-act="fav" data-id="'+id+'" aria-label="'+(ok?'取消收藏':'收藏')+'" aria-pressed="'+ok+'" title="'+(ok?'取消收藏':'收藏')+'">'+icon('heart')+'</button>';
}
function favorite(id){
 favs.has(id)?favs.delete(id):favs.add(id);
 try{localStorage.setItem('emiya-favorites-v1',JSON.stringify([...favs]))}catch{canSave=false}
 $('favN').textContent=favs.size||'';
 document.querySelectorAll('.like[data-id="'+id+'"]').forEach(x=>{let active=favs.has(id);x.classList.toggle('on',active);x.title=active?'取消收藏':'收藏';x.setAttribute('aria-label',x.title);x.setAttribute('aria-pressed',active)});
 if(mode==='favorites'&&$('results').open)run();
 if(!canSave)notify(stateText());
}
function poster(e){
 const imgs=e.v.images||[],id=e.g.bgm_id;
 const msg=imgs.length?'暂无封面':'封面已隐藏';
 return '<div class="cover" data-cover="'+id+'"><div class="fallback">'+icon('book')+'<strong>'+esc(title(e))+'</strong><small>'+msg+'</small></div></div>';
}
function activateCovers(root){
 root.querySelectorAll('.cover[data-cover]').forEach(el=>{
   let e=byId.get(+el.dataset.cover);el.removeAttribute('data-cover');
   let ids=e.v.images||[];
   if(!ids.length){el.title='缺少通过内容筛选的封面';return}
   const urls=ids.map(n=>data.covers[n]).filter(Boolean);
   for(const n of ids.slice(0,3))urls.push('https://t.vndb.org/cv/'+String(n%100).padStart(2,'0')+'/'+n+'.jpg');
   const img=new Image();img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.className='off';img.alt=title(e)+' 的封面';
   img.onload=()=>{img.classList.remove('off');el.querySelector('.fallback').hidden=true};
   img.onerror=()=>{if(urls.length)img.src=urls.shift();else{img.remove();el.title='网络不可用或图片暂时无法载入'}};
   el.append(img);img.src=urls.shift();
 });
}
function scores(e){
 const {g,v}=e;
 const stat=(label,s,unit)=>'<div class="stat"><span>'+label+'</span><b>'+s+'</b><small>/'+unit+'</small></div>';
 return '<div class="stats">'+stat('Bangumi',format(g.bgm_score,1),10)+stat('VNDB',format(vnScore(v)),10)+stat('批评空间 · 中位',g.median==null?'—':nf(g.median),100)+'</div>';
}
function links(e,guard){
 return '<div class="links">'+site(e).map(([label,url])=>url?
  '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" '+(guard?'data-act="external" data-id="'+e.g.bgm_id+'"':'')+'>'+label+icon('open')+'</a>':'<span class="disabled">批评空间暂无</span>').join('')+(guard?'<button class="openMore" data-act="view" data-id="'+e.g.bgm_id+'">详情'+icon('next')+'</button>':'')+'</div>';
}
function meta(e){
 const g=e.g;
 return '<div class="meta"><span>'+icon('people')+nf(g.played)+' 人玩过</span>'+(g.bgm_date?'<span>'+esc(g.bgm_date)+'</span>':'')+(g.brand?'<span>'+esc(g.brand)+'</span>':'')+'</div>';
}
function chips(item){
 if(!item.hit.length&&!item.miss.length&&!item.near?.length){
   return '<div class="tags">'+item.e.g.tags.filter(x=>!['Galgame','galgame','游戏','PC','ADV','AVG'].includes(x)&&!/^20\d\d$/.test(x)).slice(0,4).map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>';
 }
 return '<div class="tags">'+item.hit.map(t=>'<b class="matched" title="'+esc(t.src)+'">'+icon('check')+esc(t.label)+'<small> · '+esc(t.src.replace('角色 + 女主标签','女主标签'))+'</small></b>').join('')+(item.near||[]).map(n=>'<span class="related">'+(n.combo?esc(n.wanted)+'线索 · ':'关联 · ')+esc(n.via.join('、'))+'</span>').join('')+item.miss.filter(k=>!item.near?.some(n=>n.combo&&n.wanted===k)).map(k=>'<span class="missing">未命中 · '+esc(k)+'</span>').join('')+'</div>';
}
function card(item){
 const e=item.e,id=e.g.bgm_id;
 const intro=plain(e.g.summary)||plain(e.v.desc)||'暂无简介';
 return '<article class="result" data-id="'+id+'">'+poster(e)+'<div class="cardBody"><div class="line"><div><h3><button class="titleBtn" data-act="view" data-id="'+id+'">'+esc(title(e))+'</button></h3>'+meta(e)+'</div>'+likeButton(e)+'</div>'+chips(item)+scores(e)+'<p class="excerpt">'+esc(intro.slice(0,230))+'</p>'+links(e,true)+'</div></article>';
}
function modal(id){
 const node=$(id);if(!node.open)node.showModal();
}
function begin(q,kind='search'){
 if(kind==='favorites')setTarget('work');
 mode=kind;sort='smart';$('query2').value=q;
 if(kind==='search'){$('query').value=q;showClear()}
 run();modal('results');$('query2').focus({preventScroll:true});$('scrollList').scrollTop=0;
}
function run(relax=false,autoAnime=true){
 const q=$('query2').value.trim(),fav=mode==='favorites',persons=target==='person'&&!fav;
 if(!fav)mode=q?'search':'all';
 cancelAnime();
 if(target==='anime'&&!fav){runAnime(q);return}
 const byExample=!persons&&!fav&&/像|相似|类似|同款/.test(q)?PersonSearch.find(catalog,q):null;
 if(byExample?.anchor){
   results={...byExample,strong:byExample.strong.map(x=>({...x,hit:[{label:charName(data.chars[x.person]),src:'相似女主'},...x.shared.slice(0,4).map(k=>({label:dict.get(k)||data.traits[k][0],src:'共同特征'}))]}))};
 }else results=persons?PersonSearch.find(catalog,q,{sort}):search(index,q,{sort,favorites:fav?favs:null});
 if(autoAnime&&!fav&&q&&!results.strong.length&&!results.loose.length&&!results.terms.no.length&&q.length>=2){
   const found=animeCatalog().lookup(q,false);
   if(found.length){setTarget('anime');runAnime(q,found);return}
 }
 soft=relax&&!!results.loose.length||!results.strong.length&&!!results.loose.length;
 showing=soft?results.loose:results.strong;
 offset=0;
 const inferred=soft&&showing.some(x=>x.near?.some(n=>n.combo));
 const clueLabel=showing.some(x=>x.near?.some(n=>n.combo)&&x.miss.length>x.near.length)?'性格线索与部分匹配':'性格线索';
 const label=results.anchor?(persons?'相似女主':'相似女主的作品'):fav?'我的收藏':mode==='all'?persons?'全部人物':'全部作品':soft?(inferred?clueLabel:'部分匹配与关联'):persons?'人物结果':'搜索结果';
 const sortOptions=[['smart','综合推荐'],['played','玩过人数'],['bgm','Bangumi 评分'],['vn','VNDB 评分'],['egs','批评空间中位数']];
 let summary='';
 const {yes,no,groups,unknown}=results.terms;
 if(yes.length||no.length){
   summary=(yes.length?'已识别 '+groups.map(g=>g.map(x=>x.label).join(' 或 ')).join('、'):'')+(no.length?'　排除 '+no.map(x=>x.label).join('、'):'');
   if(unknown.length)summary+=' · 未识别 '+unknown.join('、');
   if(inferred)summary+=' · 黄色项是根据同一人的标签做的推测';
   else if(soft)summary+=' · 关联标签不能证明符合，灰色项未命中';
   else if(yes.filter(isRole).length>1)summary+=' · 按同一人物匹配';
   if(no.some(t=>t.clues&&!t.traits.length&&(persons||!t.tags.length)))summary+=' · 未单独标注的性格按组合线索排除';
   if(yes.some(t=>t.label==='雌小鬼'))summary+=persons?' · 作品标签无法单独确定人物':' · 女主标签只确认作品中有对应角色';
   if(yes.some(t=>t.label==='萝莉'))summary+=' · 萝莉只描述外形';
   if(persons&&yes.some(t=>t.kind==='story'))summary+=' · 剧情标签来自所属作品';
   if(persons&&yes.some(t=>t.kind==='relation'))summary+=' · 关系标签未必指向主人公';
   if(!persons&&!inferred&&yes.some(t=>t.kind==='theme'||isRole(t)))summary+=' · 人物身份不能保证独立路线';
 }else if(results.anchor)summary='与「'+charName(data.chars[results.anchor])+'」相似 · 按未标剧透的共同特征排序，仅显示其他作品的主要女性角色';
 else if(persons)summary='点击人物查看相似女主，或直接打开所属作品。只展示未标剧透的人物和特征。';
 else summary=fav?stateText():mode==='all'?'按 Bangumi 条目展示，共用同一 VNDB 作品的不同版本也会列出。':'按作品名、人物名或标签检索';
 const order=results.anchor?'<button class="lightPill" data-act="profile" data-person="'+results.anchor+'">查看原人物 '+icon('next')+'</button>':'<label class="sort"><span>排序</span><select aria-label="排序" id="order">'+sortOptions.map(([k,n])=>'<option value="'+k+'"'+(sort===k?' selected':'')+'>'+n+'</option>').join('')+'</select></label>';
 $('resultTitle').innerHTML='<div class="toolRow"><h2 aria-live="polite">'+label+' <span class="pill">'+nf(showing.length)+(persons?' 人':' 部')+'</span></h2>'+order+'</div><p class="info">'+esc(summary)+'</p>';
 const related=[...new Set(yes.flatMap(t=>t.suggest||[]))].filter(l=>![...yes,...no].some(t=>t.label===l)).slice(0,6);
 if(related.length){
   const jump=results.strong.length&&results.loose.length?'<button class="lightPill evidenceJump" data-act="soft">'+(soft?'看直接命中':'看关联结果')+icon('next')+'</button>':'';
   $('resultTitle').insertAdjacentHTML('beforeend','<div class="alsoSearch"><span>相关搜索</span>'+related.map(l=>keyword(l)).join('')+jump+'</div>');
 }
 if($('order'))$('order').onchange=e=>{sort=e.target.value;run(soft)};
 $('cards').innerHTML='';
 $('scrollList').scrollTop=0;
 addResults();
}
function addResults(){
 const cards=$('cards'),more=$('more'),persons=target==='person'&&mode!=='favorites';
 if(!showing.length){
   const empty=mode==='favorites'&&!favs.size;
   const hint=persons?'试试姓名的一部分、日文名、罗马字，或输入「金发 双马尾」。':'可以减少一个条件，或用作品原名、中文名再试一次。';
   cards.innerHTML='<div class="empty">'+icon(empty?'heart':'search')+'<h3>'+(empty?'收藏夹还是空的':'没有找到符合条件的'+(persons?'人物':'作品'))+'</h3><p>'+(empty?'在结果卡片右上角点爱心，就能把喜欢的作品放在这里。':hint)+'</p><div class="tags">'+(persons?personPrompts:prompts)[0].slice(0,3).map(x=>keyword(x)).join('')+'</div></div>';
   more.innerHTML='';return;
 }
 const part=showing.slice(offset,offset+5);
 cards.insertAdjacentHTML('beforeend',part.map(x=>persons?personCard(x):card(x)).join(''));
 offset+=part.length;
 if(persons&&showing.length===1&&!results.anchor&&!results.terms.yes.length&&!results.terms.no.length&&mode==='search'){
   const seed=showing[0].person;
   const rec=PersonSearch.similar(catalog,seed);
   if(rec.length)cards.insertAdjacentHTML('beforeend',recommendations(seed,rec));
 }
 activateCovers(cards);activateFaces(cards);
 more.innerHTML=(offset<showing.length?'<button class="neutral" data-act="more">再看 '+Math.min(5,showing.length-offset)+(persons?' 人 ':' 部 ')+icon('down')+'</button>':'')+(results.strong.length&&results.loose.length?'<button class="neutral" data-act="soft">'+(soft?'回到完全匹配':'看看部分匹配与关联')+'</button>':'')+(offset>5?'<button class="neutral" data-act="top">回到顶部</button>':'');
}
function ask(id,url='',selected=null){
 const item=selected||showing.find(x=>x.e.g.bgm_id===id);if(!item)return;
 if(url&&!site(item.e).some(([,u])=>u===url))return;
 pending={item,url};
 $('warnBody').textContent='《'+title(item.e)+'》'+(url?'的站外页面':'的详情页')+'可能包含角色身份、剧情转折和结局相关标签。'+(item.e.g.nsfw?'本作也标有成人内容。':'')+'确定要继续吗？';
 $('go').textContent=url?'继续前往':'查看详情';modal('warning');
}
function confirmOpen(){
 const next=pending;if(!next)return;
 pending=null;$('warning').close();
 if(next.url){window.open(next.url,'_blank','noopener,noreferrer');return}
 detailItem=next.item;tab='about';showDetail();
}
const field=(pairs)=>'<dl>'+pairs.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(val(v))+'</dd>').join('')+'</dl>';
const block=(heading,body)=>'<section class="block"><h3>'+esc(heading)+'</h3>'+body+'</section>';
const txt=s=>'<p class="text">'+esc(plain(s)||'暂无简介')+'</p>';
const spoilLabel=n=>['无标记','轻微剧透','重大剧透'][n]||'未分级';
const roleCN={i36:'人物特征',i42:'路线信息',i41:'技能',i1:'发型及发色',i35:'眼睛',i37:'服饰',i38:'随身物品',i39:'性格',i40:'身份及关系'};
const dict=new Map();
for(const t of TERMS)if(t.traits.length===1)for(const id of t.traits[0])if(!dict.has(id))dict.set(id,t.label);
for(const [k,v] of Object.entries({i956:'灰发',i11:'白发',i444:'前辈',i445:'后辈',i294:'亲姐妹',i413:'非血缘姐妹',i958:'妹妹',i959:'姐姐',i248:'外向',i62:'校服',i22:'长发',i23:'长及腰部',i30:'直发',i218:'现代傲娇',i365:'传统傲娇',i515:'友善',i2443:'开朗',i250:'害羞',i76:'努力',i443:'同班同学',i78:'学生',i1136:'同父或同母姐妹'}))dict.set(k,v);
for(const [k,v] of Object.entries(CN))dict.set(k,v);
for(const [k,v] of Object.entries(Looks.colors))dict.set(k,v);
function castContent(item){
 const e=item.e,people=e.v.cast.slice();
 if(item.person&&!people.some(x=>x[0]===item.person)){
   const x=e.v.people.find(x=>x[0]===item.person);
   if(x)people.push(x);
 }
 people.sort((a,b)=>Number(b[0]===item.person)-Number(a[0]===item.person));
 const hint='<p class="tip">这里列出 VNDB 标为主要角色的女性及本次选中的人物。关系特征有时指向其他角色，个人路线及具体版本请在来源页确认。匹配时已跳过带剧透标记的特征。</p>';
 return hint+(people.length?people.map(([id,sp],idx)=>{
   const p=data.chars[id],chosen=item.person===id;
   let body='';
   for(const [group,cn] of Object.entries(roleCN)){
     const list=p.t.filter(([tid])=>data.traits[tid][1]===group);
     if(!list.length)continue;
     body+='<p class="muted">'+cn+'</p><div class="tags block">'+list.map(([tid,s])=>'<span title="'+esc(data.traits[tid][0])+'">'+esc(dict.get(tid)||data.traits[tid][0])+(s?' · '+spoilLabel(s):'')+'</span>').join('')+'</div>';
   }
   return '<details class="'+(chosen?'matchedPerson':'')+'" '+(idx===0?'open':'')+'><summary>'+esc(charName(p))+(chosen?'　<span class="pill">特征命中</span>':'')+(sp?' · '+spoilLabel(sp):'')+'</summary><p class="info">'+esc([...new Set(Object.values(p.names))].join(' / '))+'</p>'+body+'<a class="linkBtn" rel="noreferrer" target="_blank" href="https://vndb.org/'+id+'">VNDB 角色页 '+icon('open')+'</a></details>';
 }).join(''):'<p class="info">这部作品尚无可显示的主要女性角色资料。</p>');
}
function tagContent(e){
 let html=block('Bangumi 标签','<div class="tags">'+e.g.tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>');
 html+='<p class="tip">下表为本地汇总的 VNDB 标签投票均值及票数。剧透等级保守取最高标记。可展开查看全部标签。</p>';
 for(const [kind,label] of [['cont','内容'],['tech','技术与玩法'],['ero','成人内容']]){
   let list=e.v.tags.filter(([id])=>data.tags[id][1]===kind);
   if(!list.length)continue;
   html+='<details '+(kind==='cont'?'open':'')+'><summary>'+label+' · '+list.length+'</summary><table><thead><tr><th>VNDB 标签</th><th>均值</th><th>票数</th><th>剧透</th></tr></thead><tbody>'+list.map(([id,avg,n,sp])=>'<tr><td><a rel="noreferrer" target="_blank" href="https://vndb.org/'+id+'">'+esc(data.tags[id][0])+'</a></td><td>'+format(avg)+'</td><td>'+n+'</td><td>'+spoilLabel(sp)+'</td></tr>').join('')+'</tbody></table></details>';
 }
 return html;
}
function sourceContent(e){
 let {g,v}=e;
 const a=block('Bangumi',field([['条目 ID',g.bgm_id],['原名',g.name],['中文名',g.name_cn],['发售日',g.bgm_date],['评分 / 10',g.bgm_score],['玩过人数',nf(g.played)],['成人标记',g.nsfw?'有':'无'],['原始跨站链接 ID',g.links.flat().join('、')],['关联来源',g.provenance],['关联检查',g.note]]));
 const b=block('VNDB',field([['作品 ID',v.id],['发行版 ID',g.release_id],['标题',v.title],['原名',v.alt],['发售日',v.released],['别名',v.alias],...Object.entries(v.titles).map(([k,s])=>['标题 · '+k,s]),['加权评分 / 100',v.rating_100],['平均分 / 100',v.average_100],['评分数',nf(v.votes)],['游玩时长',v.minutes?nf(v.minutes)+' 分钟':'暂无'],['数据来源',v.source],['导入时间',v.fetched]]));
 const h=block('批评空间 · ErogameScape',g.egs_id?field([['条目 ID',g.egs_id],['游戏名',g.eTitle],['品牌',g.brand],['发售日',g.eDate],['中位数 / 100',g.median],['平均分 / 100',g.mean],['评分数 count',nf(g.eVotes)],['总记录数 allcount',nf(g.allcount)],['导入时间',g.eTime]]):'<p class="tip">没有匹配的批评空间条目。</p>');
 return a+b+h+'<details><summary>本地原始字段 · JSON</summary><pre>'+esc(JSON.stringify({game:g,vndb:{...v,tags:v.tags.map(([id,mean_vote,n_votes,spoiler])=>({id,name:data.tags[id][0],category:data.tags[id][1],mean_vote,n_votes,spoiler})),cast:v.cast.map(([id,sp])=>({id,spoiler:sp,names:data.chars[id].names,traits:data.chars[id].t.map(([tid,s])=>[tid,...data.traits[tid],s])}))}},null,2))+'</pre></details>';
}
function showPane(){
 const {e,person,hit}=detailItem,{g,v}=e;
 let content='';
 if(tab==='about'){
   if(person)content+=block('关联人物','<button class="lightPill" data-act="tab" data-tab="cast">'+esc(charName(data.chars[person]))+icon('next')+'</button><p class="info">角色特征与女主标签供筛选参考，具体路线以游戏版本为准。</p>');
   content+=block('Bangumi 简介',txt(g.summary))+block('VNDB 简介',txt(v.desc));
   content+=block('发行与时长',field([['制作品牌',g.brand],['发售日',g.bgm_date],['VNDB 时长',v.minutes?Math.floor(v.minutes/60)+' 小时 '+v.minutes%60+' 分钟':'暂无'],['版本说明',g.note]]));
 }else if(tab==='cast')content=castContent(detailItem);
 else if(tab==='tags')content=tagContent(e);
 else content=sourceContent(e);
 $('pane').innerHTML=content;
 $('detailData').querySelectorAll('.tabs button').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-pressed',b.dataset.tab===tab)});
}
function showDetail(){
 const {e}=detailItem,{g,v}=e;
 $('detailBack').textContent=$('profile').open?'返回人物':'返回列表';
 const tabs=[['about','简介'],['cast','主要角色 '+(v.cast.length+Number(!!detailItem.person&&!v.cast.some(x=>x[0]===detailItem.person)))],['tags','作品标签 '+(v.tags.length+g.tags.length)],['source','三站数据']];
 $('detailName').textContent=title(e);
 $('detailData').innerHTML='<div class="overview">'+poster(e)+'<div class="cardBody"><div class="line"><div><h2>'+esc(title(e))+'</h2>'+(g.name===title(e)?'':'<p class="muted">'+esc(g.name)+'</p>')+meta(e)+'</div>'+likeButton(e)+'</div>'+chips(detailItem)+scores(e)+links(e,false)+'<p class="tip">玩过人数来自 Bangumi。批评空间均分 '+format(g.mean)+'，评分数 '+nf(g.eVotes)+'。不同版本可能共用 VNDB 评分。</p></div></div><nav class="tabs">'+tabs.map(([k,t])=>'<button data-act="tab" data-tab="'+k+'">'+t+'</button>').join('')+'</nav><div id="pane"></div>';
 showPane();modal('detail');$('detailData').scrollTop=0;activateCovers($('detailData'));
}
function help(){
 const group=(label,list)=>'<h3>'+label+'</h3><div class="tags">'+list.map(t=>keyword(t.label)).join('')+'</div>';
 $('guideData').innerHTML=group('热门性格',spotlight.map(label=>({label})))+'<p class="personTip">试试「腹黑学姐」「天然黑」「雌小鬼」或「毒舌但不要傲娇」。粉色带勾的标签有明确记录，黄色性格线索来自同一个人的特征组合。傲娇和萝莉是关联搜索，单独出现时不会判为雌小鬼。萝莉在这里只表示外形。</p><p>右侧切换到「动漫」，输入「曼城茶座」或「绫波丽」。工具从 Bangumi 动画角色资料里提取特征，你可以取消或补充标签。同名人物按出演作品区分。选中条件越少，结果越宽泛。点击「联网查找」才向 Bangumi 发送角色名或编号，联网结果也可能包含其他类型的角色。</p><p>切换到「人物」，搜「在原七海」查看人物档案和相似女主，也可以直接输入「像丛雨一样的女主」。人物模式按个人特征查询，剧情条件使用她所在的作品。人物关系未必指向主角。</p><p>在「作品」模式写一句想玩的类型，或直接搜作品名、角色名。例如「金发双马尾的妹妹」「傲娇学姐，不要病娇」。点击下面的词可以直接试搜。</p><p>男娘和伪娘是同义词。小三和三角恋只是相关概念，部分匹配单独列出。用「或」任选其一，用「不要」排除已标记内容，直接排除时也检查剧透标签。没有独立标签的性格会按公开组合线索排除。缺标的内容可能漏过。未识别的描述不参与排序。多个角色特征需要同一个主要女性角色符合。妹妹、学姐、青梅竹马等关系还需 VNDB 的对应女主标签。作品级标签单独显示，主要角色不保证有个人路线。</p><p>「萌系」等风格按站点标签近似匹配。综合推荐参考匹配证据、三站评分和玩过人数。每次显示 5 部，条件搜索会合并共用同一 VNDB 编号的版本。</p><p>默认在本地搜索。'+stateText()+'少量示例封面与头像已内置，其他图片联网从 VNDB 加载。缺图或内容标记较高时使用占位图。详情和站外链接可能包含剧透与成人内容。</p>'+group('角色关系',TERMS.filter(t=>t.kind==='relation'))+group('其他角色特征',TERMS.filter(t=>t.kind==='person'&&!spotlight.includes(t.label)))+group('更多人物主题',TERMS.filter(t=>t.kind==='theme'))+group('题材与偏好',TERMS.filter(t=>t.kind==='story'))+'<h3>数据来源</h3><p>Bangumi · VNDB · ErogameScape。本站仅读取本地快照，数据可能随时间变化。</p>';
 modal('guide');$('guideData').scrollTop=0;
}
function showClear(){$('homeSearch').querySelector('.clear').hidden=!$('query').value}
$('query').oninput=showClear;
$('homeSearch').onsubmit=ev=>{ev.preventDefault();const q=$('query').value.trim();begin(q,q?'search':'all')};
$('again').onsubmit=ev=>{ev.preventDefault();const q=$('query2').value.trim();if(mode!=='favorites'){$('query').value=q;showClear()}run()};
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-act]');
 if(!b){
   if(event.target.closest('.sharedList'))return;
   if(window.getSelection()?.toString())return;
   const row=event.target.closest('.personCard');
   if(row){openProfile(row.dataset.person,+row.dataset.id);return}
   let card=event.target.closest('.result');if(card&&!window.getSelection()?.toString())ask(+card.dataset.id);
   return;
 }
 const {act,id,query}=b.dataset;
 switch(act){
  case 'clear':$('query').value='';showClear();$('query').focus();break;
  case 'all':setTarget('work');begin('','all');break;
  case 'favs':begin('','favorites');break;
  case 'fav':favorite(+id);break;
  case 'help':help();break;
  case 'swap':promptPage=(promptPage+1)%prompts.length;examples();break;
  case 'keyword':if($('guide').open){$('guide').close();if(target!=='person')setTarget('work')}begin(query);break;
  case 'animeAction':animeAction(b);break;
  case 'profile':openProfile(b.dataset.person,+id);break;
  case 'focus':setFocus(b);break;
  case 'backPerson':backProfile();break;
  case 'workFromPerson':showWork(+id,b.dataset.person);break;
  case 'more':addResults();break;
  case 'top':$('scrollList').scrollTo({top:0,behavior:'smooth'});break;
  case 'soft':run(!soft);break;
  case 'close':b.closest('dialog').close();break;
  case 'view':ask(+id);break;
  case 'external':event.preventDefault();ask(+id,b.getAttribute('href'));break;
  case 'confirm':confirmOpen();break;
  case 'tab':tab=b.dataset.tab;showPane();$('detailData').querySelector('.tabs').scrollIntoView({block:'nearest'});break;
 }
});
for(let dlg of document.querySelectorAll('dialog')){
 dlg.addEventListener('click',e=>{
   if(e.target!==dlg)return;
   const b=dlg.getBoundingClientRect();
   if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dlg.close();
 });
}
$('warning').onclose=()=>{if(!$('warning').open)pending=null};
$('detail').onclose=()=>{if($('detail').open)return;$('detailData').textContent='';detailItem=null};
$('total').textContent=nf(index.length);
$('favN').textContent=favs.size||'';
examples();

