'use strict';
function setTarget(next){
 target=next;
 const person=target==='person',anime=target==='anime';
 $('searchType').value=$('searchType2').value=next;
 $('query').placeholder=anime?'输入动漫人物名，如「曼城茶座」':person?'试试「在原七海」或「像丛雨」':'试试「想攻略金发双马尾的妹妹」';
 $('query').setAttribute('aria-label',anime?'搜索动画人物或 Bangumi 角色编号':person?'搜索人物姓名或特征':'搜索游戏或角色特征');
 $('query2').placeholder=anime?'动漫人物名或 BGM 编号':person?'输入人物名或特征':'输入角色关键词或作品名';
 document.querySelector('.searchSubmit span').textContent=anime?'找相似':person?'找人物':'找游戏';
 document.querySelector('.motto').textContent=anime?'从喜欢的动漫角色，找到心动的女主':person?'从喜欢的她，遇见相似的她':'今天，想和怎样的她相遇？';
 promptPage=0;examples();
}
$('searchType').onchange=ev=>{setTarget(ev.target.value);$('query').focus()};
$('searchType2').onchange=ev=>{
 setTarget(ev.target.value);mode='search';sort='smart';
 $('query').value=$('query2').value;showClear();run(false,false);$('query2').focus();
};
const face=id=>'<div class="face" data-face="'+id+'"><span>'+icon('flower')+esc(Array.from(charName(data.chars[id]))[0])+'</span></div>';
function activateFaces(root){
 for(const el of root.querySelectorAll('[data-face]')){
   const p=data.chars[el.dataset.face],n=p.pic;
   el.removeAttribute('data-face');
   if(!n)continue;
   const img=new Image();
   img.referrerPolicy='no-referrer';img.alt=charName(p);img.decoding='async';
   img.onload=()=>{el.querySelector('span').hidden=true;img.className='ready'};
   img.onerror=()=>{img.remove();el.title='头像暂不可用'};
   el.append(img);
   img.src=data.portraits?.[n]||'https://t.vndb.org/ch/'+String(n%100).padStart(2,'0')+'/'+n+'.jpg';
 }
}
function traitChips(ids,limit=Infinity){
 const visible=ids.filter(k=>dict.has(k)),rest=ids.filter(k=>!dict.has(k));
 const seen=new Set(),list=[];
 for(const id of [...visible,...rest]){
   const en=data.traits[id][0],cn=dict.get(id)||en;
   if(seen.has(cn))continue;
   seen.add(cn);list.push('<span title="'+esc(en)+'">'+esc(cn)+'</span>');
   if(list.length>=limit)break;
 }
 return list.join('');
}
function otherNames(p){
 return [...new Set(Object.values(p.names))].filter(x=>clean(x)!==clean(charName(p))).map(esc).join(' · ');
}
function personCard(item,compact=false){
 const {e,person:id,shared}=item,row=catalog.people.get(id),p=data.chars[id],ch=esc(charName(p));
 const attrs=' data-person="'+id+'" data-id="'+e.g.bgm_id+'"';
 const tags=shared||row.features;
 const extra=item.hit.length||item.miss.length||item.near?.length?chips(item):'';
 const text=item.animeLabels?(item.animeLabels.length?'命中 '+item.animeLabels.length+' / '+item.total+' 项':'组合线索'):shared?'共同特征 '+shared.length+' 项':row.works.find(w=>w.e===e)?.p.role==='main'?'主人公':'主要角色';
 const profile='<button class="linkBtn" data-act="profile"'+attrs+'>'+(compact?'人物档案':'查看档案与相似女主')+icon('next')+'</button>';
 return '<article class="personCard'+(compact?' compact':'')+'"'+attrs+'>'+face(id)+'<div class="pcMain"><div class="pcTitle"><h3><button class="titleBtn" data-act="profile"'+attrs+'>'+ch+'</button></h3><span class="pill">'+text+'</span></div>'+
 (!compact&&otherNames(p)?'<div class="otherName">'+otherNames(p)+'</div>':'')+
 '<button data-act="workFromPerson"'+attrs+' class="gameName" title="查看作品">'+icon('book')+esc(title(e))+'</button>'+
 extra+(item.animeLabels?'<div class="tags animeMatched">'+item.animeLabels.map(x=>'<span>'+icon('check')+esc(x)+'</span>').join('')+'</div>':tags.length?'<div class="tags">'+traitChips(tags,compact?5:7)+'</div>':'')+
 (!item.animeLabels&&shared?.length>(compact?5:7)?'<details class="sharedList"><summary>查看全部共同特征</summary><div class="tags">'+traitChips(shared)+'</div></details>':'')+
 '</div><div class="pcActions">'+profile+'<button class="linkBtn workJump" data-act="workFromPerson"'+attrs+'>查看作品'+icon('next')+'</button></div></article>';
}
function showWork(gid,id){
 const e=byId.get(gid);
 if(!catalog.people.get(id)?.works.some(w=>w.e===e))return;
 ask(gid,'',{e,person:id,hit:[{label:charName(data.chars[id]),src:'关联人物'}],miss:[],near:[]});
}
const trail=[];
function openProfile(id,gid,back=false){
 const row=catalog.people.get(id);
 if(!row)return;
 const p=data.chars[id],work=row.works.find(w=>w.e.g.bgm_id===gid)||row.works[0],e=work.e;
 const area=$('profileData'),dlg=$('profile');
 if(!dlg.open)trail.length=0;
 if(!back){
   if(trail.length)trail.at(-1).top=area.scrollTop;
   trail.push({id,gid,top:0});
 }
 dlg.querySelector('.bar span').textContent=trail.length>1?'上一位':'返回列表';
 const others=row.works.filter(w=>w!==work);
 const workButton=w=>'<button class="gameName" data-act="workFromPerson" data-id="'+w.e.g.bgm_id+'" data-person="'+id+'">'+icon('book')+esc(title(w.e))+'</button>';
 const more=others.length?'<details class="appears"><summary>其他收录条目 · '+others.length+'</summary><div>'+others.map(workButton).join('')+'</div></details>':'';
 const rec=PersonSearch.similar(catalog,id);
 const tags=[...row.set].sort((a,b)=>(catalog.importance.get(b)||0)-(catalog.importance.get(a)||0));
 const groups=[['性格',['i39']],['身份与关系',['i40']],['外貌',['i1','i35']],['服饰与物品',['i37','i38']],['其他',[]]];
 let traits='';
 for(const [label,keys] of groups){
   const ids=tags.filter(k=>keys.length?keys.includes(data.traits[k][1]):!groups.some(g=>g[1].includes(data.traits[k][1])));
   if(ids.length)traits+='<div class="traitLine"><strong>'+label+'</strong><div class="tags">'+traitChips(ids)+'</div></div>';
 }
 const body='<div class="identity">'+face(id)+'<div class="who"><h2>'+esc(charName(p))+'</h2><p class="otherName">'+otherNames(p)+'</p>'+workButton(work)+'<div class="tags">'+traitChips(row.features,7)+'</div></div><button class="primary" data-act="workFromPerson" data-id="'+e.g.bgm_id+'" data-person="'+id+'">查看作品 '+icon('next')+'</button></div>'+
 more+(tags.length?'<details class="traits"><summary>展开人物标签 · '+tags.length+'</summary>'+traits+'</details>':'')+
 recommendations(id,rec,trail.at(-1).focus);
 area.innerHTML=body;activateFaces(area);modal('profile');
 dlg.querySelector('.bar .linkBtn').focus({preventScroll:true});area.scrollTop=trail.at(-1).top;
}
function appearanceNote(key){
 return '只看同发色（'+esc(Looks.colorText(key))+'），优先匹配发型、发长和瞳色。';
}
function recommendations(id,rec,focus='all'){
 const filters=[['all','综合'],['personality','性格'],['looks','外貌']];
 const current=focus==='all'?rec:PersonSearch.similar(catalog,id,5,focus);
 const tabs=filters.map(([k,v])=>'<button data-act="focus" data-focus="'+k+'" aria-pressed="'+(focus===k)+'">'+v+'</button>').join('');
 const hair=catalog.people.get(id).hair;
 const note=focus==='all'?'优先考虑性格和身份关系，兼顾外貌。':focus==='looks'?(hair?appearanceNote(hair):'外貌推荐需要明确的发色。'):'只比较性格特征。';
 const empty=focus!=='looks'?'可用的共同特征不足，暂时没有合适的推荐。':hair?'没有发色一致且具备足够共同特征的女主。':'这位角色的公开发色资料不足。可切换到「综合」或「性格」。';
 return '<section class="rec" data-source="'+id+'"><div class="toolRow"><h3>'+icon('spark')+' 相似女主</h3><div class="focusTabs" aria-label="相似度依据">'+tabs+'</div></div><p class="info">'+note+'只列出其他作品的主要女性角色，不保证有独立路线。</p><div class="recList">'+
 (current.length?current.map(x=>personCard(x,true)).join(''):'<p class="tip">'+empty+'</p>')+'</div></section>';
}
function setFocus(btn){
 const rec=btn.closest('.rec'),id=rec.dataset.source,key=btn.dataset.focus;
 if(btn.getAttribute('aria-pressed')==='true')return;
 if(rec.closest('#profileData'))trail.at(-1).focus=key;
 const wrap=rec.parentElement;
 rec.outerHTML=recommendations(id,PersonSearch.similar(catalog,id),key);
 activateFaces(wrap);
 wrap.querySelector('.focusTabs button[aria-pressed=true]').focus({preventScroll:true});
}
function backProfile(){
 if(trail.length<=1){$('profile').close();return}
 trail.pop();const last=trail.at(-1);openProfile(last.id,last.gid,true);
}
$('profile').onclose=()=>{if(!$('profile').open){trail.length=0;$('profileData').textContent=''}};
$('profile').addEventListener('cancel',e=>{if(trail.length>1){e.preventDefault();backProfile()}});

