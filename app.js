'use strict';
const engine=mineLogic(), {meta,clues,normalize,validate,geometry}=engine;
const $=id=>document.getElementById(id);
const flagIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 2h2v1c6 3 7-3 13 0v11c-6-3-7 3-13 0v6h5v2H2v-2h4z"/></svg>';
const checkIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5 11-11" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const blank=n=>({n,total:null,rules:[],mode:'V',flip:false,cells:Array(n*n).fill('.')});
const storeKey='mineLogic.v1';
let p=blank(6),selected=0,worker=null,res=null,index=0,timer,tag='V';
const past=[],future=[];
try{
  const saved=localStorage.getItem(storeKey);
  if(saved){const s=JSON.parse(saved);validate(s);p=s}
}catch{$('persist').textContent='请用导出功能保存进度'}
function message(s){
  clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,3200);
}
function stop(){
  if(worker)worker.terminate();
  worker=null;$('solve').innerHTML='开始求解 <span>↵</span>';
}
function reset(){stop();res=null;index=0}
function apply(next,sel=selected,history=true){
  validate(next);
  if(history){past.push([p,selected]);if(past.length>150)past.shift();future.length=0}
  p=next;selected=Math.min(sel,p.cells.length-1);reset();
  try{localStorage.setItem(storeKey,JSON.stringify(p))}catch{$('persist').textContent='无法自动保存，请及时导出'}
  render();
}
function travel(src,dest){
  if(!src.length)return;
  dest.push([p,selected]);const [s,i]=src.pop();apply(s,i,false);
}
const label=i=>engine.coord(i,p.n);
const count=x=>p.cells.filter(c=>c===x).length;
const clueType=()=>p.mode==='#'?tag:p.mode;
const move=()=>res?.steps?.[index];
const hasInput=()=>p.cells.some(c=>c!=='.');
function fillSelect(el,list){
  for(const [k,name] of list)el.add(new Option(name,k));
}
fillSelect($('size'),[5,6,7,8,2,3,4,9,10,11,12].map(n=>[n,n+' × '+n]));
const options=Object.entries(clues).map(([k,[name]])=>[k,k+'  '+name]);
fillSelect($('mode'),[...options.slice(0,8),['#',"# / #'  标签混合"],...options.slice(8)]);
fillSelect($('tag'),options);
for(const [k,[name,tip]] of Object.entries(meta)){
  const b=document.createElement('button');
  b.innerHTML='<b>'+k+'</b>'+name;b.title=tip;b.dataset.rule=k;
  b.onclick=()=>apply({...p,rules:p.rules.includes(k)?p.rules.filter(x=>x!==k):[...p.rules,k]});
  $('rules').append(b);
}
function settings(){
  $('size').value=p.n;$('mode').value=p.mode;$('total').value=p.total??'';$('total').max=p.n*p.n;
  $('remain').textContent=p.total===null?'不使用总雷数参与推理':'剩余雷数 '+(p.total-count('F'))+'  /  总雷数 '+p.total;
  $('ruleNum').textContent=p.rules.length?'已选 '+p.rules.length+' 项':'可多选';
  for(const b of $('rules').children)b.setAttribute('aria-pressed',p.rules.includes(b.dataset.rule));
  $('desc').innerHTML=p.rules.length?p.rules.map(k=>'<p><b>'+k+'</b> '+meta[k][1]+'</p>').join(''):'未选规则时使用普通布局。将鼠标悬停在规则上可查看说明。';
  $('flip').checked=p.flip;
  $('colorLine').hidden=p.mode!=='#'&&!/[MN]/.test(p.mode);
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;
  $('clear').disabled=!hasInput();
}
function draw(){
  const n=p.n,board=$('board'),step=move(),lookup=new Map((res?.steps||[]).map((s,j)=>[s.i,j]));
  const focus=new Set(step?.focus||res?.focus||[]);
  const showColor=p.mode==='#'||/[MN]/.test(p.mode);
  board.replaceChildren();
  const cap=innerWidth>1030?Math.max(337,innerHeight-380):490;
  board.style.setProperty('--n',n);board.style.setProperty('--w',Math.min(cap,490,n*81+40)+'px');
  const size=Math.min(32,(board.clientWidth-40-5*n)/n*.51);
  board.style.setProperty('--font',size+'px');
  function axis(t){let a=document.createElement('div');a.className='axis';a.textContent=t;board.append(a)}
  axis('');for(let j=0;j<n;j++)axis(String.fromCharCode(j+65));
  p.cells.forEach((s,i)=>{
    const r=Math.floor(i/n),c=i%n;
    if(!c)axis(r+1);
    const b=document.createElement('button'),[k,v]=s.split(':'),j=lookup.get(i);
    b.className='cell';b.dataset.i=i;b.tabIndex=-1;
    const css=x=>b.classList.add(x);
    let info='未知';
    if(showColor&&(r+c+Number(p.flip))%2)css('dyed');
    if(j!==undefined){
      const mine=res.steps[j].v;
      css('inferred');css(mine?'guessMine':'guessSafe');b.innerHTML=mine?flagIcon:checkIcon;
      info='第 '+(j+1)+' 步 · '+(mine?'确定有雷':'确定安全');
      if(j===index)css('current');
    }else if(s==='.'){css('empty')}
    else if(s==='F'){css('mine');b.innerHTML=flagIcon;info='已标雷'}
    else if(s==='*'){css('filled');css('safeCell');b.textContent='✳';info='安全无数字'}
    else{
      css('filled');b.dataset.v=v;
      const txt=k==='W'?[...v].join('·'):v;
      if(txt.length>1)css('long');
      if(p.mode==='#'){css('tagged');const em=document.createElement('em');em.textContent=k;b.append(em)}
      const num=document.createElement('span');num.textContent=txt;
      if(txt.length>3)num.style.fontSize=Math.min(size*.58,(size*1.75)/(txt.length*.52))+'px';
      b.append(num);info=clues[k][0]+' '+txt;
    }
    if(focus.has(i)&&i!==step?.i)css('related');
    if(i===selected&&i!==step?.i)css('selected');
    b.title=label(i)+' · '+info;b.setAttribute('aria-label',b.title);
    b.onclick=()=>{if(j!==undefined)jump(j);else choose(i)};
    b.oncontextmenu=e=>{e.preventDefault();choose(i);writeCell(p.cells[i]==='F'?'.':'F',false)};
    board.append(b);
  });
  $('left').textContent=count('.');$('safe').textContent=p.cells.length-count('.')-count('F');$('mines').textContent=count('F');
}
function editor(){
  const s=p.cells[selected];
  if(p.mode==='#'&&s.includes(':'))tag=s.split(':')[0];
  $('coord').textContent=label(selected);$('cellLabel').textContent='录入 '+label(selected);
  $('tag').value=tag;$('tag').hidden=p.mode!=='#';
  const v=s.split(':')[1]||'';
  $('number').value=v.replace(/[↔↕]/,'');
  $('direction').value=v.startsWith('↕')?'↕':'↔';
  inputMode();
}
function inputMode(){
  const k=clueType();
  $('modeDesc').textContent=(p.mode==='#'?'逐格选择标签。当前为 '+k+'。':'')+clues[k][1];
  $('direction').hidden=k!=="E'";
  $('number').placeholder=k==='W'?'连续雷长度，如 112':'输入线索数字';
  $('keyTip').textContent=k==='W'?'多段数墙请在输入框连写并按回车。':'点格子后可直接按数字键，右键标雷。多位数用输入框。';
  for(const b of $('digits').children){
    try{normalize(k,(k==="E'"?'↔':'')+b.textContent,p.n);b.disabled=false}catch{b.disabled=true}
  }
}
function choose(i){selected=i;draw();editor()}
function writeCell(value,advance=$('auto').checked){
  const cells=p.cells.slice();cells[selected]=value;
  const next=advance?(selected+1)%cells.length:selected;
  if(value!==p.cells[selected])apply({...p,cells},next);else choose(next);
}
function number(v){
  try{
    const k=clueType();
    const prefix=k==="E'"&&!/[↔↕]/.test(v)?$('direction').value:'';
    writeCell(k+':'+normalize(k,prefix+v,p.n));
    $('number').blur();
  }catch(e){message(e.message)}
}
for(let i=0;i<=9;i++){
  const b=document.createElement('button');b.textContent=i;b.onclick=()=>number(String(i));$('digits').append(b);
}
$('tag').onchange=()=>{tag=$('tag').value;inputMode()};
$('commit').onclick=()=>number($('number').value);
$('number').onfocus=()=>$('number').select();
$('flag').onclick=()=>writeCell('F');
$('star').onclick=()=>writeCell('*');
$('erase').onclick=()=>writeCell('.',false);
$('undo').onclick=()=>travel(past,future);$('redo').onclick=()=>travel(future,past);
$('clear').onclick=()=>apply({...p,cells:blank(p.n).cells},0);
$('size').onchange=()=>{
  const n=Number($('size').value);
  if(hasInput()&&!confirm('更改尺寸会清空当前棋盘，可撤销。继续吗？')){settings();return}
  apply({...p,n,cells:blank(n).cells,total:null},0);
};
$('total').onchange=()=>{
  const e=$('total');
  try{
    if(e.validity.badInput)throw Error('请输入整数');
    const total=e.value===''?null:Number(e.value);
    if(total!==p.total)apply({...p,total});
  }catch(err){reset();render();message(err.message+'，已恢复原值。')}
};
$('flip').onchange=()=>apply({...p,flip:$('flip').checked});
$('mode').onchange=()=>{
  const mode=$('mode').value;
  if(mode==='#'){tag=p.mode;apply({...p,mode});return}
  const converted=p.cells.map(c=>{
    if(!c.includes(':'))return c;
    try{return mode+':'+normalize(mode,c.split(':')[1],p.n)}catch{return '*'}
  });
  const lost=converted.filter((v,i)=>v==='*'&&p.cells[i]!=='*').length;
  if((lost||p.mode==='#'&&p.cells.some(c=>c.includes(':')))&&!confirm('将所有数字改为同一线索类型。'+(lost?lost+' 个不兼容的数字会改为安全无数字。':'')+'继续吗？')){settings();return}
  apply({...p,mode,cells:converted});
};
function render(){settings();draw();editor();results()}
function jump(j){
  if(!res||j<0||j>=res.steps.length)return;
  index=j;choose(move().i);results();
}
function results(){
  const m=$('summary'),s=move();
  $('moves').hidden=!s;$('retry').hidden=!['timeout','partial'].includes(res?.status);
  function show(title,body,bad=false){
    m.replaceChildren();const h=document.createElement('strong');h.textContent=title;
    if(bad)h.className='error';m.append(h,body);
  }
  if(!res){
    m.innerHTML='<div class="placeholder"><strong>如何开始</strong><p><b>1</b>设置棋盘大小、总雷数和规则。</p><p><b>2</b>点选格子，填入已知数字、安全格和已标雷。</p><p><b>3</b>点击求解，逐步查看可翻开的格子和确定的雷。</p><p>可先载入示例。点击求解后的虚线格，就能查看对应步骤。</p></div>';
    return;
  }
  if(res.status==='busy')return show('正在验证可能的雷局…',res.progress||'先检查已知条件是否相容。');
  if(res.status==='error')return show('无法求解',res.source,true);
  if(res.status==='conflict')return show('已知条件互相矛盾',(res.source?'发现冲突的条件为「'+res.source+'」。':'没有满足全部条件的布局。')+'请检查数字、标雷、染色和总雷数。',true);
  if(res.status==='timeout')return show('还未验证出可行布局','本次已达时限，暂不推荐任何操作。可延长时间再试。');
  const incomplete=res.status==='partial',mines=res.steps.filter(x=>x.v).length;
  if(!s){
    if(incomplete)return show('本次验证未完成',res.unverified+' 格超时未决，请勿猜测。');
    if(!count('.'))return show('棋盘已填完','已录入的信息符合所选规则。');
    return show('当前没有确定步骤','对每个未知格，都有符合条件的有雷和无雷布局。请补充新线索或核对规则，避免猜测。');
  }
  show('可翻开 '+(res.steps.length-mines)+' 格 · 可标 '+mines+' 雷',
    incomplete?'尚有 '+res.unverified+' 格超时未决，以下步骤均已证明。':
    res.ambiguous?'另有 '+res.ambiguous+' 格尚不确定，翻开后请回填新线索。':'当前信息足以判断所有未知格。');
  $('counter').textContent=(index+1)+' / '+res.steps.length;
  $('prev').disabled=!index;$('next').disabled=index===res.steps.length-1;
  const detail=$('detail');detail.className=s.v?'mine':'';
  const h=document.createElement('h3');h.textContent=label(s.i)+' · '+(s.v?'右键标雷':'左键翻开');
  const opp=s.v?'安全格':'雷';
  const explanation=s.kind==='direct'?'根据「'+s.source+'」，结合已知格和前面的推断，这格只能是'+(s.v?'雷':'安全格')+'。':
    s.kind==='contradiction'?'若把这格当作'+opp+'，继续推理会违反「'+s.source+'」。':
    '假设这里是'+opp+'，搜索了 '+s.branches+' 个节点，没有一种布局能同时满足已知线索和规则。';
  detail.replaceChildren(h,explanation);
  if(s.trace?.length){
    const box=document.createElement('details'),title=document.createElement('summary');
    title.textContent='展开反证过程（假设'+label(s.i)+'是'+opp+'）';
    box.append(title);
    for(const t of s.trace){
      const line=document.createElement('p');
      line.textContent='由「'+t.source+'」得 '+label(t.i)+(t.v?' 有雷。':' 安全。');
      box.append(line);
    }
    const last=document.createElement('p');last.textContent='与「'+s.source+'」矛盾，排除假设。';
    box.append(last);detail.append(box);
  }
  $('accept').textContent='将 '+label(s.i)+' 记为'+(s.v?'雷':'安全格');
  const list=$('list');list.replaceChildren();
  res.steps.forEach(({i,v},j)=>{
    const b=document.createElement('button');
    b.innerHTML='<span>'+String(j+1).padStart(2,'0')+'</span><b>'+label(i)+'</b>'+(v?'标雷':'翻开')+(v?flagIcon:checkIcon);
    b.className=v?'red':'green';b.setAttribute('aria-current',j===index);b.onclick=()=>jump(j);
    list.append(b);
  });
  const cur=list.children[index];list.scrollTop=Math.max(0,cur.offsetTop-list.children[0].offsetTop-list.clientHeight/2+20);
}
$('prev').onclick=()=>jump(index-1);$('next').onclick=()=>jump(index+1);
$('accept').onclick=()=>{
  const s=move();selected=s.i;writeCell(s.v?'F':'*',false);
  if(!s.v)message('已记为安全格，可直接回填翻出的数字。');
};
$('batch').onclick=()=>{
  const cells=p.cells.slice();for(const s of res.steps)cells[s.i]=s.v?'F':'*';
  apply({...p,cells},res.steps.find(s=>!s.v)?.i??selected);
  message('已记入确定步骤。请回填新数字后再求解。');
};
const workerSrc=mineLogic.toString()+';onmessage=({data})=>{try{postMessage(mineLogic().solve(data.p,data.ms,x=>postMessage({status:"busy",...x})))}catch(e){postMessage({status:"error",source:e.message})}}';
function solve(ms=6000){
  if(worker){reset();render();return}
  reset();
  res={status:'busy',steps:[]};results();draw();
  $('solve').textContent='停止求解';
  const url=URL.createObjectURL(new Blob([workerSrc],{type:'text/javascript'}));
  function finish(x){
    stop();res={steps:[],...x};if(move())selected=move().i;render();
  }
  try{
    const w=worker=new Worker(url);
    w.onmessage=({data})=>{
      if(w!==worker)return;
      if(data.status==='busy'){
        res.progress='已确定 '+data.found+' 格，正在验证另外 '+data.left+' 格。';results();
      }else finish(data);
    };
    w.onerror=e=>{if(w===worker)finish({status:'error',source:e.message||'浏览器未能启动计算线程，请用 Chrome 或 Edge 打开。'})};
    w.postMessage({p,ms});
  }catch(e){finish({status:'error',source:e.message})}
  finally{URL.revokeObjectURL(url)}
}
$('solve').onclick=()=>solve();$('retry').onclick=()=>solve(30000);

