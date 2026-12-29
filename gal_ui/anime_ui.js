'use strict';
let animeIndex,animeSession;
const animeCatalog=()=>animeIndex??=AnimeSearch.make(data.anime,catalog,TERMS);
function cancelAnime(){
 if(animeSession?.controller)animeSession.controller.abort();
 animeSession=null;
}
function animeButton(action,text,cls='lightPill',attr=''){
 return '<button type="button" data-act="animeAction" data-task="'+action+'" class="'+cls+'" '+attr+'>'+text+'</button>';
}
function runAnime(q,found){
 const a=animeCatalog(),rows=found||a.lookup(q);
 const s=animeSession={q,rows,choice:null,focus:'all',controller:null,manual:new Set()};
 showing=[];offset=0;soft=false;
 $('more').innerHTML='';$('scrollList').scrollTop=0;
 $('resultTitle').innerHTML='<div class="toolRow"><h2>动漫找女主</h2>'+animeButton('online',icon('search')+' 联网查找','linkBtn animeNet',q?'':'disabled')+'</div><p class="info" id="animeStatus" role="status"></p>';
 $('cards').innerHTML='<div id="animePanel"></div><div id="animeRecs"></div>';
 if(q&&rows.length===1)chooseAnime(rows[0]);
 else animeChoices(s);
 setAnimeStatus(!q?'试试下方的人物，或输入 Bangumi 角色编号。':!rows.length?'本地未找到同名人物。联网查找会向 Bangumi 发送姓名或编号。':rows.length===1?'来自本地 Bangumi 快照。可点选、补充特征，或联网查找同名角色。':'找到多个候选，请根据姓名和出演作品选择。');
}
function setAnimeStatus(msg){
 const node=$('animeStatus');
 if(node)node.textContent=msg;
}
function animeWorks(row){
 const titles=row[4].map(id=>animeCatalog().titles[id]).filter(Boolean);
 return titles.length?titles.slice(0,2).map(esc).join(' · '):'Bangumi 角色 #'+row[0];
}
function animeChoices(s){
 const rows=s.rows;
 $('animeRecs').innerHTML='';
 const options=rows.map((r,i)=>{
   const n=r[1]||r[2],label=r.live?'联网结果':r[5].length?r[5].length+' 项特征':'可补充特征';
   return animeButton('pick','<span class="aniMark">'+esc(Array.from(n)[0])+'</span><span class="aniNames"><b>'+esc(n)+'</b> <small>'+esc(n===r[2]?'#'+r[0]:r[2])+'</small><span>'+animeWorks(r)+'</span></span><span class="pill">'+label+'</span>'+icon('next'),'aniOption','data-pos="'+i+'"');
 }).join('');
 $('animePanel').innerHTML=options?'<div class="aniOptions">'+options+'</div>':'<div class="empty">'+icon('search')+'<h3>没找到这个动漫人物</h3><p>可以换个译名、输入角色页链接或编号，也可以直接用特征匹配。</p><div class="tags">'+animeButton('custom','自己填写特征')+animePrompts[0].slice(0,2).map(t=>keyword(t)).join('')+'</div></div>';
}
function chooseAnime(row){
 const s=animeSession,a=animeCatalog();
 s.choice=row;s.focus='all';s.manual=new Set(a.supplement(row));s.active=new Set([...row[5],...s.manual]);
 const name=row[1]||row[2],sub=row[1]&&row[1]!==row[2]?row[2]:'';
 const source=row.live?(row.fallback?'联网姓名 · 本地特征':'Bangumi 在线'):'Bangumi 快照';
 const srcLink=row[0]?animeButton('source',source+' '+icon('open'),'linkBtn animeSrc'):'';
 const change=s.rows.length>1?animeButton('choose',icon('back')+' 换一个人','linkBtn'):'';
 $('animePanel').innerHTML='<div class="aniHero"><div class="aniTop"><span class="aniMark">'+esc(Array.from(name)[0])+'</span><div class="aniNames"><h3>'+esc(name)+' <small>'+esc(sub)+'</small></h3>'+(row[0]?'<div class="aniWork">'+icon('book')+' '+animeWorks(row)+'</div>':'')+'</div><div class="aniLinks">'+srcLink+change+'</div></div>'+
 '<div class="aniEdit"><div id="aniFeatures"></div><form id="aniAdd"><input maxlength="70" type="text" aria-label="补充特征" placeholder="如 黑发、杂乱发、温柔" autocomplete="off"><button class="lightPill">＋ 添加</button>'+animeButton('reset','重置','linkBtn')+'</form><p class="aniHint" role="status" id="aniHint"></p></div></div>';
 $('aniAdd').onsubmit=ev=>{
   ev.preventDefault();
   if(s.controller){s.controller.abort();s.controller=null;document.querySelector('.animeNet').disabled=false;setAnimeStatus('保留了刚刚添加的本地特征。')}
   const input=ev.currentTarget.querySelector('input'),numbers=a.manual(input.value);
   if(!numbers.length){$('aniHint').textContent='没识别出标签，试试黑发、蓝瞳、女仆、毒舌、温柔或内敛。';return}
   for(const k of numbers){
     if(!row[5].includes(k))s.manual.add(k);
     s.active.add(k);
   }
   input.value='';if(s.focus!=='looks')s.focus='all';animeRefresh();
   $('aniHint').textContent='已选中 '+numbers.map(k=>a.rules[k].label).join('、')+'。';
 };
 animeRefresh();
}
function animeRefresh(){
 const s=animeSession,a=animeCatalog(),r=s.choice;
 const chips=(list,label,cls)=>!list.length?'':'<div class="aniTags '+cls+'"><b>'+label+'</b><div class="tags">'+list.map(k=>{
   const yes=s.active.has(k);
   return animeButton('feature',(yes?icon('check'):'＋')+esc(a.rules[k].label),'aniTag','aria-pressed="'+yes+'" data-key="'+k+'"');
 }).join('')+'</div></div>';
 $('aniFeatures').innerHTML=chips(r[5],'简介提取','')+chips([...s.manual].filter(k=>!r[5].includes(k)),'手动补充','added');
 $('aniHint').textContent=!r[5].length?'简介没有足够的特征。输入你喜欢的发型、性格或身份即可开始匹配。':s.active.size<2?'可用特征较少，补充一两项会更准。':'点标签可取消或恢复。简介提取可能有误，补充仅在本次搜索生效。';
 const list=a.rank(r,s.active,s.focus);
 const groups=[['all','综合'],['looks','外貌'],['personality','性格']];
 const buttons=groups.map(([v,n])=>animeButton('by',n,'','aria-pressed="'+(s.focus===v)+'" data-focus="'+v+'"')).join('');
 const clueHint=list.some(r=>r.near.length)?'黄色性格线索为组合推测，按较低权重计入排序。':'';
 const cards=list.map(item=>personCard({...item,animeLabels:item.matched.map(k=>a.rules[k].label)},true)).join('');
 const msg=!s.active.size?'请至少选择一项特征。':s.focus==='all'?'暂时没有符合的女主，可以调整上面的标签。':'当前没有可匹配的这一类特征。可以补充标签或切回综合。';
 let note=list.length?clueHint+'按命中比例和标签稀有度排序，同分优先显示玩过人数更多的作品。仅列主要女性角色，不保证有独立路线。':msg;
 let picker='';
 if(s.focus==='looks'){
   const hair=a.hairKey(s.active);
   if(!hair){
     note='先选一个发色，就能按发型、发长和瞳色找相似女主。';
     picker='<div class="tags" role="group" aria-label="补充发色">'+Object.values(Looks.colors).map(label=>
       animeButton('hair',label,'lightPill','data-key="'+a.byLabel.get(label)+'"')).join('')+'</div>';
   }else{
     note=appearanceNote(hair)+(hair.includes('+')?'多种发色需同时匹配，点上方标签可取消多选。':'');
     note+=list.length?'仅列主要女性角色，不保证有独立路线。':'暂时没有发色一致的女主。';
   }
 }
 $('animeRecs').innerHTML='<section class="rec"><div class="toolRow"><h3>'+icon('spark')+' 相似女主</h3><div class="focusTabs" aria-label="匹配依据">'+buttons+'</div></div><p class="info" role="status">'+note+'</p>'+picker+cards+'</section>';
 activateFaces($('animeRecs'));
}
async function onlineAnime(id=0){
 const s=animeSession,api=animeCatalog(),button=document.querySelector('.animeNet');
 if(!s||!s.q)return;
 s.controller?.abort();
 const controller=s.controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
 button.disabled=true;
 setAnimeStatus('正在从 Bangumi 读取公开角色资料…');
 const stale=()=>animeSession!==s||s.controller!==controller;
 try{
   const result=await AnimeSearch.remote(String(id||s.q),controller.signal);
   if(stale())return;
   const rows=result.map(api.fromApi).filter(Boolean);
   if(!rows.length){setAnimeStatus('Bangumi 没有返回可用角色，已保留当前内容。');return}
   const direct=id||AnimeSearch.parseID(s.q);
   if(!direct&&rows.length===1&&!result[0].summary){
     clearTimeout(timer);return onlineAnime(rows[0][0]);
   }
   if(direct&&rows[0][0]!==direct)throw Error('Unexpected character');
   if(direct||rows.length===1){
     if(rows[0][0]!==s.choice?.[0]){
       chooseAnime(rows[0]);
     }else{
       const prior=[...s.manual],removed=[...s.choice[5],...s.manual].filter(k=>!s.active.has(k));
       chooseAnime(rows[0]);
       for(const k of prior){s.manual.add(k);s.active.add(k)}
       for(const k of removed)s.active.delete(k);
       animeRefresh();
     }
     setAnimeStatus('已更新人物资料。特征来自公开简介或本地快照，可手动调整。');
   }else{
     s.rows=rows;animeChoices(s);
     setAnimeStatus('请选择 Bangumi 角色。在线结果可能包含游戏、漫画等其他类型的角色。');
   }
 }catch(err){
   if(!stale())setAnimeStatus('暂时无法访问 Bangumi，当前内容已保留。可以继续使用本地搜索或补充特征。');
 }finally{
   clearTimeout(timer);
   if(!stale()){s.controller=null;button.disabled=false}
 }
}
function animeAction(b){
 const s=animeSession;
 if(!s)return;
 const {task,pos,key,focus}=b.dataset;
 if(task==='online'){
   const raw=$('query2').value.trim();
   if(raw!==s.q){$('query').value=raw;showClear();run()}
   if(raw)onlineAnime();
   return;
 }
 if(s.controller){s.controller.abort();s.controller=null;document.querySelector('.animeNet').disabled=false;setAnimeStatus('已保留当前内容。')}
 switch(task){
   case 'choose':animeChoices(s);break;
   case 'pick':{
     const row=s.rows[+pos];chooseAnime(row);
     if(row.live)onlineAnime(row[0]);
     else setAnimeStatus('已选择本地角色。可以按需补充特征。');
     break;
   }
   case 'custom':chooseAnime([0,s.q||'我的参考人物','',[],[],[],0]);$('aniAdd').querySelector('input').focus();break;
   case 'reset':chooseAnime(s.choice);break;
   case 'hair':
     if(!s.choice[5].includes(+key))s.manual.add(+key);
     s.active.add(+key);animeRefresh();
     $('aniFeatures').querySelector('[data-key="'+key+'"]')?.focus({preventScroll:true});break;
   case 'feature':{
     const k=+key;
     if(s.active.has(k))s.active.delete(k);else s.active.add(k);
     animeRefresh();
     $('aniFeatures').querySelector('[data-key="'+k+'"]')?.focus({preventScroll:true});break;
   }
   case 'by':s.focus=focus;animeRefresh();$('animeRecs').querySelector('[aria-pressed=true]').focus({preventScroll:true});break;
   case 'source':{
     pending={url:'https://bgm.tv/character/'+s.choice[0]};
     $('warnBody').textContent='Bangumi 人物页可能涉及角色身份和剧情细节，确定要打开吗？';
     $('go').textContent='继续前往';modal('warning');break;
   }
 }
}
$('results').addEventListener('close',()=>{if(!$('results').open)cancelAnime()});

