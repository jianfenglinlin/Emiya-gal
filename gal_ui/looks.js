'use strict';
// 两个「外貌」入口共用此规则。发色只认具体的 VNDB 颜色，不用假发、挑染等属性替代颜色。
const Looks=(()=>{
 const colors={i4:'黑发',i5:'金发',i6:'棕发',i7:'蓝发',i8:'粉发',i9:'紫发',i10:'红发',
   i11:'白发',i50:'绿发',i956:'灰发',i919:'青发',i926:'青绿发',i1018:'酒红发',i1305:'橙发'};
 const ids=Object.keys(colors);
 // 严格比较公开发色集合，单色不混入双色。标签顺序不影响匹配。
 function colorKey(set){
   const found=ids.filter(id=>set.has(id));
   // 有「多色」标记却只记录一个颜色时，资料不足，不能当作单色。
   return set.has('i894')&&found.length<2?'':found.join('+');
 }
 const colorText=key=>key?key.split('+').map(id=>colors[id]).join('＋'):'';
 const lengths=new Set(['i29','i26','i22','i23','i1198','i2414']);
 const eyes=new Set('i53 i108 i109 i110 i111 i112 i113 i114 i115 i117 i727 i906 i921 i927 i605 i934'.split(' '));
 const cuts=new Set(('i16 i17 i18 i19 i20 i21 i27 i28 i426 i850 i952 i997 i1276 i1285 i1436 i1437 '+
   'i1570 i1571 i1572 i1686 i2124 i2382 i2383 i2399 i2405 i2928 i3128 i3335 i3404 i614 i740 i801 i3905').split(' '));
 const texture=new Set(['i24','i30','i859','i3129']);
 const bangs=new Set('i13 i14 i25 i564 i638 i968 i969 i1021 i1090 i1091 i1092 i1095 i3163 i3865'.split(' '));
 // 发色先筛选。分组分配固定分值，避免许多零碎标签挤掉发长和瞳色。
 const points={color:50,cut:16,length:12,eyes:12,texture:5,bangs:3,detail:2};
 const group=id=>colors[id]?'color':lengths.has(id)?'length':eyes.has(id)?'eyes':cuts.has(id)?'cut':
   texture.has(id)?'texture':bangs.has(id)?'bangs':'detail';
 // 输入 [检索键, 代表特征]，动漫特征可对应多个 VNDB 编号。只计入参考人物有记录的维度。
 function plan(pairs){
   const buckets=new Map();
   for(const [key,id] of pairs){
     const g=group(id);
     if(!buckets.has(g))buckets.set(g,[]);
     buckets.get(g).push(key);
   }
   const keys=[],weights=new Map();
   let total=0;
   for(const [g,n] of Object.entries(points)){
     const bucket=buckets.get(g);
     if(!bucket)continue;
     total+=n;
     for(const key of bucket){keys.push(key);weights.set(key,n/bucket.length)}
   }
   const score=matched=>total?Math.min(1,matched.reduce((v,k)=>v+weights.get(k),0)/total):0;
   return {keys,score};
 }
 return {colors,colorKey,colorText,plan};
})();
if(typeof module!=='undefined')module.exports=Looks;