$('helpBtn').onclick=()=>$('help').showModal();
$('demo').onclick=()=>{
  const d=blank(6);d.total=10;d.rules=['Q'];
  // An original example. Only the displayed observations enter the solver.
  d.cells='1 F 2 . . . 2 2 . 2 4 . . . 2 . . . 2 . . 3 . . . 2 . . . . 1 . 1 . 2 .'.split(' ').map(c=>/\d/.test(c)?'V:'+c:c);
  apply(d,0);solve();
};
$('textBtn').onclick=()=>{
  const rows=[];
  for(let r=0;r<p.n;r++)
    rows.push(p.cells.slice(r*p.n,(r+1)*p.n).map(s=>p.mode==='#'?s:s.split(':').at(-1)).join(' '));
  $('raw').value=rows.join('\n');$('textErr').textContent='';
  $('format').textContent='输入 '+p.n+' 行，每行 '+p.n+' 格，格间用空格分开。点号 . 表示未知，F 表示雷，* 或 ? 表示安全无数字。'+
    (p.mode==='#'?'混合线索请写成 V:2、W:12、MX:3 等形式。':"当前使用 "+clues[p.mode][0]+" 规则。数墙连写如 12，视差写 ↔2 或 ↕1。");
  $('textDialog').showModal();$('raw').select();
};
$('cancel').onclick=()=>$('textDialog').close();
$('importText').onclick=()=>{
  try{
    const rows=$('raw').value.trim().normalize('NFKC').split(/\r?\n/);
    if(rows.length!==p.n)throw Error('应有 '+p.n+' 行');
    const cells=[];
    for(const line of rows){
      let a=line.trim().toUpperCase().replace(/[’′]/g,"'").split(/\s+/);
      if(a.length===1&&a[0].length===p.n)a=Array.from(a[0]);
      if(a.length!==p.n)throw Error('第 '+(1+cells.length/p.n)+' 行应有 '+p.n+' 格');
      for(const word of a){
        if(['F','*','.','?'].includes(word)){cells.push(word==='?'?'*':word);continue}
        const parts=word.split(':');
        if(parts.length!==(p.mode==='#'?2:1))throw Error(label(cells.length)+' 的标签格式有误');
        const k=p.mode==='#'?parts[0]:p.mode;
        try{cells.push(k+':'+normalize(k,parts.at(-1),p.n))}
        catch(e){throw Error(label(cells.length)+' '+e.message)}
      }
    }
    apply({...p,cells},0);$('textDialog').close();
  }catch(e){$('textErr').textContent=e.message}
};
$('save').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
  a.download='雷格推演-'+p.n+'x'+p.n+'-'+[...p.rules,p.mode].join('-')+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
