// 角色能力與對手的畫面效果：衝撞護盾、閃現殘影、對手名牌
import * as THREE from 'three'; import { FXU, FXD } from './post.js'; import { Ghost } from './view.js'; import { damp } from './util.js';
const V3 = THREE.Vector3;
// 裝甲衝撞：罩在前方的弧形護盾，畫在動態模糊之後
export class Shield {
  constructor(scene) { this.u = { ...FXU, uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(3.2, 1.35, .22) } }; const g = new THREE.SphereGeometry(1.75, 48, 28, 0, 6.2832, 0, 1.75).rotateX(-Math.PI / 2); this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: `varying vec3 vN,vV,vP; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`, fragmentShader: FXD + `varying vec3 vN,vV,vP; uniform float uT,uA; uniform vec3 uC; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float z=-vP.z/1.75; vec2 h=vec2(atan(vP.y,vP.x)*3.82,z*7.-uT*5.); vec2 q=abs(fract(h)-.5); float e=smoothstep(.40,.49,max(q.x,q.y)); float a=(pow(f,2.2)*.85+e*.22)*smoothstep(-.25,.35,z); gl_FragColor=vec4(uC*a*uA*occ(),1.); }` })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 18; scene.add(this.m); this.k = 0; }
  update(dt, t, ch, left) { this.k = damp(this.k, left > 0 ? 1 : 0, 12, dt); this.m.visible = this.k > .02; if (!this.m.visible) return; this.u.uT.value = t; this.u.uA.value = this.k * (left > 0 && left < .7 ? .45 + .55 * Math.sin(t * 40) ** 2 : 1); this.m.position.copy(ch.root.localToWorld(new V3(0, .95, -.35))); this.m.quaternion.copy(ch.root.quaternion); this.m.scale.setScalar(.8 + .2 * this.k); }
}
// 閃現：在起點到終點之間留下三個逐漸淡掉的殘影
export class Echo {
  constructor(scene) { this.scene = scene; this.kits = {}; this.L = []; }
  fire(id, ch, from, to, f, u) { const k = this.kits[id] ??= [0, 1, 2].reduce(L => [...L, new Ghost(this.scene, ch, L[0])], []); k.forEach((g, i) => { g.U.uC.value.setRGB(...ch.hero.glow.map(x => x * .62 + .1)); const a = i / 3; this.L.push({ g, p: from.map((x, j) => x + (to[j] - x) * a), f: [...f], u: [...u], t: .30 + i * .07, T: .30 + i * .07 }); }); }
  update(dt, t) { this.L = this.L.filter(o => { o.t -= dt; if (o.t <= 0) { o.g.hide(); return false; } o.g.set(o.p, o.f, o.u, .9 * o.t / o.T, t); return true; }); }
}
// 對手頭上的名牌：遠看也知道是誰，離太近會淡掉
export class Tag {
  constructor(scene, hero) { const c = document.createElement('canvas'); c.width = 256; c.height = 72; const x = c.getContext('2d'); for (let q = 40; q > 14; q -= 2) { x.font = `italic 900 ${q}px "Avenir Next","Segoe UI","Noto Sans TC",sans-serif`; if (x.measureText(hero.name).width < 236) break; } /* 暱稱太長就縮小 */ x.textAlign = 'center'; x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = '#04283e'; x.strokeText(hero.name, 128, 42); x.fillStyle = '#fff'; x.fillText(hero.name, 128, 42); const g = hero.glow, m = Math.max(...g); x.fillStyle = `rgb(${g.map(q => Math.round(255 * Math.pow(q / m, .45))).join()})`; x.beginPath(); x.moveTo(116, 54); x.lineTo(140, 54); x.lineTo(128, 68); x.fill(); const t = new THREE.CanvasTexture(c); this.m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); this.m.renderOrder = 30; this.m.visible = false; scene.add(this.m); }
  update(p, up, L) { const a = Math.min(1, (L - 5) / 4) * Math.min(1, (190 - L) / 40); this.m.visible = a > .02; if (!this.m.visible) return; this.m.position.copy(p).addScaledVector(up, 2.55 + L * .012); const s = 1.5 + L * .052; this.m.scale.set(s, s * 72 / 256, 1); this.m.material.opacity = a * .95; }
}
