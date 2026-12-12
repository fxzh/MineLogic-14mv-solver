'use strict';
// All routines are self-contained so the same code runs in an offline Worker and Node.
function mineLogic() {
  const meta = {
    Q:['无方','任意 2×2 方块至少有一雷。'],
    C:['八连通','所有雷通过边或角连成一片。'],
    T:['无三连','横、竖、两条斜线均不能连续出现三雷。'],
    D:['对偶','每颗雷恰有一颗上下左右相邻的雷。不同雷对可斜角相邻。'],
    O:['外部','安全格四向连通。每片雷都能沿上下左右的雷走到边界。'],
    B:['平衡','每行、每列的雷数相同。'],
    S:['蛇','雷沿四方向连成一条不分叉、不闭合的路径，允许斜角接触。'],
    H:['横向','水平方向不能有两颗相邻的雷。'],
    A:['无马步','不能有两颗雷相距一个马步。'],
    U:['一元','上下左右相邻的两格不能同为雷，斜角允许。'],
    "T'":['必三连','每颗雷至少在一段横、竖或斜向连续三雷中。'],
    "D'":['战舰','每艘战舰为横向或纵向连续 1 至 4 雷，舰间连斜角也不能接触。']
  };
  const clues = {
    V:['普通','数字为周围八格的雷数。'],
    L:['误差','数字与周围八格实际雷数相差 1。'],
    M:['多雷','染色格的雷计 2，其他雷计 1。总雷数仍按实际颗数。'],
    N:['负雷','周围八格中，染色与未染色的雷数之差取绝对值。'],
    X:['十字','只数上下左右各两格内的雷，中间有雷也继续数。'],
    W:['数墙','沿八邻格绕一圈，填每段连续雷的长度，顺序不限。例 1 2 可填 12，无雷填 0。'],
    P:['划分','沿八邻格绕一圈，数连续雷分成几段。全雷算一段。'],
    E:['视野','向四方看，到雷为止，计可见安全格总数，含自身。'],
    "X'":['小十字','只数上下左右紧邻四格的雷。'],
    K:['骑士','只数相距一个马步的雷，即行列距离分别为 1 和 2 或 2 和 1。'],
    "W'":['最长数墙','环形八邻格中，最长一段连续雷的长度。无雷填 0。'],
    "E'":['视差','横向与纵向可见安全格数之差。↔ 横向更长，↕ 纵向更长，相等填 0。'],
    LM:['误差 + 多雷','染色雷计 2，未染色雷计 1，显示值与加权和相差 1。'],
    MN:['多雷 + 负雷','染色雷数的两倍与未染色雷数之差取绝对值。'],
    MX:['多雷 + 十字','上下左右各两格内，染色雷计 2，其他雷计 1。'],
    NX:['负雷 + 十字','上下左右各两格内，染色与未染色雷数之差取绝对值。']
  };
  const coord=(i,n)=>String.fromCharCode(65+i%n)+(1+Math.floor(i/n));
  const ring=[[-1,-1],[-1,0],[-1,1],[0,1],[1,1],[1,0],[1,-1],[0,-1]];
  const orth=ring.filter((_,i)=>i%2);
  const knight=ring.filter((_,i)=>!(i%2)).flatMap(([r,c])=>[[2*r,c],[r,2*c]]);
  const valid=i=>i>=0;
  const wall=(bits)=>{
    if(bits.every(Boolean))return [8];
    const start=bits.indexOf(0),lens=[];
    let len=0;
    for(let i=1;i<=8;i++){
      if(bits[(i+start)%8])len++;
      else if(len){lens.push(len);len=0}
    }
    return lens.sort((a,b)=>a-b);
  };
  function normalize(k,v,n) {
    let s=String(v).normalize('NFKC').trim().replace(/[←→]/g,'↔').replace(/[↑↓]/g,'↕');
    if(!Object.hasOwn(clues,k))throw Error('未知线索类型 '+k);
    if(k==='W'){
      s=s.replace(/[ ,，、.·+]/g,'');
      if(s==='0')return s;
      if(!/^[1-8]{1,4}$/.test(s)||[...s].reduce((a,x)=>a+Number(x),0)+(s.length>1?s.length:0)>8)
        throw Error('数墙请填各段长度，如 12、111 或 0');
      return [...s].sort().join('');
    }
    if(k==="E'"){
      if(/^[↔↕]?0[↔↕]?$/.test(s))return '0';
      if(/^[1-9]\d?[↔↕]$/.test(s))s=s.at(-1)+s.slice(0,-1);
      if(!/^[↔↕][1-9]\d?$/.test(s)||Number(s.slice(1))>=n)throw Error('视差请填 ↔2、↕1 或 0');
      return s;
    }
    const max={V:8,L:9,M:12,N:4,X:8,W:8,P:4,E:2*n-1,"X'":4,K:8,"W'":8,LM:13,MN:8,MX:12,NX:4};
    if(!/^\d{1,2}$/.test(s)||Number(s)>max[k]||(k==='E'&&Number(s)<1))
      throw Error(clues[k][0]+' 允许的范围为 '+(k==='E'?1:0)+' 至 '+max[k]);
    return String(Number(s));
  }
  function validate(p) {
    const {n,total,rules,cells,mode,flip}=p;
    if(!Number.isInteger(n)||n<2||n>12)throw Error('边长应为 2 至 12 的整数');
    if(total!==null&&(!Number.isInteger(total)||total<0||total>n*n))throw Error('总雷数应在 0 至 '+n*n+' 之间');
    if(!Array.isArray(rules)||rules.some(x=>typeof x!=='string'||!Object.hasOwn(meta,x)))throw Error('布局规则无效');
    if(typeof mode!=='string'||(!Object.hasOwn(clues,mode)&&mode!=='#')||typeof flip!=='boolean')throw Error('请检查线索模式和染色设置');
    if(!Array.isArray(cells)||cells.length!==n*n)throw Error('棋盘格数不匹配');
    cells.forEach((s,i)=>{
      if(['.','F','*'].includes(s))return;
      if(typeof s!=='string')throw Error('格子格式无效');
      const [k,v]=s.split(':');
      if(mode!=='#'&&k!==mode)throw Error(coord(i,n)+' 的标签与全局规则不符');
      if(s!==k+':'+normalize(k,v,n))throw Error(coord(i,n)+' 线索格式无效');
    });
  }
  function geometry(n) {
    const ids=Array.from({length:n*n},(_,i)=>i);
    function at(i,[a,b],d=1){
      const r=Math.floor(i/n)+a*d,c=i%n+b*d;
      return r>=0&&r<n&&c>=0&&c<n?r*n+c:-1;
    }
    function rays(i){return orth.map(dir=>{
      const ray=[];
      for(let d=1;at(i,dir,d)>=0;d++)ray.push(at(i,dir,d));
      return ray;
    })}
    function area(i,k){
      if(k==='E'||k==="E'")return rays(i).flat();
      if(k==='K')return knight.map(d=>at(i,d)).filter(valid);
      if(k==="X'")return orth.map(d=>at(i,d)).filter(valid);
      if(k.includes('X'))return orth.flatMap(d=>[at(i,d),at(i,d,2)]).filter(valid);
      return ring.map(d=>at(i,d)).filter(valid);
    }
    return {ids,at,rays,area};
  }
  function solve(p,ms=6000,progress=()=>{}) {
    validate(p);
    const {n,total,cells,rules,flip}=p,{ids,at,rays,area}=geometry(n);
    const has=k=>rules.includes(k), label=i=>coord(i,n);
    const initial=Int8Array.from(cells,x=>x==='.'?-1:x==='F'?1:0);
    const graph=ids.map(i=>area(i,"X'")), all8=ids.map(i=>area(i,'V'));
    const edge=ids.filter(i=>graph[i].length<4);
    const constraints=[],watch=ids.map(()=>[]),globals=[],weights=new Float64Array(ids.length);
    const steps=[];
    let changes=0,nodes=0,record=false,why,conflict,queue,dirty,board;
    const start=performance.now(),end=start+ms;
    function add(scope,name,run,priority=0,focus=scope,global=false) {
      const id=constraints.length;
      constraints.push({scope,name,run,focus});
      if(global)globals.push(id);
      else for(const i of scope){watch[i].push(id);weights[i]+=priority}
    }
    function enqueue(id){if(!dirty[id]){dirty[id]=1;queue.push(id)}}
    function put(i,v){
      if(board[i]!==-1)return board[i]===v;
      board[i]=v;changes++;
      if(record) {
        const c=constraints[why];
        steps.push({i,v,source:c.name,focus:c.focus,kind:'direct'});
      }
      for(const id of watch[i])enqueue(id);
      return true;
    }
    // Each mask is a complete admissible assignment for a small neighbourhood.
    function table(scope,name,test,priority=1,focus=scope) {
      const masks=[];
      for(let mask=0;mask<1<<scope.length;mask++)
        if(test(scope.map((_,j)=>(mask>>j)&1)))masks.push(mask);
      add(scope,name,()=>{
        let ones=0,zeros=0;
        for(let j=0;j<scope.length;j++){
          const x=board[scope[j]];
          if(x===1)ones|=1<<j;
          if(x===0)zeros|=1<<j;
        }
        let both=0,all=-1;
        for(const m of masks)if(!(m&zeros)&&(m&ones)===ones){both|=m;all&=m}
        if(all===-1)return false;
        for(let j=0;j<scope.length;j++){
          if(((both^all)>>j&1)===0&&!put(scope[j],all>>j&1))return false;
        }
        return true;
      },priority,focus);
    }
    function count(scope,lo,hi,name,priority=1,focus=scope){
      add(scope,name,()=>{
        let mines=0,free=0;
        for(const i of scope){mines+=board[i]===1;free+=board[i]===-1}
        if(mines>hi||mines+free<lo)return false;
        if(free&&(mines===hi||mines+free===lo))
          for(const i of scope)if(board[i]===-1)put(i,mines===hi?0:1);
        return true;
      },priority,focus);
    }
    function sight(i,k,v,name){
      const lines=rays(i),options=[];
      const target=k==='E'?Number(v)-1:v==='0'?0:Number(v.slice(1))*(v[0]==='↔'?1:-1);
      // N, E, S, W. A ray ends at its first mine, or at the board edge.
      for(let a=0;a<=lines[0].length;a++)for(let b=0;b<=lines[1].length;b++)
      for(let c=0;c<=lines[2].length;c++){
        const d=k==='E'?target-a-b-c:target+a+c-b;
        if(d>=0&&d<=lines[3].length)options.push([a,b,c,d]);
      }
      add(lines.flat(),name,()=>{
        const domains=lines.map(line=>{
          let mask=0;
          for(let j=0;j<=line.length;j++){
            if(board[line[j]]!==0)mask|=1<<j;
            if(board[line[j]]===1)break;
          }
          return mask;
        });
        const ok=[0,0,0,0];
        outer:for(const o of options){
          for(let t=0;t<4;t++)if(!(domains[t]>>o[t]&1))continue outer;
          for(let t=0;t<4;t++)ok[t]|=1<<o[t];
        }
        if(!ok[0])return false;
        for(let t=0;t<4;t++){
          const m=ok[t],min=31-Math.clz32(m&-m),line=lines[t];
          for(let j=0;j<min;j++)if(!put(line[j],0))return false;
          if(!(m&(m-1))&&min<line.length&&!put(line[min],1))return false;
        }
        return true;
      },5,[i]);
    }
    for(const i of ids)if(cells[i].includes(':')){
      const [k,v]=cells[i].split(':'),s=area(i,k),name=label(i)+' 的'+clues[k][0]+'线索 '+v;
      if(k==='E'||k==="E'"){sight(i,k,v,name);continue}
      const positions=ring.map(d=>s.indexOf(at(i,d)));
      table(s,name,bits=>{
        if(['W','P',"W'"].includes(k)){
          const runs=wall(positions.map(j=>bits[j]||0));
          return (k==='W'?runs.join('')||'0':String(k==='P'?runs.length:runs.at(-1)||0))===v;
        }
        let z=0;
        for(let j=0;j<s.length;j++)if(bits[j]){
          const dyed=(Math.floor(s[j]/n)+s[j]%n+Number(flip))%2;
          z+=dyed?(k.includes('M')?2:1)*(k.includes('N')?-1:1):1;
        }
        return k.includes('L')?Math.abs(z-Number(v))===1:Math.abs(z)===Number(v);
      },9,[i]);
    }
    const triples=ids.map(()=>[]);
    for(const i of ids){
      // In a planar grid a diagonal pair of safe cells cannot be joined
      // without separating the other diagonal from the common exterior.
      if(has('O')&&i%n<n-1&&i<n*(n-1))
        table([i,i+1,i+n,i+n+1],'外部 · '+label(i)+' 起的 2×2 不能黑白交错',
          ([a,b,c,d])=>a!==d||b!==c||a===b,0);
      if(has('Q')&&i%n<n-1&&i<n*(n-1))
        count([i,i+1,i+n,i+n+1],1,4,'无方 · '+label(i)+' 起的 2×2 区域至少一雷');
      if(has('D'))table([i,...graph[i]],'对偶 · '+label(i)+' 若为雷，四邻恰有一雷',
        ([x,...a])=>!x||a.reduce((u,v)=>u+v,0)===1);
      if(has('S'))table([i,...graph[i]],'蛇 · '+label(i)+' 若为雷，四邻有一至两雷',
        ([x,...a])=>!x||[1,2].includes(a.reduce((u,v)=>u+v,0)));
      for(const k of ['U','A','H',"D'"])if(has(k)){
        const dirs=k==='U'?orth:k==='A'?knight:k==='H'?[[0,1]]:ring.filter((_,j)=>j%2===0);
        for(const d of dirs){
          const j=at(i,d);
          if(j>i)count([i,j],0,1,meta[k][0]+' · '+label(i)+' 与 '+label(j)+' 不能同为雷');
        }
      }
      for(const d of ring.slice(2,6)){
        if(at(i,d,2)<0)continue;
        const line=[i,at(i,d),at(i,d,2)];
        if(has('T'))count(line,0,2,'无三连 · '+line.map(label).join('、')+' 至多两雷');
        if(has("T'"))for(const j of line)triples[j].push(line);
        if(has("D'")&&(!d[0]||!d[1])&&at(i,d,4)>=0)
          count([...line,at(i,d,3),at(i,d,4)],0,4,'战舰 · 连续长度最多为 4');
      }
    }
    if(has("T'"))for(const i of ids){
      const lines=triples[i];
      add([...new Set([i,...lines.flat()])],'必三连 · '+label(i)+' 若为雷，必须属于至少一组三连',()=>{
        if(board[i]===0)return true;
        const options=lines.filter(l=>l.every(j=>board[j]!==0));
        if(!options.length)return put(i,0);
        if(board[i]===1)for(const j of options[0])
          if(options.every(l=>l.includes(j))&&!put(j,1))return false;
        return true;
      },0.2);
    }
    if(has('B')){
      const lines=Array.from({length:n},(_,r)=>[ids.slice(n*r,n*(r+1)),ids.filter(i=>i%n===r)]).flat();
      if(total!==null){
        if(total%n)return {status:'conflict',steps:[],source:'平衡要求总雷数是边长的整数倍'};
        lines.forEach((s,i)=>count(s,total/n,total/n,'平衡 · 第 '+(1+(i>>1))+(i%2?' 列':' 行')+' 恰有 '+total/n+' 雷'));
      }else add(ids,'平衡 · 各行各列雷数相等',()=>{
        const ranges=lines.map(s=>[s.filter(i=>board[i]===1).length,s.filter(i=>board[i]!==0).length]);
        const min=Math.max(...ranges.map(r=>r[0])),max=Math.min(...ranges.map(r=>r[1]));
        if(min>max)return false;
        for(let j=0;j<lines.length;j++){
          const [a,b]=ranges[j];
          if(a===max||b===min)for(const i of lines[j])if(board[i]===-1)put(i,a===max?0:1);
        }
        return true;
      },0,[],true);
    }
    if(total!==null)count(ids,total,total,'全盘恰有 '+total+' 颗雷',0,[]);

    // In the graph of possible cells, a cut vertex separating two
    // required vertices is required too. Outside is a virtual border vertex.
    function connect(adj,value,outside,name){
      const root=ids.length;
      if(outside){
        adj=adj.map((a,i)=>edge.includes(i)?[...a,root]:a);
        adj.push(edge);
      }
      add(ids,name,()=>{
        const first=outside?root:board.indexOf(value);
        if(first<0)return true;
        const seen=new Int16Array(root+1),low=new Int16Array(root+1);
        let time=0;
        function visit(u,parent){
          seen[u]=low[u]=++time;
          let required=board[u]===value;
          for(const v of adj[u]){
            if(v===parent||board[v]===1-value)continue;
            if(seen[v])low[u]=Math.min(low[u],seen[v]);
            else{
              const sub=visit(v,u);
              low[u]=Math.min(low[u],low[v]);
              if(sub&&low[v]>=seen[u]&&u!==root)put(u,value);
              required=required||sub;
            }
          }
          return required;
        }
        visit(first,-1);
        for(const i of ids)if(!seen[i]&&!put(i,1-value))return false;
        return true;
      },0,[],true);
    }
    if(has('C'))connect(all8,1,false,'八连通 · 雷必须连成一片');
    if(has('O')){
      connect(graph,0,false,'外部 · 安全格需要四向连通');
      connect(graph,1,true,'外部 · 每片雷都要能走到边界');
    }
    if(has('S')){
      connect(graph,1,false,'蛇 · 所有雷必须四向连通');
      add(ids,'蛇 · 不能闭环，且恰好有两个端点',()=>{
        const group=new Int16Array(ids.length).fill(-1);
        function walk(i,parent,g){
          if(group[i]!==-1)return false;
          group[i]=g;
          for(const j of graph[i])if(j!==parent&&board[j]===1&&!walk(j,i,g))return false;
          return true;
        }
        let ends=0;
        const possible=[];
        for(const i of ids)if(board[i]===1&&group[i]===-1&&!walk(i,-1,i))return false;
        for(const i of ids)if(board[i]!==0){
          const near=graph[i].filter(j=>board[j]===1);
          if(board[i]===-1&&near.length===2&&group[near[0]]===group[near[1]]){
            put(i,0);continue;
          }
          const available=graph[i].filter(j=>board[j]!==0).length;
          if(near.length<=1&&available)possible.push(i);
          if(board[i]===1&&available===1)ends++;
        }
        if(ends>2||possible.length<2)return false;
        if(possible.length===2)for(const i of possible)put(i,1);
        if(ends===2)for(const i of possible){
          const avail=graph[i].filter(j=>board[j]!==0);
          if(board[i]===-1&&avail.length===1)put(i,0);
          else if(board[i]===1&&avail.length===2)for(const j of avail)put(j,1);
        }
        return true;
      },0,[],true);
    }
    function propagate(b,changed){
      board=b;queue=[];dirty=new Uint8Array(constraints.length);
      if(changed==null){
        for(let id=0;id<constraints.length;id++)enqueue(id);
      }else for(const id of watch[changed])enqueue(id);
      let pos=0;
      function check(id){
        why=id;dirty[id]=0;
        if(constraints[id].run())return true;
        conflict=constraints[id];return false;
      }
      while(true){
        while(pos<queue.length)if(!check(queue[pos++]))return false;
        const before=changes; for(const id of globals)if(!check(id))return false;
        if(pos===queue.length&&changes===before)return true;
      }
    }
    const timeout=Symbol('timeout');
    let deadline=end;
    function find(b,changed,opposite){
      if((++nodes&63)===0&&performance.now()>deadline)throw timeout;
      if(!propagate(b,changed))return null;
      let best=-1,score=-1,flags=0,free=0;
      for(const i of ids){
        if(b[i]!==-1){flags+=b[i];continue}
        free++;
        let s=weights[i];
        for(const j of graph[i]){
          if(b[j]===1)s+=has('S')?14:has('D')?6:1;
          else if(b[j]===0)s+=0.3;
        }
        if(s>score){best=i;score=s}
      }
      if(best<0)return b;
      let v=Number(total!==null&&(total-flags)*2>=free);
      if(has('S')&&graph[best].some(j=>b[j]===1))v=1;
      if(opposite&&opposite[best]>=0)v=1-opposite[best];
      if(has('O')&&weights[best]===0){
        const adj=graph[best],border=adj.length<4;
        v=Number((border||adj.some(j=>b[j]===1))&&(total===null||3*(total-flags)>=free));
      }
      const alt=b.slice();
      b[best]=v;alt[best]=1-v;
      return find(b,best,opposite)||find(alt,best,opposite);
    }
    const base=initial.slice();
    record=true;
    const ok=propagate(base,null);
    record=false;
    const result=(status,extra={})=>({status,steps:status==='ok'||status==='partial'?steps:[],nodes,ms:Math.round(performance.now()-start),...extra});
    if(!ok)return result('conflict',{source:conflict.name,focus:conflict.focus});
    // Verify that the puzzle itself is satisfiable before showing any deduction.
    let witness;
    try{witness=find(base.slice(),null,null)}
    catch(e){if(e===timeout)return result('timeout');throw e}
    if(!witness)return result('conflict');
    const undecided=ids.filter(i=>base[i]===-1).sort((a,b)=>weights[b]-weights[a]);
    const pending=new Set(undecided);
    const altBias=witness.slice();
    let last=start;
    // A second full witness can discharge many cells at once. Failed searches
    // prove a move only when the entire opposite branch was exhausted.
    for(let pass=0;pass<2&&pending.size;pass++){
      for(const i of pending){
        const now=performance.now();
        if(now>=end)break;
        if(now-last>150){progress({left:pending.size,found:steps.length,nodes});last=now}
        deadline=pass?end:Math.min(end,now+Math.max(60,ms/18));
        const b=base.slice();b[i]=1-witness[i];
        const before=nodes;
        let other;
        try{other=find(b,i,altBias)}
        catch(e){if(e===timeout)continue;throw e}
        if(other){
          for(const j of pending)if(other[j]!==witness[j]){pending.delete(j);altBias[j]=-1}
        }else{
          const immediate=nodes===before+1;
          const step={i,v:witness[i],kind:immediate?'contradiction':'search',
            source:immediate?conflict.name:'全部已知条件',focus:immediate?conflict.focus:[],branches:nodes-before};
          if(immediate){
            // Replay the rejected assumption for a short, checkable proof.
            const trial=base.slice(),offset=steps.length;
            trial[i]=1-witness[i];record=true;
            propagate(trial,i);
            record=false;
            step.trace=steps.splice(offset);
          }
          steps.push(step);
          pending.delete(i);
          // Subsequent moves may now have a simple local explanation.
          const offset=steps.length;
          base[i]=witness[i];record=true;
          if(!propagate(base,i))throw Error('内部验证失败，已停止显示步骤');
          record=false;
          for(let j=offset;j<steps.length;j++)pending.delete(steps[j].i);
        }
      }
    }
    return result(pending.size?'partial':'ok',{unverified:pending.size,
      ambiguous:ids.filter(i=>base[i]===-1).length-pending.size});
  }
  return {solve,normalize,validate,coord,meta,clues,geometry};
}
if(typeof module!=='undefined')module.exports=mineLogic();



