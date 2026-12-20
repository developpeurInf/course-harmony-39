/**
 * Script injecté dans la fenêtre d'aperçu de l'exam : met l'énoncé en pages A4 (aperçu fidèle,
 * impression sans en-têtes du navigateur) et produit un vrai fichier PDF (html-to-image + jsPDF, servis depuis /vendor).
 */
export const PDF_SCRIPT = String.raw`(function(){
var VENDOR=window.__VENDOR__;
function load(src){return new Promise(function(ok,ko){var s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=ko;document.head.appendChild(s);});}
var libs=null;
function loadLibs(){if(!libs)libs=Promise.all([window.htmlToImage?0:load(VENDOR+'/html-to-image-1.11.13.js'),window.jspdf?0:load(VENDOR+'/jspdf-4.2.1.umd.min.js')]);return libs;}
var MM=96/25.4;
function isEl(n){return n.nodeType===1;}
function sticky(n){return isEl(n)&&(n.tagName==='H2'||n.classList.contains('intro')||n.classList.contains('hint'));}
function splittable(n){return isEl(n)&&(n.classList.contains('ex')||n.tagName==='OL'||n.tagName==='TABLE'||n.tagName==='TBODY');}

/* QCM : les quatre choix sur une seule ligne quand ils sont assez courts */
function inlineOptions(src){
 [].forEach.call(src.querySelectorAll('.opts'),function(o){
  var kids=[].slice.call(o.children);if(kids.length<2||kids.length>4)return;
  var before=Math.max.apply(null,kids.map(function(k){return k.offsetHeight;}));
  o.classList.add('q4');
  var bad=kids.some(function(k){return k.offsetHeight>before+2||k.scrollWidth>k.clientWidth+1;});
  if(bad)o.classList.remove('q4');
 });
}

/* découpe l'énoncé en pages A4 (blocs entiers, numérotation des questions conservée) */
function paginate(src,host,z){
 [].forEach.call(src.querySelectorAll('ol'),function(ol){var s=ol.start||1;[].forEach.call(ol.children,function(li,i){if(li.tagName==='LI')li.value=s+i;});});
 var pages=[],cur=null,fresh=true;
 function newPage(){var pg=document.createElement('div');pg.className='pg';var pi=document.createElement('div');pi.className='pi';
  pi.style.zoom=z;pi.style.width=(184/z)+'mm';pi.style.height=(268/z)+'mm';pg.appendChild(pi);host.appendChild(pg);pages.push(pg);cur=pi;fresh=true;}
 function over(){return cur.scrollHeight>cur.clientHeight+1;}
 function chain(stack){var p=cur;for(var i=0;i<stack.length;i++){var o=stack[i].orig,c=o.cloneNode(false);
  if(o.tagName==='TABLE'){var th=null;for(var k=0;k<o.children.length;k++)if(o.children[k].tagName==='THEAD')th=o.children[k];if(th)c.appendChild(th.cloneNode(true));}
  p.appendChild(c);stack[i].clone=c;p=c;}}
 function breakPage(stack){
  var keep=null;
  var inChain=function(n){return stack.some(function(s){return s.clone===n;});};
  /* un élément de la chaîne encore vide (rien d'autre qu'un en-tête de tableau ou d'autres éléments vides de la chaîne) */
  var empty=function(n){return inChain(n)&&![].some.call(n.children,function(c){return c.tagName!=='THEAD'&&!empty(c);});};
  for(var i=0;i<stack.length;i++){var c=stack[i].clone;if(c.classList&&c.classList.contains('ex')){var kids=[].filter.call(c.childNodes,function(n){return isEl(n)&&!empty(n);});if(kids.length&&kids.every(sticky))keep={i:i,kids:kids,old:c};}}
  newPage();chain(stack);
  if(keep){var nc=stack[keep.i].clone,first=nc.firstChild;keep.kids.forEach(function(k){nc.insertBefore(k,first);});if(keep.old.parentNode)keep.old.parentNode.removeChild(keep.old);fresh=false;}
 }
 function parentOf(stack){return stack.length?stack[stack.length-1].clone:cur;}
 function place(node,stack){
  var parent=parentOf(stack);
  if(!isEl(node)){parent.appendChild(node.cloneNode(true));return;}
  var c=node.cloneNode(true);parent.appendChild(c);
  if(!over()){fresh=false;return;}
  parent.removeChild(c);
  if(splittable(node)&&node.children.length){
   var sc=node.cloneNode(false);parent.appendChild(sc);
   stack.push({orig:node,clone:sc});
   [].slice.call(node.childNodes).forEach(function(ch){place(ch,stack);});
   stack.pop();
   if(!sc.childNodes.length&&sc.parentNode)sc.parentNode.removeChild(sc);
   return;
  }
  if(fresh){parent.appendChild(c);fresh=false;return;}
  breakPage(stack);parentOf(stack).appendChild(c);fresh=false;
 }
 newPage();
 [].slice.call(src.childNodes).forEach(function(ch){place(ch,[]);});
 return pages;
}

/* mise en page : nombre de lignes de réponse respecté ; pour tenir en N pages on joue
   sur l'interligne des lignes pointillées (6 à 11 mm) puis sur la taille (70 % au plus) */
window.__layoutExam=function(pageLabel,notes){
 var src=document.getElementById('exam'),host=document.getElementById('pages');
 if(!src||!host)return;
 document.body.classList.add('paged');
 inlineOptions(src);
 var N=+src.getAttribute('data-pages')||0;
 var root=document.documentElement;
 function build(lh,z){root.style.setProperty('--lh',lh+'mm');host.innerHTML='';return paginate(src,host,z).length;}
 function best(lo,hi,f){/* plus grande valeur dans [lo,hi] telle que f(v) <= N */for(var i=0;i<7;i++){var m=(lo+hi)/2;if(f(m)<=N)lo=m;else hi=m;}return lo;}
 var lh=7.5,z=1,n=build(lh,z);
 if(N){
  if(n>N){
   if(build(6,1)<=N){lh=best(6,7.5,function(v){return build(v,1);});}
   else{lh=6;z=build(6,0.7)<=N?best(0.7,1,function(v){return build(6,v);}):0.7;}
  }else if(n<N){lh=build(11,1)<=N?11:best(7.5,11,function(v){return build(v,1);});}
  n=build(lh,z);
 }
 var pages=[].slice.call(host.children);
 pages.forEach(function(pg,i){var f=document.createElement('div');f.className='pf';f.textContent=pageLabel+' '+(i+1)+' / '+pages.length;pg.appendChild(f);});
 var msg=[];if(z<0.999)msg.push(notes.zoom.replace('%z',Math.round(z*100)));if(N&&n>N)msg.push(notes.over.replace('%n',n).replace('%N',N));
 var box=document.getElementById('fitnote');if(box)box.remove();
 if(msg.length){box=document.createElement('div');box.id='fitnote';box.textContent=msg.join(' · ');document.body.appendChild(box);}
};

window.__examPdf=async function(btn,name,busy,fail){
 var label=btn.textContent;btn.disabled=true;btn.textContent=busy;
 try{
  await loadLibs();
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  var pages=[].slice.call(document.querySelectorAll('#pages>.pg'));
  if(!pages.length)throw new Error('no pages');
  var fontCss=await window.htmlToImage.getFontEmbedCSS(pages[0]);
  var doc=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true});
  for(var i=0;i<pages.length;i++){
   var url=await window.htmlToImage.toJpeg(pages[i],{quality:0.92,pixelRatio:2.5,backgroundColor:'#ffffff',fontEmbedCSS:fontCss,width:Math.round(210*MM),height:Math.round(297*MM),style:{margin:'0',boxShadow:'none'}});
   if(i)doc.addPage('a4','portrait');
   doc.addImage(url,'JPEG',0,0,210,297,undefined,'FAST');
  }
  doc.save(name+'.pdf');
 }catch(e){console.error(e);var h=document.getElementById('hint');h.textContent=fail;h.style.display='block';setTimeout(function(){h.style.display='none';},6000);}
 finally{btn.disabled=false;btn.textContent=label;}
};
})();
`;
