'use strict';
// Independent exhaustive reference for small boards. Run with node test.cjs.
const assert=require('node:assert/strict');
const {solve,meta,clues}=require('./solver.js');
const ids=Array.from({length:9},(_,i)=>i);
const dist=(i,j)=>[Math.abs(i%3-j%3),Math.abs(Math.floor(i/3)-Math.floor(j/3))];
const orth=(i,j)=>dist(i,j).reduce((a,b)=>a+b)===1;
const diag=(i,j)=>Math.max(...dist(i,j))===1;
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const models=Array.from({length:512},(_,mask)=>{
  const mines=ids.filter(i=>mask>>i&1),safe=ids.filter(i=>!(mask>>i&1));
  function components(a,adj){
    const groups=[],rest=new Set(a);
    while(rest.size){
      const g=[rest.values().next().value];rest.delete(g[0]);
      for(const i of g)for(const j of rest)if(adj(i,j)){g.push(j);rest.delete(j)}
      groups.push(g);
    }
    return groups;
  }
  const groups=components(mines,orth);
  const triples=lines.filter(line=>line.every(j=>mines.includes(j)));
  const degrees=mines.map(i=>mines.filter(j=>orth(i,j)).length);
  const allowed={
    Q:[0,1,3,4].every(i=>[i,i+1,i+3,i+4].some(j=>mines.includes(j))),
    B:lines.slice(0,6).every(l=>l.filter(j=>mines.includes(j)).length===mines.length/3),
    T:!triples.length,"T'":mines.every(i=>triples.some(l=>l.includes(i))),
    D:groups.every(g=>g.length===2),U:groups.every(g=>g.length===1),
    "D'":components(mines,diag).every(g=>lines.slice(0,6).some(l=>g.every(i=>l.includes(i)))&&components(g,orth).length===1),
    C:components(mines,diag).length<=1,
    S:groups.length===1&&degrees.every(d=>d<=2)&&degrees.filter(d=>d===1).length===2,
    O:components(safe,orth).length<=1&&groups.every(g=>g.some(j=>j!==4)),
    H:mines.every(i=>mines.every(j=>dist(i,j).join()==='1,0'?false:true)),
    A:mines.every(i=>mines.every(j=>dist(i,j).sort().join()!=='1,2'))
  };
  return {mines,mask,allowed};
});
let seed=414;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
function check(p,possible){
  const r=solve(p);
  assert.equal(r.status,possible.length?'ok':'conflict',JSON.stringify(p));
  const expected={};
  if(possible.length)for(const i of ids)if(p.cells[i]==='.'){
    const values=new Set(possible.map(m=>m.mask>>i&1));
    if(values.size===1)expected[i]=values.values().next().value;
  }
  assert.deepEqual(Object.fromEntries(r.steps.map(s=>[s.i,s.v])),expected,JSON.stringify(p));
}
const base={n:3,mode:'#',rules:[],flip:false,total:null};
const keys=Object.keys(meta);
let checks=0;
for(const k of keys)for(let t=0;t<60;t++){
  const rules=t%3?[k]:[k,keys[rand(keys.length)]];
  const cells=ids.map(()=>['F','*','.','.','.','.'][rand(6)]);
  const total=t%2?null:rand(10);
  const possible=models.filter(m=>rules.every(r=>m.allowed[r])&&(total===null||total===m.mines.length)
    &&cells.every((c,i)=>c==='.'||m.mines.includes(i)===(c==='F')));
  check({...base,rules,cells,total},possible);checks++;
}
function evalClue(m,i,k,flip){
  const mines=m.mines;
  const ring=[-3,-2,1,4,3,2,-1,-4].map(d=>diag(i,i+d)&&mines.includes(i+d)?'1':'0').join('');
  const cut=Math.max(0,ring.indexOf('0'));
  const runs=(ring.slice(cut)+ring.slice(0,cut)).split('0').filter(Boolean).map(x=>x.length).sort();
  if(k==='W')return runs.join('')||'0';
  if(k==="W'")return String(runs.at(-1)||0);
  if(k==='P')return String(runs.length);
  if(k[0]==='E'){
    function sight(d){
      let j=i;
      while(ids.includes(j+d)&&orth(j,j+d)&&!mines.includes(j+d))j+=d;
      return (j-i)/d;
    }
    const h=sight(1)+sight(-1),v=sight(3)+sight(-3);
    return k==='E'?String(1+h+v):h===v?'0':h>v?'↔'+(h-v):'↕'+(v-h);
  }
  let count=0;
  for(const j of mines){
    const [x,y]=dist(i,j);
    if(k==='K'?x*y===2:k==="X'"?orth(i,j):k.includes('X')?x*y===0:diag(i,j)){
      count+=(j+Number(flip))%2?(k.includes('M')?2:1)*(k.includes('N')?-1:1):1;
    }
  }
  return String(Math.abs(count));
}
for(const k of Object.keys(clues))for(let j=0;j<36;j++){
  const i=rand(9),flip=!!(j%2),sample=models[rand(512)];
  const cells=ids.map(t=>rand(4)?'.':sample.mines.includes(t)?'F':'*');
  const v=evalClue(sample,i,k,flip);
  const visible=k.includes('L')?String(Number(v)+1):v;
  cells[i]=k+':'+visible;
  const possible=models.filter(m=>cells.every((s,t)=>s==='.'||m.mines.includes(t)===(s==='F'))).filter(m=>{
    const actual=evalClue(m,i,k,flip);
    return k.includes('L')?Math.abs(Number(visible)-Number(actual))===1:actual===visible;
  });
  check({...base,cells,flip},possible);checks++;
}
console.log(checks+' checks passed');

