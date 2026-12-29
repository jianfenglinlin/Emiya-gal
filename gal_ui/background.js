'use strict';
// 与搜索、收藏隔离。视频未开始播放前，始终能看到与它同尺寸的静态画面。
(()=>{
 const film=$('skyFilm'),scene=$('backdrop'),still=$('sky');
 if(!film.dataset.src)return;
 const motion=$('motionToggle'),fit=$('fitToggle'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const get=key=>{try{return localStorage.getItem('emiya-bg-'+key)}catch{return null}};
 const save=(key,val)=>{try{localStorage.setItem('emiya-bg-'+key,val)}catch{}};
 const label=(el,name,svg)=>{
   el.title=name;
   el.setAttribute('aria-label',name);
   el.innerHTML=icon(svg);
 };
 let full=get('fit')==='contain',enabled=!reduce.matches&&get('motion')!=='off';
 let failed=false,attempt=0,blur;
 film.muted=true;
 function layout(){
   if(full&&!blur){
     blur=still.cloneNode(false);
     blur.removeAttribute('id');
     blur.className='ambient';
     scene.prepend(blur);
   }
   scene.classList.toggle('contain',full);
   label(fit,full?'铺满屏幕':'显示完整背景',full?'cover':'contain');
 }
 function button(){
   label(motion,enabled?'暂停背景':'播放背景',enabled?'pause':'play');
 }
 function fallback(){
   failed=true;
   enabled=false;
   scene.classList.remove('playing');
   motion.hidden=true;
 }
 async function sync(){
   const id=++attempt;
   if(failed)return;
   if(!enabled||document.hidden||document.querySelector('dialog[open]')){
     film.pause();
     return;
   }
   if(!film.hasAttribute('src')){
     film.src=film.dataset.src;
     delete film.dataset.src;
   }
   try{await film.play()}catch(e){
     if(id!==attempt||failed)return;
     if(film.error||e.name==='NotSupportedError'){fallback();return}
     // 自动播放被系统阻止时保留首帧，允许用户主动点击播放。
     enabled=false;
     button();
   }
 }
 film.addEventListener('error',fallback);
 film.addEventListener('playing',()=>scene.classList.add('playing'));
 motion.onclick=()=>{
   enabled=!enabled;
   save('motion',enabled?'on':'off');
   button();sync();
 };
 fit.onclick=()=>{
   full=!full;
   save('fit',full?'contain':'cover');
   layout();
   notify(full?'显示完整背景':'背景铺满屏幕');
 };
 const onPreference=()=>{
   enabled=!reduce.matches&&get('motion')!=='off';
   button();sync();
 };
 if(reduce.addEventListener)reduce.addEventListener('change',onPreference);
 else reduce.addListener(onPreference);
 document.addEventListener('visibilitychange',sync);
 const watch=new MutationObserver(sync);
 document.querySelectorAll('dialog').forEach(dialog=>watch.observe(dialog,{attributes:true,attributeFilter:['open']}));
 layout();button();
 document.querySelector('.filmTools').hidden=false;
 sync();
})();
