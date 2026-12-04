// 用与页面完全相同的 three.js 路径把模型摊平成世界空间四边形，交给 Python 光栅化
const path = require('path');
const fs = require('fs');
const THREE = require(path.join(__dirname, '..', 'assets', 'three.min.js'));
const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'street.js'), 'utf8');
const win = {};
new Function('window', src)(win);
const M = win.MW_STREET;
const D2R = Math.PI / 180;

const UV_A = [[0,1],[1,1],[1,0],[0,0]], UV_B = [[0,0],[1,0],[1,1],[0,1]];
function faceQuad(face, x1,y1,z1, x2,y2,z2){
  switch(face){
    case 'north': return {P:[[x2,y1,z1],[x1,y1,z1],[x1,y2,z1],[x2,y2,z1]],U:UV_A};
    case 'south': return {P:[[x1,y1,z2],[x2,y1,z2],[x2,y2,z2],[x1,y2,z2]],U:UV_A};
    case 'west':  return {P:[[x1,y1,z1],[x1,y1,z2],[x1,y2,z2],[x1,y2,z1]],U:UV_A};
    case 'east':  return {P:[[x2,y1,z2],[x2,y1,z1],[x2,y2,z1],[x2,y2,z2]],U:UV_A};
    case 'up':    return {P:[[x1,y2,z2],[x2,y2,z2],[x2,y2,z1],[x1,y2,z1]],U:UV_A};
    default:      return {P:[[x1,y1,z1],[x2,y1,z1],[x2,y1,z2],[x1,y1,z2]],U:UV_B};
  }
}
const texSize = {};
M.tex.forEach(t => texSize[t.i] = [t.w, t.h]);

const quads = [];
const root = new THREE.Group();
root.position.set(-(M.box[0]+M.box[3])/2, -(M.box[1]+M.box[4])/2, -(M.box[2]+M.box[5])/2);

function pivot(o, r){
  const m = new THREE.Matrix4();
  m.makeTranslation(o[0],o[1],o[2]);
  m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0]*D2R,r[1]*D2R,r[2]*D2R,'ZYX')));
  m.multiply(new THREE.Matrix4().makeTranslation(-o[0],-o[1],-o[2]));
  return m;
}
function walk(nodes, parent){
  nodes.forEach(nd => {
    if (nd.c){
      const c = M.cubes[nd.c]; if(!c) return;
      const g = new THREE.Group();
      g.applyMatrix4(pivot(c.o || [0,0,0], c.r || [0,0,0]));
      parent.add(g);
      const [x1,y1,z1] = c.f, [x2,y2,z2] = c.t;
      for (const key in c.fa){
        const f = c.fa[key];
        const {P,U} = faceQuad(key,x1,y1,z1,x2,y2,z2);
        const tid = (f.texture===undefined||f.texture===null) ? null : f.texture;
        const sz = texSize[tid] || [16,16];
        const a = f.uv || [0,0,sz[0],sz[1]];
        const u1=a[0]/sz[0], v1=a[1]/sz[1], u2=a[2]/sz[0], v2=a[3]/sz[1];
        const rot = ((f.rotation||0)/90|0)&3;
        const V = P.map(p => new THREE.Vector3(p[0],p[1],p[2]));
        const UV = U.map((_,i)=>{ const q=U[(i+rot)&3]; return [q[0]?u2:u1, q[1]?v2:v1]; });
        quads.push({v:V, uv:UV, tex:tid});
      }
    } else {
      const g = new THREE.Group();
      g.applyMatrix4(pivot(nd.o || [0,0,0], nd.r || [0,0,0]));
      parent.add(g);
      walk(nd.ch, g);
    }
  });
}
walk(M.tree, root);
root.updateMatrixWorld(true);

const out = quads.map(q => {
  const w = q.v.map(v => { const p = v.clone().applyMatrix4(root.matrixWorld); return [p.x,p.y,p.z]; });
  return { v:w, uv:q.uv, tex:q.tex };
});
fs.writeFileSync(path.join(__dirname, 'geo.json'), JSON.stringify({box:M.box, tex:M.tex, quads:out}));
console.log('quads=' + out.length + ' cubes=' + Object.keys(M.cubes).length);
