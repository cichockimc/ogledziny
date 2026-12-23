import * as T from './engine.js';

// Project the grip, not a fixed screen rectangle. This follows the driver's
// gaze, zoom and aspect ratio. Allow a fingertip even at the widest angle.
export function stalkTarget(stalk, camera, canvas) {
  const a=new T.Vector3(), b=new T.Vector3();
  function project(p,x,r) {
    stalk.localToWorld(p.set(x,0,11)).project(camera);
    p.x=r.left+(p.x+1)*r.width/2;
    p.y=r.top+(1-p.y)*r.height/2;
  }
  return e => {
    const r=canvas.getBoundingClientRect();
    project(a,-27,r);
    project(b,27,r);
    if (a.z < -1 || a.z > 1 || b.z < -1 || b.z > 1) return false;
    const dx=b.x-a.x, dy=b.y-a.y, len2=dx*dx+dy*dy;
    const x=e.clientX-a.x, y=e.clientY-a.y;
    const t=T.MathUtils.clamp((x*dx+y*dy)/(len2 || 1),0,1);
    const radius=Math.max(e.pointerType==='touch' ? 22 : 12,Math.sqrt(len2)*.24);
    return Math.hypot(x-dx*t,y-dy*t) <= radius;
  };
}

export function lightingControls(query, setLights, setNight) {
  const lights=document.getElementById('b-lights'), sky=document.getElementById('b-night');
  const names=['Wyłączone','Pozycyjne','Mijania'];
  let night=query.has('night');
  let mode=['0','1','2'].indexOf(query.get('lights'));
  if (mode<0) mode=0;
  function showMode() {
    setLights(mode);
    lights.dataset.mode=String(mode);
    lights.querySelector('span').textContent=names[mode];
    lights.setAttribute('aria-label','Światła ' + names[mode].toLowerCase() +
      '. Przełącz na ' + names[(mode+1)%3].toLowerCase());
  }
  function showTime() {
    setNight(night);
    sky.setAttribute('aria-pressed',String(night));
    document.body.classList.toggle('night',night);
  }
  function cycle() {
    mode=(mode+1)%3;
    showMode();
  }
  showTime();
  showMode();
  lights.addEventListener('click',cycle);
  sky.addEventListener('click',()=>{ night=!night; showTime(); });
  document.body.classList.add('lighting');
  return cycle;
}