$('load').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  try{
    const f=$('file').files[0];if(!f)return;
    if(f.size>50000)throw Error('存档文件过大');
    const {n,total,rules,cells,mode,flip}=JSON.parse(await f.text());
    apply({n,total,rules,cells,mode,flip},0);
  }catch(e){message('无法导入，请检查存档。'+e.message)}
  finally{$('file').value=''}
};
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.isComposing||e.altKey)return;
  const key=e.key.toLowerCase();
  if(e.target===$('number')&&key==='enter'){e.preventDefault();number($('number').value);return}
  if(e.target===$('total')&&key==='enter'){e.preventDefault();$('total').blur();return}
  if(e.target.matches('input:not([type=checkbox]),select,textarea'))return;
  if(e.ctrlKey||e.metaKey){
    if(key==='z'||key==='y'){e.preventDefault();$(key==='z'&&!e.shiftKey?'undo':'redo').click()}
    return;
  }
  const r=Math.floor(selected/p.n),c=selected%p.n;
  if(key==='arrowleft'&&c)choose(selected-1);
  else if(key==='arrowright'&&c<p.n-1)choose(selected+1);
  else if(key==='arrowdown'&&r<p.n-1)choose(selected+p.n);
  else if(key==='arrowup'&&r)choose(selected-p.n);
  else if(/^\d$/.test(key))number(key);
  else if(key==='f')writeCell('F');
  else if(key==='s'||key==='*'||key==='?')writeCell('*');
  else if(['backspace','delete','.'].includes(key))writeCell('.',false);
  else if(key==='enter'&&!e.target.matches('button:not(.cell)'))solve();
  else return;
  e.preventDefault();
});
window.addEventListener('resize',draw);
render();


