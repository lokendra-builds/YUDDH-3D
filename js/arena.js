import*as e from"three";import{mergeVertices as It}from"three/addons/utils/BufferGeometryUtils.js";const N=6.8,V=9,Qe=-.9;function U(i){let a=i>>>0;return function(){a=a+1831565813>>>0;let s=a;return s=Math.imul(s^s>>>15,s|1),s^=s+Math.imul(s^s>>>7,s|61),((s^s>>>14)>>>0)/4294967296}}function te(i,a){const s=document.createElement("canvas");return s.width=i,s.height=a,s}function J(i,{srgb:a=!0,repeat:s=null,aniso:o=4}={}){const n=new e.CanvasTexture(i);return a&&(n.colorSpace=e.SRGBColorSpace),s&&(n.wrapS=n.wrapT=e.RepeatWrapping,n.repeat.set(s[0],s[1])),n.anisotropy=o,n}function Lt(i,a,s,o,n,t=255,r=.06){for(let l=0;l<o;l++){const f=n()<.5?0:t;i.fillStyle=`rgba(${f},${f},${f},${r*n()})`;const d=1+n()*3;i.fillRect(n()*a,n()*s,d,d)}}function Qt(i){const o=te(2048,1024),n=o.getContext("2d"),t=U(7),r=1024/2,l=n.createLinearGradient(0,0,0,1024);l.addColorStop(0,"#070a1f"),l.addColorStop(.22,"#141a3f"),l.addColorStop(.36,"#33295a"),l.addColorStop(.44,"#7a4268"),l.addColorStop(.485,"#d8745a"),l.addColorStop(.5,"#f3a463"),l.addColorStop(.5001,"#3b2a3e"),l.addColorStop(1,"#1b1424"),n.fillStyle=l,n.fillRect(0,0,2048,1024);for(let g=0;g<900;g++){const M=Math.pow(t(),1.6)*r*.8,h=t()*2048,x=(1-M/(r*.8))*(.3+t()*.7);n.fillStyle=`rgba(255,${230+t()*25|0},${210+t()*45|0},${x})`;const C=t()<.04?2:1;n.fillRect(h,M,C,C)}for(const g of[-2048,0,2048]){const M=i*2048+g,h=n.createRadialGradient(M,r-10,0,M,r-10,520);h.addColorStop(0,"rgba(255,214,150,0.95)"),h.addColorStop(.08,"rgba(255,170,100,0.6)"),h.addColorStop(.35,"rgba(240,110,90,0.18)"),h.addColorStop(1,"rgba(240,110,90,0)"),n.fillStyle=h,n.fillRect(M-520,0,1040,r)}for(let g=0;g<26;g++){const M=r-40-t()*190,h=t()*2048,x=120+t()*380,C=.03+t()*.06;n.fillStyle=`rgba(255,150,140,${C})`;for(const k of[-2048,0,2048])n.beginPath(),n.ellipse(h+k,M,x,3+t()*6,0,0,Math.PI*2),n.fill()}const f=(i+.5)%1*2048,d=r*.42,u=n.createRadialGradient(f,d,0,f,d,90);u.addColorStop(0,"rgba(220,225,255,0.35)"),u.addColorStop(1,"rgba(220,225,255,0)"),n.fillStyle=u,n.fillRect(f-90,d-90,180,180),n.fillStyle="#e9e6f5",n.beginPath(),n.arc(f,d,16,0,Math.PI*2),n.fill(),n.fillStyle="#1d2048",n.beginPath(),n.arc(f+7,d-4,14,0,Math.PI*2),n.fill();const p=[{amp:95,base:30,col:"#5a3b63",fade:"#7c4a66",k:[2,3,7,13],seed:1},{amp:70,base:12,col:"#3a2747",fade:"#4d3150",k:[3,5,11,19],seed:2},{amp:42,base:-2,col:"#231a2e",fade:"#2e2134",k:[4,9,17,29],seed:3}];for(const g of p){const M=U(g.seed*101),h=g.k.map(()=>M()*Math.PI*2),x=g.k.map((D,S)=>1/(S+1)+M()*.3),C=x.reduce((D,S)=>D+S,0);n.beginPath(),n.moveTo(0,1024);for(let D=0;D<=2048;D+=4){const S=D/2048;let G=0;for(let T=0;T<g.k.length;T++)G+=x[T]*Math.sin(S*Math.PI*2*g.k[T]+h[T]);G=G/C*.5+.5,G=Math.pow(G,1.4),n.lineTo(D,r-g.base-G*g.amp)}n.lineTo(2048,1024),n.closePath();const k=n.createLinearGradient(0,r-g.base-g.amp,0,r+10);k.addColorStop(0,g.col),k.addColorStop(1,g.fade),n.fillStyle=k,n.fill()}const m=n.createLinearGradient(0,r-30,0,r+40);m.addColorStop(0,"rgba(74,52,80,0)"),m.addColorStop(.55,"rgba(74,52,80,0.85)"),m.addColorStop(1,"rgba(74,52,80,1)"),n.fillStyle=m,n.fillRect(0,r-30,2048,70),n.fillStyle="#4a3450",n.fillRect(0,r+40,2048,1024);const b=J(o,{aniso:1});return b.mapping=e.EquirectangularReflectionMapping,b}function eo(){const s=1024/V,o=te(2048,2048),n=te(2048,2048),t=o.getContext("2d"),r=n.getContext("2d"),l=U(42);t.fillStyle="#2a2524",t.fillRect(0,0,2048,2048),r.fillStyle="#000",r.fillRect(0,0,2048,2048);const f=(h,x,C,k,D,S)=>{const G=F=>{F.beginPath(),F.arc(1024,1024,x*s,C,k),F.arc(1024,1024,h*s,k,C,!0),F.closePath()};G(t);const T=92+D;t.fillStyle=`rgb(${T+S},${T-4},${T-8-S*.5})`,t.fill(),t.lineWidth=5,t.strokeStyle="rgba(20,16,16,0.9)",t.stroke(),G(r);const L=150+D*2;r.fillStyle=`rgb(${L},${L},${L})`,r.fill(),r.lineWidth=7,r.strokeStyle="#000",r.stroke()},d=[];let u=2.3;for(;u<V;){const h=u<N?.9:.75;let x=Math.min(u+h,V+.05);u<N&&x>N-.12&&(x=N-.12),d.push([u,x]),u=x<N&&x>=N-.12?N+.12:x}for(const[h,x]of d){const C=h>N,k=Math.max(8,Math.round(Math.PI*2*(h+x)*.5/(C?.95:1.25))),D=l()*Math.PI*2;for(let S=0;S<k;S++){const G=D+S/k*Math.PI*2,T=D+(S+1)/k*Math.PI*2,L=(l()-.5)*26-(C?24:0);f(h,x,G,T,L,l()*10)}}t.beginPath(),t.arc(1024,1024,2.3*s,0,Math.PI*2),t.fillStyle="#4b4241",t.fill(),r.beginPath(),r.arc(1024,1024,2.3*s-3,0,Math.PI*2),r.fillStyle="#a0a0a0",r.fill(),Lt(t,2048,2048,6e4,l,255,.08);for(let h=0;h<260;h++){t.strokeStyle=`rgba(15,12,12,${.15+l()*.25})`,t.lineWidth=1+l();let x=l()*2048,C=l()*2048;t.beginPath(),t.moveTo(x,C);for(let k=0;k<4;k++)x+=(l()-.5)*40,C+=(l()-.5)*40,t.lineTo(x,C);t.stroke()}const p="#c79a4a",m="#6e4f22",b=(h,x,C)=>{h.save(),h.translate(1024,1024),C(h,x),h.restore()},g=(h,x)=>{const C=x?"#e0e0e0":p,k=x?"#e0e0e0":p,D=x?"#606060":m;h.lineJoin="round",h.strokeStyle=k,h.lineWidth=10,h.beginPath(),h.arc(0,0,2.2*s,0,Math.PI*2),h.stroke(),h.lineWidth=4,h.beginPath(),h.arc(0,0,1.95*s,0,Math.PI*2),h.stroke();for(let S=0;S<48;S++){const G=S/48*Math.PI*2,T=1.97*s,L=(S%6===0?2.18:2.08)*s;h.lineWidth=S%6===0?6:3,h.beginPath(),h.moveTo(Math.cos(G)*T,Math.sin(G)*T),h.lineTo(Math.cos(G)*L,Math.sin(G)*L),h.stroke()}h.beginPath();for(let S=0;S<16;S++){const G=S/16*Math.PI*2-Math.PI/2,T=(S%2===0?S%4===0?1.85:1.35:.62)*s,L=Math.cos(G)*T,F=Math.sin(G)*T;S===0?h.moveTo(L,F):h.lineTo(L,F)}h.closePath(),h.fillStyle=D,h.fill(),h.lineWidth=6,h.strokeStyle=k,h.stroke(),h.beginPath(),h.arc(0,0,.78*s,0,Math.PI*2),h.fillStyle=x?"#909090":"#3a2f2b",h.fill(),h.lineWidth=8,h.strokeStyle=k,h.stroke(),h.fillStyle=C;for(let S=0;S<3;S++)h.save(),h.rotate(S/3*Math.PI*2),h.beginPath(),h.arc(0,-.3*s,.38*s,-Math.PI*.5,Math.PI*.6,!1),h.arc(.1*s,-.36*s,.26*s,Math.PI*.55,-Math.PI*.45,!0),h.closePath(),h.fill(),h.restore();h.beginPath(),h.arc(0,0,.1*s,0,Math.PI*2),h.fill()};b(t,!1,g),b(r,!0,g);for(const[h,x,C]of[[t,"#8a6a3c",.2],[r,"#d0d0d0",.2]])h.beginPath(),h.arc(1024,1024,N*s,0,Math.PI*2),h.lineWidth=C*s,h.strokeStyle=x,h.stroke();t.beginPath(),t.arc(1024,1024,N*s,0,Math.PI*2),t.lineWidth=.08*s,t.strokeStyle="#e8c27a",t.stroke();const M=t.createRadialGradient(1024,1024,0,1024,1024,V*s);return M.addColorStop(0,"rgba(255,240,220,0.05)"),M.addColorStop(.7,"rgba(0,0,0,0)"),M.addColorStop(1,"rgba(0,0,0,0.35)"),t.fillStyle=M,t.fillRect(0,0,2048,2048),{map:o,bump:n}}function _t(i,a,s,o,n,t=[86,76,72]){const r=te(i,a),l=r.getContext("2d"),f=U(n);l.fillStyle="#1e1a19",l.fillRect(0,0,i,a);const d=a/s;for(let u=0;u<s;u++){const p=i/o,m=u%2*p*.5;for(let b=-1;b<=o;b++){const g=(f()-.5)*22;l.fillStyle=`rgb(${t[0]+g|0},${t[1]+g|0},${t[2]+g|0})`,l.fillRect(b*p+m+2,u*d+2,p-4,d-4)}}return Lt(l,i,a,i*a/40,f,255,.1),r}function to(){const a=te(512,512),s=a.getContext("2d"),o=U(99);s.fillStyle="#191516",s.fillRect(0,0,512,512);const n=4,t=512/n;for(let r=0;r<n;r++)for(let l=0;l<n;l++){const f=46+(o()-.5)*16;s.fillStyle=`rgb(${f+4|0},${f|0},${f-2|0})`,s.fillRect(l*t+3,r*t+3,t-6,t-6)}return Lt(s,512,512,9e3,o,255,.08),a}function oo(){const s=te(128,320),o=s.getContext("2d"),n=o.createLinearGradient(0,0,0,320);n.addColorStop(0,"#5e1418"),n.addColorStop(1,"#3a0c14"),o.fillStyle=n,o.fillRect(0,0,128,320),o.strokeStyle="#c99a4c",o.lineWidth=4,o.strokeRect(8,8,112,280),o.fillStyle="#c99a4c",o.fillRect(8,268,112,4),o.save(),o.translate(128/2,110),o.beginPath();for(let t=0;t<16;t++){const r=t/16*Math.PI*2-Math.PI/2,l=t%2===0?t%4===0?44:32:15;t===0?o.moveTo(Math.cos(r)*l,Math.sin(r)*l):o.lineTo(Math.cos(r)*l,Math.sin(r)*l)}o.closePath(),o.fill(),o.fillStyle="#4a1016",o.beginPath(),o.arc(0,0,11,0,Math.PI*2),o.fill(),o.restore(),o.fillStyle="#c99a4c";for(let t=0;t<3;t++)o.fillRect(128/2-22,190+t*18,44,6);return o.globalCompositeOperation="destination-out",o.beginPath(),o.moveTo(0,320),o.lineTo(128/2,290),o.lineTo(128,320),o.fill(),s}function Et(i="rgba(255,220,160,1)",a="rgba(255,140,50,0.5)"){const o=te(128,128),n=o.getContext("2d"),t=n.createRadialGradient(128/2,128/2,0,128/2,128/2,128/2);return t.addColorStop(0,i),t.addColorStop(.25,a),t.addColorStop(1,"rgba(0,0,0,0)"),n.fillStyle=t,n.fillRect(0,0,128,128),o}function ao(){const s=te(8,64),o=s.getContext("2d"),n=o.createLinearGradient(0,0,0,64);return n.addColorStop(0,"rgba(255,255,255,0)"),n.addColorStop(.42,"rgba(255,255,255,0.35)"),n.addColorStop(.5,"rgba(255,255,255,1)"),n.addColorStop(.58,"rgba(255,255,255,0.35)"),n.addColorStop(1,"rgba(255,255,255,0)"),o.fillStyle=n,o.fillRect(0,0,8,64),s}function no(i,a){a.shadowMap.enabled=!0,a.shadowMap.type=e.PCFSoftShadowMap,a.toneMapping=e.ACESFilmicToneMapping,a.toneMappingExposure=1.15,a.outputColorSpace=e.SRGBColorSpace;const s=Math.min(8,a.capabilities.getMaxAnisotropy()),o=new e.Group;o.name="arena",i.add(o);const n=new e.Vector3(-.62,.5,.6).normalize(),t=Math.atan2(n.z,n.x)/(Math.PI*2)+.5;i.background=Qt(t),i.backgroundIntensity=1,i.fog=new e.Fog(4863056,20,75);const r=new e.HemisphereLight(10128584,3810848,1.5);o.add(r);const l=new e.DirectionalLight(16763034,2.6);l.position.copy(n).multiplyScalar(16),l.target.position.set(0,0,0),l.castShadow=!0,l.shadow.mapSize.set(2048,2048);const f=l.shadow.camera;f.left=-9.5,f.right=9.5,f.top=9.5,f.bottom=-9.5,f.near=2,f.far=34,f.updateProjectionMatrix(),l.shadow.bias=-4e-4,l.shadow.normalBias=.03,l.shadow.radius=3,o.add(l),o.add(l.target);const d=new e.DirectionalLight(8359167,.6);d.position.set(6,5,-8),o.add(d);const u=eo(),p=J(u.map,{aniso:s}),m=J(u.bump,{srgb:!1,aniso:s}),b=new e.MeshStandardMaterial({map:p,bumpMap:m,bumpScale:1.2,roughness:.82,metalness:.05}),g=new e.Mesh(new e.CircleGeometry(V,96),b);g.rotation.x=-Math.PI/2,g.receiveShadow=!0,g.name="stageFloor",o.add(g);const M=J(ao(),{srgb:!1,aniso:1}),h=new e.MeshBasicMaterial({color:16760944,transparent:!0,opacity:.95,blending:e.AdditiveBlending,depthWrite:!1,fog:!1}),x=new e.Mesh(new e.RingGeometry(N-.035,N+.035,160,1),h);x.rotation.x=-Math.PI/2,x.position.y=.012,o.add(x);const C=new e.RingGeometry(N-.35,N+.35,160,1);{const w=C.attributes.position,z=C.attributes.uv;for(let P=0;P<w.count;P++){const R=Math.hypot(w.getX(P),w.getY(P));z.setXY(P,.5,(R-(N-.35))/.7)}}const k=new e.MeshBasicMaterial({color:16751164,map:M,transparent:!0,opacity:.55,blending:e.AdditiveBlending,depthWrite:!1,fog:!1}),D=new e.Mesh(C,k);D.rotation.x=-Math.PI/2,D.position.y=.01,o.add(D);const S=J(Et(),{aniso:1}),G=new e.MeshBasicMaterial({map:S,color:16752720,transparent:!0,opacity:.18,blending:e.AdditiveBlending,depthWrite:!1}),T=new e.Mesh(new e.PlaneGeometry(5.5,5.5),G);T.rotation.x=-Math.PI/2,T.position.y=.008,o.add(T);const L=J(_t(512,64,2,6,5),{repeat:[14,1],aniso:s}),F=new e.MeshStandardMaterial({map:L,roughness:.9,color:14208196}),oe=new e.Mesh(new e.CylinderGeometry(V,V+.05,.45,96,1,!0),F);oe.position.y=-.225,oe.receiveShadow=!0,o.add(oe);const re=new e.MeshStandardMaterial({color:9206370,roughness:.6,metalness:.3}),ae=new e.Mesh(new e.TorusGeometry(V,.06,6,96),re);ae.rotation.x=Math.PI/2,ae.position.y=0,o.add(ae);const fe=J(_t(256,256,4,4,8,[64,56,54]),{repeat:[10,10],aniso:s}),j=new e.MeshStandardMaterial({map:fe,roughness:.92}),B=new e.Mesh(new e.RingGeometry(V,V+.8,96,1),j);B.rotation.x=-Math.PI/2,B.position.y=-.45,o.add(B);const $=new e.Mesh(new e.CylinderGeometry(V+.8,V+.85,.45,96,1,!0),F);$.position.y=-.675,o.add($);const ne=J(to(),{repeat:[40,40],aniso:s}),ie=new e.MeshStandardMaterial({map:ne,roughness:.95}),K=new e.Mesh(new e.CircleGeometry(90,48),ie);K.rotation.x=-Math.PI/2,K.position.y=Qe,o.add(K);const de=J(_t(256,128,3,3,11,[78,68,66]),{aniso:s}),me=new e.MeshStandardMaterial({map:de,roughness:.92}),Y=14.5,Z=44,ge=Math.PI*2*Y/Z,Q=new e.BoxGeometry(ge*.98,1.1,.6),se=[];for(let w=0;w<Z;w++){const z=w/Z*Math.PI*2,P=Math.abs(((z-Math.PI/4)%(Math.PI/2)+Math.PI/2)%(Math.PI/2));P<.07||P>Math.PI/2-.07||se.push(z)}const Ee=new e.InstancedMesh(Q,me,se.length),A=new e.BoxGeometry(ge*1,.12,.8),pt=new e.MeshStandardMaterial({color:7234140,roughness:.85}),at=new e.InstancedMesh(A,pt,se.length),le=new e.Matrix4,Te=new e.Quaternion,nt=new e.Vector3(0,1,0),st=new e.Vector3(1,1,1);se.forEach((w,z)=>{Te.setFromAxisAngle(nt,-w+Math.PI/2),le.compose(new e.Vector3(Math.cos(w)*Y,Qe+.55,Math.sin(w)*Y),Te,st),Ee.setMatrixAt(z,le),le.compose(new e.Vector3(Math.cos(w)*Y,Qe+1.16,Math.sin(w)*Y),Te,st),at.setMatrixAt(z,le)}),o.add(Ee,at);const mt=11.2,Be=new e.MeshStandardMaterial({color:8006178,roughness:.7}),gt=new e.MeshStandardMaterial({color:6050381,roughness:.9}),Me=new e.MeshStandardMaterial({color:2759704,roughness:.75}),We=new e.MeshStandardMaterial({color:11831878,roughness:.4,metalness:.7}),Ue=new e.CylinderGeometry(.28,.32,5.2,12),kt=new e.BoxGeometry(.95,.5,.95),rt=new e.BoxGeometry(6.4,.42,.5),Ne=new e.BoxGeometry(5.2,.26,.36),Oe=new e.BoxGeometry(7.2,.18,1.3),he=new e.CylinderGeometry(.33,.33,.12,12),Mt=[0,Math.PI/2,Math.PI,Math.PI*1.5],be=[],Ve=[];for(const w of Mt){const z=new e.Group;z.position.set(Math.cos(w)*mt,Qe,Math.sin(w)*mt),z.rotation.y=-w+Math.PI/2;for(const ee of[-1,1]){const q=ee*2.4,He=new e.Mesh(kt,gt);He.position.set(q,.25,0);const Ae=new e.Mesh(Ue,Be);Ae.position.set(q,.5+2.6,0);const c=new e.Mesh(he,We);c.position.set(q,.75,0);const v=new e.Mesh(he,We);v.position.set(q,5.2,0),z.add(He,Ae,c,v),be.push(z)}const P=new e.Mesh(Ne,Be);P.position.y=4.6;const R=new e.Mesh(rt,Me);R.position.y=5.85;const W=new e.Mesh(Oe,Me);W.position.y=6.15;for(const ee of[-1,1]){const q=new e.Mesh(Oe,Me);q.scale.set(.16,1,1),q.position.set(ee*3.75,6.3,0),q.rotation.z=ee*.45,z.add(q)}const ce=new e.Mesh(new e.BoxGeometry(.9,.7,.1),We);ce.position.set(0,5.22,.2),z.add(P,R,W,ce),o.add(z),Ve.push(z)}const je=J(oo(),{aniso:s}),xt=new e.MeshStandardMaterial({map:je,side:e.DoubleSide,roughness:.85,alphaTest:.5}),it=new e.PlaneGeometry(1,2.5,1,6);it.translate(0,-1.25,0);const Ie=[];for(const w of Ve){const z=new e.Group;z.position.set(0,4.45,0);const P=new e.Mesh(it,xt);z.add(P),w.add(z),Ie.push(z)}const lt=10.4,yt=new e.CylinderGeometry(.55,.3,.45,10,1,!0),St=new e.CircleGeometry(.5,10),wt=new e.CylinderGeometry(.1,.22,1.3,8),$e=new e.CylinderGeometry(.45,.55,.2,10),Re=new e.MeshStandardMaterial({color:5914148,roughness:.45,metalness:.75,side:e.DoubleSide}),bt=new e.MeshBasicMaterial({color:16734746}),ke=new e.ConeGeometry(.32,1,8,1,!0);ke.translate(0,.5,0);const De=new e.MeshBasicMaterial({color:16738842,transparent:!0,opacity:.85,blending:e.AdditiveBlending,depthWrite:!1,side:e.DoubleSide,fog:!1}),qe=new e.MeshBasicMaterial({color:16765562,transparent:!0,opacity:.9,blending:e.AdditiveBlending,depthWrite:!1,side:e.DoubleSide,fog:!1}),Pt=new e.SpriteMaterial({map:S,color:16748608,transparent:!0,opacity:.8,blending:e.AdditiveBlending,depthWrite:!1,fog:!1}),Pe=[];[Math.PI/4,3*Math.PI/4,5*Math.PI/4,7*Math.PI/4].forEach((w,z)=>{const P=new e.Group;P.position.set(Math.cos(w)*lt,Qe,Math.sin(w)*lt);const R=new e.Mesh($e,Re);R.position.y=.1;const W=new e.Mesh(wt,Re);W.position.y=.85;const ce=new e.Mesh(yt,Re);ce.position.y=1.65;const ee=new e.Mesh(St,bt);ee.rotation.x=-Math.PI/2,ee.position.y=1.78;const q=new e.Group;q.position.y=1.75;const He=new e.Mesh(ke,De),Ae=new e.Mesh(ke,qe);Ae.scale.set(.55,.65,.55);const c=new e.Mesh(ke,De);c.scale.set(.6,.8,.6),c.position.set(.15,0,.05),q.add(He,c,Ae);const v=new e.Sprite(Pt);v.scale.set(2.6,2.6,1),v.position.y=2.2,P.add(R,W,ce,ee,q,v),o.add(P),Pe.push({group:P,flames:q,outer:He,outer2:c,inner:Ae,glow:v,phase:z*1.7+.3})});const ut=[];for(const w of[0,2]){const z=new e.PointLight(16742954,30,22,1.6);z.position.copy(Pe[w].group.position).add(new e.Vector3(0,2.3,0)),o.add(z),ut.push({light:z,base:30,phase:Pe[w].phase})}const Ye=new e.ConeGeometry(1.4,5.5,7);Ye.translate(0,2.75,0);const Xe=new e.CylinderGeometry(.15,.2,1.2,5);Xe.translate(0,.6,0);const Le=new e.MeshStandardMaterial({color:1845796,roughness:1,flatShading:!0}),Ke=new e.MeshStandardMaterial({color:2759960,roughness:1}),Ge=46,_e=new e.InstancedMesh(Ye,Le,Ge),ft=new e.InstancedMesh(Xe,Ke,Ge),Fe=U(1234);for(let w=0;w<Ge;w++){const z=w/Ge*Math.PI*2+Fe()*.12,P=17+Fe()*10,R=.7+Fe()*.9,W=new e.Vector3(Math.cos(z)*P,Qe,Math.sin(z)*P);Te.setFromAxisAngle(nt,Fe()*Math.PI),le.compose(new e.Vector3(W.x,W.y+1*R,W.z),Te,new e.Vector3(R,R,R)),_e.setMatrixAt(w,le),le.compose(W,Te,new e.Vector3(R,R,R)),ft.setMatrixAt(w,le)}o.add(_e,ft);const ze=140,O=new Float32Array(ze*3),ve=new Float32Array(ze*3),xe=new Float32Array(ze),ye=U(77),dt=(w,z)=>{const P=Pe[ye()*Pe.length|0].group.position;O[w*3]=P.x+(ye()-.5)*.5,O[w*3+1]=P.y+2+(z?ye()*5:0),O[w*3+2]=P.z+(ye()-.5)*.5,ve[w*3]=(ye()-.5)*.3,ve[w*3+1]=.5+ye()*.8,ve[w*3+2]=(ye()-.5)*.3,xe[w]=3+ye()*4};for(let w=0;w<ze;w++)dt(w,!0);const Ce=new e.BufferGeometry;Ce.setAttribute("position",new e.BufferAttribute(O,3).setUsage(e.DynamicDrawUsage));const Ct=new e.PointsMaterial({map:S,color:16752720,size:.12,sizeAttenuation:!0,transparent:!0,opacity:.9,blending:e.AdditiveBlending,depthWrite:!1}),ht=new e.Points(Ce,Ct);ht.frustumCulled=!1,o.add(ht);let Ze=null;function Tt(w){const z=Ze===null?0:Math.min(.1,Math.max(0,w-Ze));Ze=w;for(const R of Pe){const W=w*1+R.phase,ce=.85+.12*Math.sin(W*11.3)+.08*Math.sin(W*17.9+1.3)+.05*Math.sin(W*31.7);R.outer.scale.set(1+.08*Math.sin(W*9.1),ce*1.1,1+.08*Math.cos(W*8.3)),R.outer.rotation.y=W*2.1,R.outer2.scale.set(.6,.75*(1.7-ce),.6),R.outer2.rotation.y=-W*2.7,R.inner.scale.y=.6*ce,R.flames.rotation.z=.06*Math.sin(W*5.3);const ee=2.4+.35*ce;R.glow.scale.set(ee,ee,1)}for(const R of ut){const W=w+R.phase;R.light.intensity=R.base*(.82+.12*Math.sin(W*13.1)+.06*Math.sin(W*23.7))}const P=.5+.5*Math.sin(w*2);h.opacity=.75+.25*P,k.opacity=.35+.3*P,G.opacity=.12+.08*Math.sin(w*1.3);for(let R=0;R<Ie.length;R++)Ie[R].rotation.x=.05*Math.sin(w*1.1+R*1.9)+.03*Math.sin(w*2.3+R);if(z>0){for(let R=0;R<ze;R++){if(xe[R]-=z,xe[R]<=0){dt(R,!1);continue}const W=R*3;ve[W]+=Math.sin(w*.7+R)*.15*z,ve[W+2]+=Math.cos(w*.6+R*1.3)*.15*z,O[W]+=ve[W]*z,O[W+1]+=ve[W+1]*z,O[W+2]+=ve[W+2]*z}Ce.attributes.position.needsUpdate=!0}}return{ringRadius:N,update:Tt,lightningFlash:0}}function Bt(i){const s=U(i),o=new Float32Array(256*256);for(let r=0;r<o.length;r++)o[r]=s();const n=(r,l,f=256,d=256)=>{const u=Math.floor(r),p=Math.floor(l),m=r-u,b=l-p,g=m*m*(3-2*m),M=b*b*(3-2*b),h=(u%f+f)%f,x=(h+1)%f,C=(p%d+d)%d,k=(C+1)%d,D=o[C*256+h],S=o[C*256+x],G=o[k*256+h],T=o[k*256+x];return D+(S-D)*g+(G-D)*M+(D-S-G+T)*g*M};return{noise:n,fbm:(r,l,f=5,d=256,u=256)=>{let p=0,m=.5,b=1,g=0;for(let M=0;M<f;M++)p+=m*n(r*b,l*b,Math.min(256,d*b),Math.min(256,u*b)),g+=m,m*=.5,b*=2;return p/g}}}function so(i,a,s){const o=te(i,a),n=o.getContext("2d"),t=n.createImageData(i,a),r=t.data,l=[0,0,0,255];for(let f=0;f<a;f++)for(let d=0;d<i;d++){s(d,f,l);const u=(f*i+d)*4;r[u]=l[0],r[u+1]=l[1],r[u+2]=l[2],r[u+3]=l[3]}return n.putImageData(t,0,0),o}const et=(i,a,s)=>i+(a-i)*s,Ut=i=>i<0?0:i>1?1:i,we=(i,a,s)=>{const o=Ut((s-i)/(a-i));return o*o*(3-2*o)},Nt=(i,a)=>Math.atan2(a,i)/(Math.PI*2)+.5;function Ot(i,a,s,o,n,t,r,l,f=0){const d=[],u=[[a,s]];let p=a,m=s,b=o;for(let g=0;g<n;g++){b+=(i()-.5)*r;const M=t*(.6+i()*.8);if(p+=Math.cos(b)*M,m+=Math.sin(b)*M,u.push([p,m]),f<2&&i()<l){const h=Ot(i,p,m,b+(i()<.5?-1:1)*(.5+i()*.7),Math.max(2,(n-g)*.5|0),t*.8,r,l*.6,f+1);for(const x of h)x.depth=f+1,d.push(x)}}return u.depth=f,d.unshift(u),d}function pe(i,a){i.beginPath(),i.moveTo(a[0][0],a[0][1]);for(let s=1;s<a.length;s++)i.lineTo(a[s][0],a[s][1]);i.stroke()}function ro(i,a,s,o,n){for(const t of[a,s,o])t.lineCap="round",t.lineJoin="round";for(const t of i){const r=(t.depth===0?1:t.depth===1?.6:.4)*n;s.strokeStyle="rgba(8,6,6,0.85)",s.lineWidth=r*4,pe(s,t),s.strokeStyle="rgba(60,18,6,1)",s.lineWidth=r*1.4,pe(s,t),o.strokeStyle="#e6e6e6",o.lineWidth=r*2.2,pe(o,t),a.strokeStyle="rgba(150,25,4,0.35)",a.lineWidth=r*7,pe(a,t),a.strokeStyle="rgba(230,70,12,0.9)",a.lineWidth=r*2.4,pe(a,t),a.strokeStyle="rgba(255,165,60,1)",a.lineWidth=r*.9,pe(a,t)}}const Vt=.55;function io(i,a){const{fbm:r}=Bt(31),l=256/2,f=so(512,256,(S,G,T)=>{const L=S/512,F=G/256;if(G>l+4){T[0]=22,T[1]=26,T[2]=36;return}const oe=1-F*2,re=(1-oe)*6+oe*1.5,ae=r(L*8,F*8*re*.5+3,6,8,256),fe=r(L*16+5,F*20,4,16,256);let j=we(.35,.75,ae*.8+fe*.3),B=et(9,58,j),$=et(12,66,j),ne=et(20,86,j);const ie=we(0,.5,F);B*=.55+.45*ie,$*=.55+.45*ie,ne*=.6+.4*ie;let K=Math.abs(L-i);K=Math.min(K,1-K);const de=Math.exp(-K*K*220)*we(.25,.5,F);B+=de*(95*(.3+j)),$+=de*(26*(.3+j)),ne+=de*6;const me=we(.38,.5,F);B=et(B,34+de*90,me*.6),$=et($,34+de*22,me*.6),ne=et(ne,44,me*.6);let Y=Math.abs(L-a);Y=Math.min(Y,1-Y);const Z=F-.2,ge=Math.sqrt(Y*Y*4+Z*Z),Q=Math.exp(-ge*ge*260)*(.35+.65*(1-j));B+=Q*120,$+=Q*135,ne+=Q*160,T[0]=Math.min(255,B),T[1]=Math.min(255,$),T[2]=Math.min(255,ne)}),d=te(2048,1024),u=d.getContext("2d");u.imageSmoothingEnabled=!0,u.drawImage(f,0,0,2048,1024);const p=1024/2,m=U(17),b=a*2048,g=1024*.2;u.fillStyle="rgba(220,230,255,0.55)",u.beginPath(),u.arc(b,g,13,0,Math.PI*2),u.fill();const M=(S,G,T,L,F)=>{const oe=U(L),re=F.map(()=>oe()*Math.PI*2);u.beginPath(),u.moveTo(0,1024);for(let ae=0;ae<=2048;ae+=3){const fe=ae/2048;let j=0;F.forEach((ie,K)=>{j+=Math.abs(Math.sin(fe*Math.PI*ie+re[K]))/(K+1)}),j/=1.8;let B=Math.abs(fe-i);B=Math.min(B,1-B);const $=Math.max(0,1-B*16)*1.7,ne=Math.max(0,1-B*120)*.25;u.lineTo(ae,p-G-Math.max(j*S*(1+(oe()-.5)*.08),($-ne)*S*Vt))}u.lineTo(2048,1024),u.closePath(),u.fillStyle=T,u.fill()};M(70,6,"#141820",3,[4,7,13,23]);const h=i*2048,x=p-6-1.45*70*Vt+4,C=u.createRadialGradient(h,x,0,h,x,70);C.addColorStop(0,"rgba(255,190,100,0.95)"),C.addColorStop(.08,"rgba(255,110,30,0.6)"),C.addColorStop(.4,"rgba(200,50,10,0.18)"),C.addColorStop(1,"rgba(255,60,10,0)"),u.fillStyle=C,u.fillRect(h-70,x-70,140,140),u.lineCap="round";for(let S=0;S<4;S++){const G=[[h+(m()-.5)*14,x+4]];let T=G[0][0],L=G[0][1];const F=(m()-.5)*1.4;for(;L<p-4;)L+=8,T+=F*6+(m()-.5)*2,G.push([T,L]);u.strokeStyle="rgba(220,60,12,0.22)",u.lineWidth=5,pe(u,G),u.strokeStyle="rgba(255,120,40,0.3)",u.lineWidth=2,pe(u,G)}M(36,-2,"#0b0d12",9,[6,11,19,31]);const k=u.createLinearGradient(0,p-10,0,p+30);k.addColorStop(0,"rgba(22,27,38,0)"),k.addColorStop(1,"rgba(22,27,38,1)"),u.fillStyle=k,u.fillRect(0,p-10,2048,40),u.fillStyle="#161b26",u.fillRect(0,p+30,2048,1024);const D=J(d,{aniso:1});return D.mapping=e.EquirectangularReflectionMapping,D}function lo(i,a){const n=te(256,128),t=n.getContext("2d"),r=t.createLinearGradient(0,0,0,128);r.addColorStop(0,"#2a3346"),r.addColorStop(.45,"#4a5368"),r.addColorStop(.5,"#5a4a48"),r.addColorStop(.55,"#2a1a14"),r.addColorStop(1,"#140c08"),t.fillStyle=r,t.fillRect(0,0,256,128);for(const f of[-256,0,256]){const d=i*256+f,u=t.createRadialGradient(d,128/2,0,d,128/2,60);u.addColorStop(0,"rgba(255,120,40,0.9)"),u.addColorStop(1,"rgba(255,80,20,0)"),t.fillStyle=u,t.fillRect(d-60,0,120,128);const p=a*256+f,m=t.createRadialGradient(p,128*.2,0,p,128*.2,22);m.addColorStop(0,"rgba(230,240,255,1)"),m.addColorStop(1,"rgba(180,200,255,0)"),t.fillStyle=m,t.fillRect(p-22,0,44,128*.5)}t.fillStyle="rgba(255,80,20,0.25)",t.fillRect(0,128*.55,256,128*.45);const l=J(n,{aniso:1});return l.mapping=e.EquirectangularReflectionMapping,l}function co(i){const s=2048/(2*i),o=2048/2,n=te(2048,2048),t=te(4,4).getContext("2d"),r=n.getContext("2d");r.fillStyle="#000",r.fillRect(0,0,2048,2048);const l=U(5150),f=[];for(let d=0;d<26;d++){const u=l()*Math.PI*2,p=9+l()*3;f.push(...Ot(l,o+Math.cos(u)*p*s,o+Math.sin(u)*p*s,u+(l()-.5)*.6,14+(l()*20|0),1.2*s,.8,.22))}ro(f,r,t,t,.22*s);for(let d=0;d<7;d++){const u=l()*Math.PI*2,p=13+l()*18,m=o+Math.cos(u)*p*s,b=o+Math.sin(u)*p*s,g=(1.2+l()*2.2)*s,M=r.createRadialGradient(m,b,0,m,b,g);M.addColorStop(0,"rgba(255,210,110,1)"),M.addColorStop(.45,"rgba(255,100,20,0.95)"),M.addColorStop(.8,"rgba(160,30,5,0.5)"),M.addColorStop(1,"rgba(0,0,0,0)"),r.fillStyle=M,r.beginPath(),r.ellipse(m,b,g,g*(.5+l()*.5),l()*Math.PI,0,Math.PI*2),r.fill()}return n}function Ft(i){const o=te(256,768),n=o.getContext("2d"),t=U(i),r=[],l=(d,u,p,m,b,g)=>{const M=[[d,u]];let h=p,x=0;for(;x<m&&u<764&&d>4&&d<252;){h=p+(t()-.5)*1.3;const C=10+t()*26;d+=Math.sin(h)*C,u+=Math.cos(h)*C,x+=C,M.push([d,u]),g<2&&t()<.16&&l(d,u,p+(t()<.5?-1:1)*(.5+t()*.6),m*(.2+t()*.25),b*.5,g+1)}r.push({pts:M,width:b})};l(256/2+(t()-.5)*40,0,(t()-.5)*.3,768*1.2,4.5,0),n.lineCap="round",n.lineJoin="round";for(const d of r)n.strokeStyle="rgba(120,150,255,0.18)",n.lineWidth=d.width*7,pe(n,d.pts),n.strokeStyle="rgba(170,195,255,0.5)",n.lineWidth=d.width*2.6,pe(n,d.pts),n.strokeStyle="rgba(255,255,255,1)",n.lineWidth=d.width,pe(n,d.pts);return J(o,{aniso:1})}const uo=`
  attribute vec4 aOff;
  uniform float uTime;
  varying float vA;
  varying vec2 vUv;
  const vec3 DIR = vec3(0.16, -0.985, 0.07);
  void main() {
    float H = 16.0;
    float y = mod(aOff.y - uTime * aOff.w, H) - 0.4;
    vec3 base = vec3(aOff.x - DIR.x * y * 0.0, y, aOff.z);
    vec3 toCam = normalize(cameraPosition - base);
    vec3 right = normalize(cross(DIR, toCam));
    vec3 p = base + right * position.x * 0.02 + DIR * (position.y * 0.7);
    vUv = uv;
    float d = distance(cameraPosition, base);
    vA = smoothstep(0.7, 2.2, d) * (1.0 - smoothstep(16.0, 26.0, d)) * smoothstep(-0.4, 0.2, y);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`,fo=`
  uniform float uFlash;
  varying float vA;
  varying vec2 vUv;
  void main() {
    float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
    float a = vA * vUv.y * across * (0.28 + 0.5 * uFlash);
    gl_FragColor = vec4(vec3(0.62, 0.7, 0.85) * (1.0 + 2.5 * uFlash), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`,ho=`
  attribute vec4 aData;   // x, z, phase, speed
  uniform float uTime;
  uniform float uViewH;
  uniform float uMode;    // 0 = embers, 1 = splashes
  varying float vA;
  varying float vMode;
  void main() {
    vec3 p;
    float size;
    float t = fract(uTime * aData.w + aData.z);
    if (uMode < 0.5) {
      float hmax = aData.w > 0.3 ? 1.6 : 7.0;
      p = vec3(aData.x + sin(uTime * 1.3 + aData.z * 40.0) * 0.5 * t, t * hmax, aData.y + cos(uTime * 1.1 + aData.z * 30.0) * 0.5 * t);
      vA = sin(3.14159 * t) * (0.6 + 0.4 * sin(uTime * 9.0 + aData.z * 70.0));
      size = 0.05;
      vA *= smoothstep(1.2, 3.5, distance(cameraPosition, p));
    } else {
      p = vec3(aData.x, 0.04, aData.y);
      float f = t / 0.18;
      vA = f < 1.0 ? (1.0 - f) : 0.0;
      size = 0.03 + 0.05 * min(f, 1.0);
    }
    vMode = uMode;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = vA <= 0.0 ? 0.0 : size * projectionMatrix[1][1] * 0.5 * uViewH / max(0.1, -mv.z);
  }
`,vo=`
  uniform vec3 uColor;
  uniform float uFlash;
  varying float vA;
  varying float vMode;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float a = vMode < 0.5 ? pow(1.0 - r, 1.5) : (1.0 - r) * 0.6;
    gl_FragColor = vec4(uColor * (1.0 + uFlash * 2.0), a * vA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`,po=`
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  float vnoise(vec2 p, vec2 per) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(mod(i, per)), b = hash12(mod(i + vec2(1.0, 0.0), per));
    float c = hash12(mod(i + vec2(0.0, 1.0), per)), d = hash12(mod(i + vec2(1.0, 1.0), per));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p, vec2 per, int oct) {
    float s = 0.0, a = 0.5, n = 0.0;
    for (int i = 0; i < 8; i++) {
      if (i >= oct) break;
      s += a * vnoise(p, per); n += a;
      p = p * 2.0 + vec2(1.7, 9.2); per *= 2.0; a *= 0.5;
    }
    return s / n;
  }
  // Worley/Voronoi: F1 distance, distance to the cell border, offset to the seed, cell id
  void voronoi(vec2 p, vec2 per, float jit, out float f1, out float edge, out vec2 toSeed, out vec2 id) {
    vec2 n = floor(p), f = fract(p), mg = vec2(0.0), mr = vec2(0.0);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = 0.5 + jit * (hash22(mod(n + g, per)) - 0.5);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) { md = d; mr = r; mg = g; }
    }
    f1 = sqrt(md);
    md = 8.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = 0.5 + jit * (hash22(mod(n + g, per)) - 0.5);
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
    }
    edge = md; toSeed = mr; id = mod(n + mg, per);
  }
`,mo=`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;function Rt(i,a,s,o,{half:n=!1,mips:t=!0,repeat:r=!1,aniso:l=1}={}){const f=new e.WebGLRenderTarget(a,a,{type:n?e.HalfFloatType:e.UnsignedByteType,depthBuffer:!1,generateMipmaps:t,minFilter:t?e.LinearMipmapLinearFilter:e.LinearFilter,magFilter:e.LinearFilter,wrapS:r?e.RepeatWrapping:e.ClampToEdgeWrapping,wrapT:r?e.RepeatWrapping:e.ClampToEdgeWrapping});f.texture.anisotropy=l;const d=new e.ShaderMaterial({vertexShader:mo,fragmentShader:po+s,uniforms:o,depthTest:!1,depthWrite:!1,toneMapped:!1}),u=new e.PlaneGeometry(2,2),p=new e.Mesh(u,d);p.frustumCulled=!1;const m=new e.Scene;m.add(p);const b=i.getRenderTarget(),g=i.xr.enabled;return i.xr.enabled=!1,i.setRenderTarget(f),i.render(m,go),i.setRenderTarget(b),i.xr.enabled=g,d.dispose(),u.dispose(),Gt.push(f),f}const go=new e.Camera,Gt=[];function jt(i,a,s,o,n,{repeat:t=!1,aniso:r=1,extra:l={}}={}){const f=Rt(i,a,s,{...l},{half:!0,mips:!1,repeat:t}),d=[];for(let u=0;u<n;u++){const p=Rt(i,a,o,{...l,tH:{value:f.texture},uTexel:{value:1/a},uMode:{value:u}},{repeat:t,aniso:r});d.push(p.texture)}return f.dispose(),d}const $t=`
  uniform float uR, uRing;
  varying vec2 vUv;
  const vec2 BIG = vec2(4096.0);
  float waterLevel(vec2 p) {
    float pn = fbm(p * 0.26 + 20.0, BIG, 4);
    return -0.034 + smoothstep(0.44, 0.74, pn) * 0.05;
  }
`,Mo=$t+`
  void main() {
    vec2 p = (vUv - 0.5) * 2.0 * uR;
    float r = length(p);
    // slabs (domain-warped voronoi so joints wander)
    const float CELL = 0.8;
    vec2 q = p / CELL + (vec2(fbm(p * 0.8, BIG, 3), fbm(p * 0.8 + 7.1, BIG, 3)) - 0.5) * 0.45;
    float f1, edge; vec2 toSeed, id;
    voronoi(q, BIG, 0.9, f1, edge, toSeed, id);
    edge *= CELL;
    float cr = hash12(id), cr2 = hash12(id + 17.3);
    float chip = fbm(p * 9.0, BIG, 3);
    float jw = 0.012 + chip * chip * 0.05;               // chipped joint width
    float bevel = sqrt(smoothstep(0.0, jw, edge));
    float ang = cr * 6.2831;
    float tilt = (0.006 + 0.02 * cr2);
    float h = (cr2 - 0.5) * 0.014 + dot(-toSeed * CELL, vec2(cos(ang), sin(ang))) * tilt;
    h += (fbm(p * 4.0 + cr * 9.0, BIG, 4) - 0.5) * 0.007;   // undulation
    h += (fbm(p * 22.0, BIG, 3) - 0.5) * 0.0022;            // grain
    // pores / vesicles
    float pf, pe; vec2 pt, pid;
    voronoi(p * 38.0, BIG, 1.0, pf, pe, pt, pid);
    h -= 0.0016 * (1.0 - smoothstep(0.05, 0.22, pf)) * step(0.55, hash12(pid));
    // hairline cracks inside some slabs
    float rc = 1.0 - abs(2.0 * fbm(p * 1.7 + 3.0, BIG, 5) - 1.0);
    h -= smoothstep(0.972, 0.995, rc) * 0.008 * step(0.45, cr2);
    // joint groove (bottom slightly rough)
    float jointH = -0.03 + (chip - 0.5) * 0.006;
    h = mix(jointH, h, bevel);

    // lava: seams in some regions + a few meandering rivers, calmer at the centre
    float region = smoothstep(0.6, 0.72, fbm(p * 0.15 + 4.0, BIG, 4));
    region *= mix(0.15, 1.0, smoothstep(2.0, 5.0, r));
    float seam = 1.0 - smoothstep(0.0, jw * 1.3 + 0.01, edge);
    float seamHeat = seam * seam * seam * region;
    vec2 w = p * 0.2 + (vec2(fbm(p * 0.45 + 2.0, BIG, 4), fbm(p * 0.45 + 8.0, BIG, 4)) - 0.5) * 0.9;
    float rv = 1.0 - abs(2.0 * fbm(w, BIG, 5) - 1.0);
    float riverMask = smoothstep(0.5, 0.62, fbm(p * 0.11 + 11.0, BIG, 3)) * mix(0.0, 1.0, smoothstep(2.0, 4.0, r));
    float riverHeat = smoothstep(0.93, 0.994, rv) * riverMask;
    float heat = max(seamHeat * 0.95, riverHeat);
    // segmented boundary seam
    float a01 = (atan(p.y, p.x) / 6.2831853 + 0.5) * 48.0;
    float segOn = smoothstep(0.45, 0.6, vnoise(vec2(a01, 0.5), vec2(48.0, 4096.0)));
    float dr = abs(r - uRing + (vnoise(vec2(a01 * 4.0, 3.0), vec2(192.0, 4096.0)) - 0.5) * 0.03);
    heat = max(heat, (1.0 - smoothstep(0.0, 0.055, dr)) * mix(0.25, 0.95, segOn));
    // crust halo (charred rock around the hot zones)
    float crust = max(max(seam * region, (1.0 - smoothstep(0.0, jw * 6.0 + 0.06, edge)) * region * 0.6),
      smoothstep(0.8, 0.98, rv) * riverMask);
    crust = max(crust, (1.0 - smoothstep(0.0, 0.16, dr)) * 0.8);
    h -= smoothstep(0.2, 0.8, heat) * 0.018;
    gl_FragColor = vec4(h, crust, cr, heat);
  }
`,xo=$t+`
  uniform sampler2D tH;
  uniform float uTexel;
  uniform int uMode;
  float hEff(vec2 uv, float wl) { vec4 s = texture2D(tH, uv); return max(s.r, wl * (1.0 - step(0.15, s.g))); }
  void main() {
    vec2 p = (vUv - 0.5) * 2.0 * uR;
    vec4 c = texture2D(tH, vUv);
    float h = c.r, crust = c.g, cr = c.b, heat = c.a;
    float wl = waterLevel(p);
    float puddle = smoothstep(0.0, 0.0025, wl - h) * (1.0 - smoothstep(0.05, 0.2, crust));
    if (uMode == 0) {
      // normal (tangent space: +x = +u, +y = +v)
      float tm = uTexel * 2.0 * uR;
      float hl = hEff(vUv - vec2(uTexel, 0.0), wl), hr = hEff(vUv + vec2(uTexel, 0.0), wl);
      float hd = hEff(vUv - vec2(0.0, uTexel), wl), hu = hEff(vUv + vec2(0.0, uTexel), wl);
      vec3 n = normalize(vec3(-(hr - hl) / (2.0 * tm), -(hu - hd) / (2.0 * tm), 1.0));
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
      return;
    }
    // cavity: compare with a ring of neighbours
    float avg = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      avg += texture2D(tH, vUv + vec2(cos(a), sin(a)) * uTexel * 5.0).r;
    }
    avg /= 8.0;
    float cav = clamp(1.0 - (avg - h) * 28.0, 0.25, 1.0);
    if (uMode == 1) {
      // albedo (stored sqrt-encoded)
      float v = fbm(p * 2.6, BIG, 4);
      vec3 col = vec3(0.05, 0.05, 0.056) * mix(0.62, 1.3, cr) * mix(0.75, 1.2, v);
      col = mix(col, col * vec3(1.08, 1.0, 0.92), smoothstep(0.6, 0.9, fbm(p * 0.9 + 3.0, BIG, 3)));
      col += vec3(0.03) * smoothstep(0.78, 0.9, fbm(p * 70.0, BIG, 2));          // mineral flecks
      col *= mix(0.3, 1.0, smoothstep(-0.03, -0.006, h)) * cav;                    // joints / cavities
      float outer = smoothstep(0.0, 0.4, crust) * (1.0 - smoothstep(0.55, 0.95, crust));
      col += vec3(0.05, 0.012, 0.003) * outer;                                     // oxidised rim
      col = mix(col, vec3(0.012, 0.009, 0.008), smoothstep(0.45, 0.95, crust));    // charred crust
      col *= mix(1.0, 0.42, puddle);
      col = mix(col, vec3(0.03, 0.012, 0.006), smoothstep(0.3, 0.8, heat));
      gl_FragColor = vec4(sqrt(col), 1.0);
      return;
    }
    // surface: r = puddle, g = roughness, b = cavity, a = heat
    float rough = mix(0.34, 0.68, smoothstep(0.3, 0.75, fbm(p * 1.2 + 5.0, BIG, 4)));
    rough = mix(rough, 0.82, smoothstep(0.86, 0.95, fbm(p * 6.0, BIG, 3)) * 0.5);
    rough = mix(0.22, rough, smoothstep(-0.026, -0.008, h));     // water in the joints
    rough = mix(rough, 0.88, smoothstep(0.3, 0.9, crust));        // dry hot crust
    rough = mix(rough, 0.06, puddle);
    rough = mix(rough, 0.55, smoothstep(0.4, 0.9, heat));
    gl_FragColor = vec4(puddle, rough, cav, heat);
  }
`,yo=`
  varying vec2 vUv;
  void main() {
    vec2 p = vUv;
    float h = fbm(p * 6.0, vec2(6.0), 6) * 0.6;
    h += (fbm(p * 24.0, vec2(24.0), 3) - 0.5) * 0.12;
    float f1, e; vec2 ts, id;
    voronoi(p * 5.0 + (vec2(fbm(p * 8.0, vec2(8.0), 3), fbm(p * 8.0 + 3.0, vec2(8.0), 3)) - 0.5) * 0.6, vec2(5.0), 0.9, f1, e, ts, id);
    float crackMask = step(0.35, hash12(id));
    h -= (1.0 - smoothstep(0.0, 0.035, e)) * 0.32 * mix(0.35, 1.0, crackMask);
    // facet steps (columnar jointing)
    h += hash12(id) * 0.06;
    voronoi(p * 16.0, vec2(16.0), 1.0, f1, e, ts, id);
    h -= (1.0 - smoothstep(0.0, 0.05, e)) * 0.08 * step(0.5, hash12(id + 3.0));
    // vesicles
    voronoi(p * 52.0, vec2(52.0), 1.0, f1, e, ts, id);
    h -= (1.0 - smoothstep(0.08, 0.26, f1)) * 0.05 * step(0.5, hash12(id));
    gl_FragColor = vec4(h, 0.0, 0.0, 1.0);
  }
`,So=`
  uniform sampler2D tH;
  uniform float uTexel;
  uniform int uMode;
  varying vec2 vUv;
  void main() {
    float h = texture2D(tH, vUv).r;
    if (uMode == 0) {
      const float K = 0.03;  // slope scale (height units per uv -> tangent slope)
      float hl = texture2D(tH, vUv - vec2(uTexel, 0.0)).r, hr = texture2D(tH, vUv + vec2(uTexel, 0.0)).r;
      float hd = texture2D(tH, vUv - vec2(0.0, uTexel)).r, hu = texture2D(tH, vUv + vec2(0.0, uTexel)).r;
      vec3 n = normalize(vec3(-(hr - hl) / (2.0 * uTexel) * K, -(hu - hd) / (2.0 * uTexel) * K, 1.0));
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
      return;
    }
    float avg = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      avg += texture2D(tH, vUv + vec2(cos(a), sin(a)) * uTexel * 6.0).r;
    }
    avg /= 8.0;
    float cav = clamp(1.0 - (avg - h) * 5.0, 0.2, 1.0);
    float v = fbm(vUv * 10.0, vec2(10.0), 4);
    float alb = clamp(0.35 + v * 0.55 + (h - 0.3) * 0.5, 0.0, 1.0);
    float rough = clamp(0.5 + (fbm(vUv * 7.0 + 4.0, vec2(7.0), 4) - 0.5) * 0.9 + (1.0 - cav) * 0.2, 0.15, 1.0);
    gl_FragColor = vec4(alb, rough, cav, 1.0);
  }
`,wo=`
  varying vec2 vUv;
  void main() {
    vec2 p = vUv;
    float a = fbm(p * 4.0, vec2(4.0), 6);
    float b = fbm(p * 4.0 + 13.7, vec2(4.0), 6);
    float c = 1.0 - abs(2.0 * fbm(p * 3.0 + 5.1, vec2(3.0), 6) - 1.0);
    float f1, e; vec2 ts, id;
    voronoi(p * 6.0, vec2(6.0), 1.0, f1, e, ts, id);
    gl_FragColor = vec4(a, b, c, 1.0 - clamp(f1, 0.0, 1.0));
  }
`,bo=`
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float n = fbm(vUv * 5.0, vec2(5.0), 5);
    float n2 = fbm(vUv * 11.0 + 3.0, vec2(11.0), 4);
    float r = length(p) + (n - 0.5) * 0.55 + (n2 - 0.5) * 0.2;
    float d = 1.0 - smoothstep(0.3, 0.95, r);
    float lit = clamp(0.5 - p.y * 0.4 + (n2 - 0.5) * 0.6, 0.0, 1.0);
    gl_FragColor = vec4(lit, n, 0.0, d * d);
  }
`,X=(i,a,s)=>{if(!i.includes(a))throw new Error("arena shader patch: missing "+a);return i.replace(a,()=>s)};function qt(i){let a=i.fragmentShader;a=X(a,"#include <lights_physical_pars_fragment>",e.ShaderChunk.lights_physical_pars_fragment.replace("reflectedLight.directSpecular += irradiance * BRDF_GGX(",()=>"reflectedLight.directSpecular += gSpec * irradiance * BRDF_GGX(")),a=X(a,"#include <lights_fragment_begin>",e.ShaderChunk.lights_fragment_begin.replace("getPointLightInfo( pointLight, geometryPosition, directLight );",()=>"getPointLightInfo( pointLight, geometryPosition, directLight ); gSpec = uPointSpec;").replace("getDirectionalLightInfo( directionalLight, directLight );",()=>`getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX > 0
        directLight.color *= uHelperDiff; gSpec = uDirSpec * 0.5;
      #else
        gSpec = uDirSpec;
      #endif`)),a=X(a,"#include <lights_fragment_end>",`#include <lights_fragment_end>
reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(2.5));`),i.fragmentShader=`uniform float uDirSpec, uHelperDiff, uPointSpec;
float gSpec = 1.0;
`+a}const Yt=`
  vec4 wp4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp4 = instanceMatrix * wp4;
  #endif
  vWPos = (modelMatrix * wp4).xyz;
  vWN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
`,Xt=`
  vec2 rh22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  // Expanding raindrop rings: two staggered cell layers, one ring per cell.
  vec2 rippleGrad(vec2 p, float t) {
    vec2 g = vec2(0.0);
    for (int L = 0; L < 3; L++) {
      float fl = float(L);
      vec2 pp = p * (3.1 + fl * 1.3) + fl * vec2(0.37, 0.71);
      vec2 id = floor(pp);
      vec2 f = fract(pp) - 0.5;
      vec2 h = rh22(id + fl * 13.1);
      vec2 d = f - (h - 0.5) * 0.4;
      float ph = fract(t * (1.1 + 0.5 * h.x) + h.y);
      float dist = length(d);
      float x = dist - ph * 0.42;
      float env = exp(-x * x * 1400.0) * (1.0 - ph) * (1.0 - ph);
      g += d / max(dist, 1e-3) * env * sin(x * 140.0) * smoothstep(0.0, 0.05, dist);
    }
    return g;
  }
`,Po=`
  uniform sampler2D tRockN, tRockS, uNoise;
  uniform float uTriScale, uTopWet, uNStr, uTime;
  varying vec3 vWPos, vWN;
  vec4 triS(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }
  vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 w) {
    vec3 tx = texture2D(t, p.zy).xyz * 2.0 - 1.0;
    vec3 ty = texture2D(t, p.xz).xyz * 2.0 - 1.0;
    vec3 tz = texture2D(t, p.xy).xyz * 2.0 - 1.0;
    tx = vec3(tx.xy * uNStr + n.zy, abs(tx.z) * n.x);
    ty = vec3(ty.xy * uNStr + n.xz, abs(ty.z) * n.y);
    tz = vec3(tz.xy * uNStr + n.xy, abs(tz.z) * n.z);
    return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
  }
`;function zt(i,a){const{color:s=3816002,triScale:o=.33,topWet:n=1,nStr:t=1,dirSpec:r=.15,ground:l=!1,vertexColors:f=!0,env:d=null,envI:u=.6}=a,p=new e.MeshStandardMaterial({color:s,roughness:1,metalness:0,vertexColors:f,envMap:d,envMapIntensity:u,emissive:l?16777215:0}),m={tRockN:{value:i.rockN},tRockS:{value:i.rockS},uNoise:{value:i.noise},uTriScale:{value:o},uTopWet:{value:n},uNStr:{value:t},uDirSpec:{value:r},uHelperDiff:{value:a.helperDiff??.45},uPointSpec:{value:.5},uTime:i.time,tLava:{value:a.lavaMap||null},uLavaR:{value:a.lavaR||1},uLavaGain:{value:1}};return p.userData.uniforms=m,p.onBeforeCompile=b=>{Object.assign(b.uniforms,m);let g=b.vertexShader;g=X(g,"#include <common>",`#include <common>
varying vec3 vWPos, vWN;`),g=X(g,"#include <worldpos_vertex>",`#include <worldpos_vertex>
`+Yt),b.vertexShader=g;let M=b.fragmentShader;M=X(M,"#include <common>",`#include <common>
`+Po+Xt+"uniform sampler2D tLava; uniform float uLavaR, uLavaGain;"),M=X(M,"#include <map_fragment>",`
      vec3 rwn = normalize(vWN);
      vec3 rbw = pow(abs(rwn), vec3(4.0)); rbw /= dot(rbw, vec3(1.0));
      vec3 rp = vWPos * uTriScale;
      vec4 rs = triS(tRockS, rp, rbw);
      float macro = triS(uNoise, vWPos * 0.045, rbw).r;
      float up = smoothstep(0.5, 0.92, rwn.y) * uTopWet;
      float puddle = 0.0;
      #ifdef ROCK_GROUND
        float pn = texture2D(uNoise, vWPos.xz * 0.028 + 0.3).g;
        puddle = smoothstep(0.6, 0.66, pn) * smoothstep(0.93, 0.985, rwn.y);
      #endif
      diffuseColor.rgb *= mix(0.42, 1.4, rs.r) * mix(0.6, 1.3, macro) * mix(0.3, 1.0, rs.b) * mix(1.0, 0.62, up);
      diffuseColor.rgb *= mix(1.0, 0.4, puddle);
    `),M=X(M,"#include <roughnessmap_fragment>",`
      float roughnessFactor = mix(0.45 + rs.g * 0.5, 0.14 + 0.2 * rs.g, up);
      roughnessFactor = mix(roughnessFactor, 0.04, puddle);
    `),M=X(M,"#include <normal_fragment_maps>",`
      vec3 rnw = triN(tRockN, rp, rwn, rbw);
      #ifdef ROCK_GROUND
        rnw = normalize(mix(rnw, rwn, puddle * 0.95));
        vec2 rgr = rippleGrad(vWPos.xz, uTime) * puddle * 0.9;
        rnw = normalize(rnw + vec3(-rgr.x, 0.0, -rgr.y));
      #endif
      normal = normalize(mat3(viewMatrix) * rnw);
    `),M=X(M,"#include <emissivemap_fragment>",`
      #ifdef ROCK_GROUND
      {
        vec2 luv = vec2(vWPos.x, -vWPos.z) / (2.0 * uLavaR) + 0.5;
        vec3 lc = texture2D(tLava, luv).rgb;
        float sh = texture2D(uNoise, vWPos.xz * 0.05 + vec2(uTime * 0.012, -uTime * 0.008)).r;
        float hot = dot(lc, vec3(0.3, 0.6, 0.1));
        totalEmissiveRadiance = lc * (0.55 + 0.9 * sh) * uLavaGain * (1.0 + hot * 1.5);
      }
      #else
        totalEmissiveRadiance = vec3(0.0);
      #endif
    `),b.fragmentShader=(l?`#define ROCK_GROUND
`:"")+M,qt(b)},p.customProgramCacheKey=()=>`storm-rock-${l?"g":"r"}-${f?"vc":""}`,p}function Co(i,a,s){const[o,n,t]=i,r=new e.MeshStandardMaterial({map:n,normalMap:o,roughnessMap:t,roughness:1,metalness:0,envMap:s,envMapIntensity:1,emissive:16777215}),l={uNoise:{value:a.noise},uTime:a.time,uLavaGain:{value:1},uDirSpec:{value:.1},uHelperDiff:{value:.55},uPointSpec:{value:.3},uRipple:{value:1},uFlash:{value:0}};return r.userData.uniforms=l,r.onBeforeCompile=f=>{Object.assign(f.uniforms,l);let d=f.vertexShader;d=X(d,"#include <common>",`#include <common>
varying vec3 vWPos, vWN;`),d=X(d,"#include <worldpos_vertex>",`#include <worldpos_vertex>
`+Yt),f.vertexShader=d;let u=f.fragmentShader;u=X(u,"#include <common>",`#include <common>
varying vec3 vWPos, vWN;
uniform sampler2D uNoise; uniform float uTime, uLavaGain, uRipple, uFlash;
`+Xt),u=X(u,"#include <map_fragment>",`
      vec4 sampledDiffuseColor = texture2D(map, vMapUv);
      sampledDiffuseColor.rgb *= sampledDiffuseColor.rgb;
      diffuseColor *= sampledDiffuseColor;
    `),u=X(u,"#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      {
        float wet = texelRoughness.r;
        vec2 rg = rippleGrad(vWPos.xz, uTime) * (0.1 + 0.9 * wet) * uRipple;
        normal = normalize(normal + mat3(viewMatrix) * vec3(-rg.x, 0.0, -rg.y));
      }
    `),u=X(u,"#include <emissivemap_fragment>",`
      {
        float heat = texelRoughness.a;
        float sh = texture2D(uNoise, vWPos.xz * 0.09 + vec2(uTime * 0.018, uTime * 0.011)).r;
        float sh2 = texture2D(uNoise, vWPos.xz * 0.37 + vec2(-uTime * 0.03, uTime * 0.045)).g;
        float hh = heat * (0.55 + 0.85 * sh) * (0.85 + 0.3 * sh2);
        vec3 lava = vec3(0.5, 0.03, 0.004) * smoothstep(0.03, 0.4, hh)
                  + vec3(2.3, 0.46, 0.035) * smoothstep(0.32, 0.78, hh)
                  + vec3(3.0, 1.9, 0.55) * smoothstep(0.75, 1.2, hh);
        totalEmissiveRadiance = lava * uLavaGain;
      }
    `),f.fragmentShader=u,qt(f)},r.customProgramCacheKey=()=>"storm-floor",r}function To(i){return(a,s,o)=>{let n=Math.imul(a,374761393)+Math.imul(s,668265263)+Math.imul(o,1274126177)+Math.imul(i,144665)|0;return n=Math.imul(n^n>>>13,1274126177),((n^n>>>16)>>>0)/4294967296}}function At(i){const a=To(i),s=(o,n,t)=>{const r=Math.floor(o),l=Math.floor(n),f=Math.floor(t),d=o-r,u=n-l,p=t-f,m=d*d*(3-2*d),b=u*u*(3-2*u),g=p*p*(3-2*p),M=(h,x,C)=>h+(x-h)*C;return M(M(M(a(r,l,f),a(r+1,l,f),m),M(a(r,l+1,f),a(r+1,l+1,f),m),b),M(M(a(r,l,f+1),a(r+1,l,f+1),m),M(a(r,l+1,f+1),a(r+1,l+1,f+1),m),b),g)};return(o,n,t,r=4)=>{let l=0,f=.5,d=1,u=0;for(let p=0;p<r;p++)l+=f*s(o*d,n*d,t*d),u+=f,f*=.5,d*=2.03;return l/u}}function vt(i,{detail:a=3,rough:s=.28,cuts:o=6,cutDepth:n=[.55,.85],bottom:t=-.3,freq:r=1.4}={}){let l=new e.IcosahedronGeometry(1,a);l.deleteAttribute("normal"),l.deleteAttribute("uv"),l=It(l);const f=U(i),d=At(i),u=[];for(let x=0;x<o;x++){const C=new e.Vector3(f()-.5,(f()-.3)*1.2,f()-.5).normalize();u.push([C,n[0]+f()*(n[1]-n[0])])}const p=l.attributes.position,m=new e.Vector3,b=new Float32Array(p.count);let g=1/0,M=-1/0;for(let x=0;x<p.count;x++){m.fromBufferAttribute(p,x);const C=i*3.1;let k=1+(d(m.x*r+C,m.y*r,m.z*r,4)-.5)*s*2.2;k+=(d(m.x*5+C,m.y*5,m.z*5,3)-.5)*s*.35,m.multiplyScalar(k);for(const[D,S]of u){const G=m.dot(D)-S;G>0&&m.addScaledVector(D,-G*.92)}m.y<t&&(m.y=t+(m.y-t)*.2),b[x]=k,p.setXYZ(x,m.x,m.y,m.z),g=Math.min(g,m.y),M=Math.max(M,m.y)}l.computeVertexNormals();const h=new Float32Array(p.count*3);for(let x=0;x<p.count;x++){const C=(p.getY(x)-g)/(M-g),k=Ut(.75+(b[x]-1)/(s*1.2)),D=(.28+.72*we(0,.55,C))*(.6+.4*k);h[x*3]=D,h[x*3+1]=D,h[x*3+2]=D*1.02}return l.setAttribute("color",new e.BufferAttribute(h,3)),l}function Kt(i){let a=new e.CylinderGeometry(.12,1,1,11,16,!1);a.deleteAttribute("normal"),a.deleteAttribute("uv"),a=It(a),a.translate(0,.5,0);const s=At(i),o=U(i),n=[(o()-.5)*.35,(o()-.5)*.35],t=a.attributes.position,r=new Float32Array(t.count*3);for(let l=0;l<t.count;l++){let f=t.getX(l),d=t.getY(l),u=t.getZ(l);const p=Math.atan2(u,f),m=s(Math.cos(p)*1.6+i,d*3.2,Math.sin(p)*1.6,4),b=.06*Math.sin(d*26+m*6),g=1+(m-.5)*.9+b;f*=g,u*=g,d>.98&&(d+=(s(f*4,7,u*4,2)-.5)*.25),f+=n[0]*d*d,u+=n[1]*d*d,t.setXYZ(l,f,d,u);const M=.3+.7*we(0,.35,d);r[l*3]=r[l*3+1]=r[l*3+2]=M*(.75+.5*m)}return a.computeVertexNormals(),a.setAttribute("color",new e.BufferAttribute(r,3)),a}function Io(i){let a=new e.BoxGeometry(4.2,.8,1.1,24,5,6);a.deleteAttribute("normal"),a.deleteAttribute("uv"),a=It(a);const s=At(i),o=a.attributes.position,n=new Float32Array(o.count*3);for(let t=0;t<o.count;t++){let r=o.getX(t),l=o.getY(t),f=o.getZ(t);const d=s(r*2.2+3,l*2.2,f*2.2,4),u=Math.abs(l)/.4*(Math.abs(f)/.55),p=1-Math.max(0,d-.42)*.5*(.4+u);l*=p,f*=p,r>1.6&&(r+=(s(7,l*3,f*3,3)-.5)*1.1),o.setXYZ(t,r,l,f);const m=.55+.45*we(-.4,.4,l);n[t*3]=n[t*3+1]=n[t*3+2]=m*(1.1-Math.max(0,d-.5))}return a.computeVertexNormals(),a.setAttribute("color",new e.BufferAttribute(n,3)),a}function Ro(i){let a=new e.CylinderGeometry(.42,.46,1,18,6,!1);a.deleteAttribute("normal"),a.deleteAttribute("uv"),a=It(a),a.translate(0,.5,0);const s=At(i),o=a.attributes.position,n=new Float32Array(o.count*3);for(let t=0;t<o.count;t++){let r=o.getX(t),l=o.getY(t),f=o.getZ(t);const d=s(r*3+5,l*3,f*3,4),p=(1+.035*Math.cos(Math.atan2(f,r)*9))*(1-Math.max(0,d-.55)*.6);r*=p,f*=p,l>.99&&(l-=Math.max(0,d-.4)*.35),o.setXYZ(t,r,l,f);const m=(.35+.65*we(0,.3,l))*(1-Math.max(0,d-.55));n[t*3]=n[t*3+1]=n[t*3+2]=m}return a.computeVertexNormals(),a.setAttribute("color",new e.BufferAttribute(n,3)),a}const tt=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`,Zt=`
  uniform float uLift;
  varying vec3 vWPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position + vec3(0.0, uLift, 0.0), 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`,Go=`
  uniform sampler2D uNoise, uLava;
  uniform float uTime, uFlash, uLavaR, uDensity, uInner, uScale;
  uniform vec3 uColor;
  varying vec3 vWPos;
  void main() {
    vec2 xz = vWPos.xz;
    float n1 = texture2D(uNoise, xz * 0.03 * uScale + vec2(uTime * 0.010, uTime * 0.004)).r;
    float n2 = texture2D(uNoise, xz * 0.085 * uScale - vec2(uTime * 0.017, -uTime * 0.009)).g;
    float d = smoothstep(0.38, 0.8, n1 * 0.7 + n2 * 0.45);
    float r = length(xz);
    float fade = smoothstep(uInner, uInner + 4.0, r) * (1.0 - smoothstep(34.0, 52.0, r));
    float camd = distance(cameraPosition, vWPos);
    fade *= smoothstep(0.8, 3.5, camd);
    vec3 lava = texture2D(uLava, vec2(xz.x, -xz.y) / (2.0 * uLavaR) + 0.5, 4.0).rgb;
    vec3 col = uColor + lava * 0.3 + vec3(0.45, 0.5, 0.62) * uFlash * 0.18;
    gl_FragColor = vec4(col, d * fade * uDensity);
    ${tt}
  }
`,zo=`
  uniform sampler2D uNoise, uHeat;
  uniform float uTime, uR;
  varying vec3 vWPos;
  void main() {
    vec2 xz = vWPos.xz;
    vec2 uv = vec2(xz.x, -xz.y) / (2.0 * uR) + 0.5;
    float heat = texture2D(uHeat, uv, 5.0).a;
    float n = texture2D(uNoise, xz * 0.22 + vec2(uTime * 0.03, uTime * 0.05)).r;
    float n2 = texture2D(uNoise, xz * 0.5 - vec2(0.0, uTime * 0.09)).b;
    float d = smoothstep(0.45, 0.85, n * 0.7 + n2 * 0.4) * smoothstep(0.02, 0.35, heat);
    float edge = 1.0 - smoothstep(uR - 1.0, uR, length(xz));
    float camd = distance(cameraPosition, vWPos);
    d *= edge * smoothstep(1.0, 3.0, camd);
    gl_FragColor = vec4(vec3(0.42, 0.33, 0.3) + vec3(0.5, 0.15, 0.02) * heat, d * 0.16);
    ${tt}
  }
`,Ao=`
  varying vec2 vUv;
  varying vec3 vWPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`,Wo=`
  uniform sampler2D uNoise;
  uniform float uTime, uVolcA, uSpeed, uDens, uRep;
  uniform vec4 uStrike;   // azimuth, intensity, elevation(0..1), width
  uniform vec4 uSheet;
  varying vec2 vUv;
  varying vec3 vWPos;
  float adiff(float a, float b) { float d = abs(a - b); return min(d, 6.2831853 - d); }
  void main() {
    float az = atan(vWPos.z, vWPos.x);
    vec2 uv = vec2(vUv.x * uRep + uTime * uSpeed, vUv.y * 1.3);
    float n = texture2D(uNoise, uv).r * 0.65 + texture2D(uNoise, uv * vec2(2.7, 2.2) + vec2(uTime * uSpeed * 1.7, 0.3)).g * 0.45;
    float y = vUv.y;
    float dens = smoothstep(0.42, 0.78, n) * smoothstep(0.0, 0.3, y) * (1.0 - smoothstep(0.62, 1.0, y));
    float dv = adiff(az, uVolcA);
    dens *= mix(0.45, 1.0, smoothstep(0.08, 0.3, dv) + smoothstep(0.55, 0.8, y));
    // lit underside: darker top, warm glow near the volcano
    float billow = texture2D(uNoise, uv * 3.1 + 0.7).b;
    vec3 col = mix(vec3(0.022, 0.026, 0.038), vec3(0.06, 0.068, 0.09), billow * (1.0 - y));
    col += vec3(0.42, 0.09, 0.015) * exp(-dv * dv * 22.0) * (1.0 - y) * (1.0 - y) * (0.5 + 0.8 * billow);
    float ls = exp(-pow(adiff(az, uStrike.x) / uStrike.w, 2.0)) * exp(-pow((y - uStrike.z) * 2.2, 2.0));
    float lsh = exp(-pow(adiff(az, uSheet.x) / uSheet.w, 2.0)) * exp(-pow((y - uSheet.z) * 2.5, 2.0));
    vec3 flashCol = vec3(0.75, 0.82, 1.1);
    col += flashCol * (ls * uStrike.y * 1.3 + lsh * uSheet.y * 1.1) * (0.35 + billow);
    dens = max(dens, (ls * uStrike.y + lsh * uSheet.y) * 0.25 * smoothstep(0.0, 0.2, y) * (1.0 - smoothstep(0.7, 1.0, y)));
    gl_FragColor = vec4(col, dens * uDens);
    ${tt}
  }
`,ko=`
  attribute vec4 aSheet;   // x, z, width, seed
  uniform float uH;
  varying vec2 vUv;
  varying float vSeed, vDist;
  void main() {
    vec3 c = vec3(aSheet.x, -1.0, aSheet.y);
    vec3 tc = cameraPosition - c; tc.y = 0.0; tc = normalize(tc);
    vec3 right = vec3(-tc.z, 0.0, tc.x);
    vec3 p = c + right * position.x * aSheet.z + vec3(0.0, (position.y + 0.5) * uH, 0.0);
    p.xz -= (position.y + 0.5) * uH * vec2(0.16, 0.07);   // same slant as the near rain
    vUv = uv; vSeed = aSheet.w; vDist = distance(cameraPosition, c);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`,Do=`
  uniform sampler2D uNoise;
  uniform float uTime, uFlash, uOpacity;
  varying vec2 vUv;
  varying float vSeed, vDist;
  void main() {
    float streak = texture2D(uNoise, vec2(vUv.x * 5.0 + vSeed, vUv.y * 0.35 + uTime * 0.9 + vSeed)).b;
    streak = smoothstep(0.55, 0.95, streak);
    float curtain = smoothstep(0.3, 0.75, texture2D(uNoise, vec2(vUv.x * 0.7 + uTime * 0.02 + vSeed, 0.37 + vSeed * 0.5)).r);
    float edge = sin(vUv.x * 3.14159); edge *= edge;
    float vert = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float a = (0.35 + 0.65 * streak) * curtain * edge * vert * uOpacity * smoothstep(8.0, 16.0, vDist);
    gl_FragColor = vec4(vec3(0.36, 0.4, 0.5) * (1.0 + 1.5 * uFlash), a * (1.0 + 0.6 * uFlash));
    ${tt}
  }
`,Lo=`
  attribute vec4 aShaft;   // ground x, z, width, seed
  uniform vec3 uDir;
  uniform float uLen;
  varying vec2 vUv;
  varying float vSeed, vCam;
  void main() {
    vec3 base = vec3(aShaft.x, -0.5, aShaft.y);
    float t = position.y + 0.5;
    vec3 c = base + uDir * t * uLen;
    vec3 side = normalize(cross(uDir, cameraPosition - c));
    vec3 p = c + side * position.x * aShaft.z * (0.55 + 0.9 * t);
    vUv = uv; vSeed = aShaft.w;
    vCam = length(cross(cameraPosition - base, uDir));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`,_o=`
  uniform sampler2D uNoise;
  uniform float uTime, uI, uFlash;
  varying vec2 vUv;
  varying float vSeed, vCam;
  void main() {
    float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
    across = across * across * (3.0 - 2.0 * across);
    float along = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
    float n = texture2D(uNoise, vec2(vUv.x * 1.3 + vSeed, vUv.y * 0.15 + uTime * 0.006)).r;
    float gate = 0.55 + 0.45 * sin(uTime * 0.21 + vSeed * 17.0);
    float a = across * along * (0.35 + 0.9 * n) * gate * uI * smoothstep(3.0, 10.0, vCam) * (1.0 + uFlash);
    gl_FragColor = vec4(vec3(0.42, 0.52, 0.8) * a, 1.0);
    ${tt}
  }
`,Fo=`
  attribute vec4 aPuff;     // phase, rand, rand2, size mul
  attribute vec4 aCol;      // base x, y, z, column height
  attribute vec4 aCol2;     // size0, size1, speed, glow
  uniform float uTime;
  uniform vec2 uWind;
  varying vec2 vUv;
  varying float vS, vA, vLY, vGlow, vR;
  void main() {
    float s = fract(aPuff.x + uTime * aCol2.z);
    float H = aCol.w;
    vec3 c = aCol.xyz + vec3(uWind.x * s * s * H, s * H, uWind.y * s * s * H);
    c += vec3(sin(aPuff.y * 40.0 + uTime * 0.2), 0.0, cos(aPuff.z * 40.0 + uTime * 0.17)) * aCol2.x * 0.5 * (0.3 + s);
    float size = mix(aCol2.x, aCol2.y, sqrt(s)) * aPuff.w;
    vec3 toCam = normalize(cameraPosition - c);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
    vec3 up = cross(toCam, right);
    float a = aPuff.y * 6.2831 + uTime * 0.04 * (aPuff.z - 0.5);
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
    vec3 p = c + (right * q.x + up * q.y) * size;
    vUv = uv; vS = s; vLY = q.y * 2.0; vGlow = aCol2.w; vR = aPuff.z;
    vA = smoothstep(0.0, 0.06, s) * (1.0 - smoothstep(0.55, 1.0, s));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`,Ho=`
  uniform sampler2D uPuff;
  uniform float uFlash;
  varying vec2 vUv;
  varying float vS, vA, vLY, vGlow, vR;
  void main() {
    vec4 tx = texture2D(uPuff, vUv);
    float dens = min(1.0, tx.a * vA * 1.25);
    if (dens < 0.004) discard;
    float under = clamp(0.5 - vLY * 0.5, 0.0, 1.0);
    float low = 1.0 - smoothstep(0.0, 0.5, vS);
    vec3 dark = vec3(0.045, 0.047, 0.056) * (0.3 + 1.4 * tx.r) * (0.75 + 0.5 * vR);
    vec3 glow = vec3(1.1, 0.26, 0.04) * vGlow * (0.15 + 0.85 * under * under) * (0.3 + 0.7 * tx.g);
    float low2 = pow(1.0 - smoothstep(0.0, 0.32, vS), 2.0);
    vec3 col = dark + glow * low2 + vec3(0.3, 0.33, 0.42) * uFlash * 0.6 * tx.r;
    gl_FragColor = vec4(col, dens);
    ${tt}
  }
`;function Wt(i,a){const s=new e.InstancedBufferGeometry,o=new e.PlaneGeometry(1,1);s.index=o.index,s.setAttribute("position",o.attributes.position),s.setAttribute("uv",o.attributes.uv);for(const[n,t,r]of i)s.setAttribute(n,new e.InstancedBufferAttribute(t,r));return s.instanceCount=a,s}function Eo(i,a){a.shadowMap.enabled=!0,a.shadowMap.type=e.PCFSoftShadowMap,a.toneMapping=e.ACESFilmicToneMapping,a.toneMappingExposure=1.05,a.outputColorSpace=e.SRGBColorSpace;const s=Math.min(8,a.capabilities.getMaxAnisotropy()),o=new e.Group;o.name="arena",i.add(o);const n=new e.Vector3(.45,.78,.43).normalize(),t=Nt(n.x,n.z),r=new e.Vector2(-.8,-.6).normalize(),l=Nt(r.x,r.y),f=Math.atan2(r.y,r.x),d=io(l,t);i.background=d,i.backgroundIntensity=1,i.fog=new e.Fog(1317156,16,78);const u=new e.PMREMGenerator(a),p=lo(l,t),m=u.fromEquirectangular(p);i.environment=m.texture,i.environmentIntensity=.45;const b=u.fromEquirectangular(d),g=b.texture;Gt.push(m,b),p.dispose(),u.dispose();const M={value:0},h=Rt(a,512,wo,{},{repeat:!0,aniso:s}),x=Rt(a,256,bo,{}),[C,k]=jt(a,1024,yo,So,2,{repeat:!0,aniso:s}),D=jt(a,2048,Mo,xo,3,{aniso:s,extra:{uR:{value:V},uRing:{value:N}}}),S={rockN:C,rockS:k,noise:h.texture,time:M},G=new e.HemisphereLight(4874122,5909010,.6);o.add(G);const T=new e.DirectionalLight(11124735,1.9);T.position.copy(n).multiplyScalar(18),T.castShadow=!0,T.shadow.mapSize.set(2048,2048);const L=T.shadow.camera;L.left=-9.5,L.right=9.5,L.top=9.5,L.bottom=-9.5,L.near=2,L.far=40,L.updateProjectionMatrix(),T.shadow.bias=-4e-4,T.shadow.normalBias=.03,T.shadow.radius=3,o.add(T,T.target);const F=new e.DirectionalLight(10469631,2.6),oe=new e.DirectionalLight(16762784,.8);o.add(F,oe);let re=null;const ae=[];for(const[c,v,y]of[[-7.6,3.8,0],[6.8,-4.6,2.1]]){const I=new e.PointLight(16734746,18,16,1.5);I.position.set(c,1,v),o.add(I),ae.push({light:I,base:18,ph:y})}const fe=Co(D,S,g),j=new e.Mesh(new e.CircleGeometry(V,128),fe);j.rotation.x=-Math.PI/2,j.receiveShadow=!0,j.name="stageFloor",o.add(j);const B=70,$=new e.RingGeometry(V-.05,B,128,46);$.rotateX(-Math.PI/2);{const{fbm:c}=Bt(404),v=$.attributes.position;for(let y=0;y<v.count;y++){const I=v.getX(y),_=v.getZ(y),H=Math.hypot(I,_),E=we(V+.3,16,H),Se=c(I*.12+50,_*.12+50,4);v.setY(y,-.01+E*((Se-.45)*3+we(20,60,H)*2.5))}$.computeVertexNormals()}const ne=J(co(B),{aniso:s}),ie=zt(S,{color:4539726,triScale:.22,ground:!0,vertexColors:!1,env:g,envI:.9,dirSpec:.1,helperDiff:.5,lavaMap:ne,lavaR:B,nStr:.8}),K=new e.Mesh($,ie);K.receiveShadow=!0,o.add(K);const de=zt(S,{color:5263450,env:g,envI:.7}),me=zt(S,{color:3421244,env:g,envI:.6,triScale:.2}),Y=new e.Matrix4,Z=new e.Quaternion,ge=new e.Euler,Q=new e.Vector3,se=new e.Vector3,Ee=new e.Color,A=U(2024),pt=[vt(11,{detail:3,rough:.3,cuts:7}),vt(12,{detail:3,rough:.24,cuts:5,cutDepth:[.45,.7]}),vt(13,{detail:3,rough:.34,cuts:8,freq:1.9})],at=36,le=pt.map(()=>[]);for(let c=0;c<at;c++){const v=c/at*Math.PI*2+A()*.15,y=.25+A()*.45,I=8.6+y+A()*1.4;Q.set(Math.cos(v)*I,y*.12,Math.sin(v)*I),Z.setFromEuler(ge.set((A()-.5)*.5,A()*6.3,(A()-.5)*.5)),se.set(y*(1+A()*.6),y*(.6+A()*.5),y*(1+A()*.5)),le[c%3].push(Y.compose(Q,Z,se).clone())}pt.forEach((c,v)=>{const y=new e.InstancedMesh(c,de,le[v].length);le[v].forEach((I,_)=>{y.setMatrixAt(_,I),y.setColorAt(_,Ee.setScalar(.75+A()*.45))}),y.castShadow=!0,y.receiveShadow=!0,o.add(y)});const Te=[Kt(21),Kt(22)],nt=32,st=Te.map(c=>new e.InstancedMesh(c,me,nt/2));for(let c=0;c<nt;c++){const v=A()*Math.PI*2,y=13+A()*24,I=y<22?2+A()*4.5:5+A()*9;Q.set(Math.cos(v)*y,-.5,Math.sin(v)*y),Z.setFromEuler(ge.set((A()-.5)*.3,A()*6,(A()-.5)*.3));const _=.6+A()*1.2+I*.08;se.set(_,I,_*(.7+A()*.5));const H=st[c%2];H.setMatrixAt(c>>1,Y.compose(Q,Z,se)),H.setColorAt(c>>1,Ee.setScalar(.8+A()*.4))}st.forEach(c=>{c.receiveShadow=!0,o.add(c)});const mt=[vt(33,{detail:4,rough:.36,cuts:10,cutDepth:[.5,.85],freq:1.2}),vt(34,{detail:4,rough:.3,cuts:7,cutDepth:[.6,.9],freq:1.6})],Be=18,gt=mt.map(c=>new e.InstancedMesh(c,me,Be/2));for(let c=0;c<Be;c++){const v=c/Be*Math.PI*2+A()*.3,y=34+A()*14,I=3+A()*4;Q.set(Math.cos(v)*y,-I*.1,Math.sin(v)*y),Z.setFromEuler(ge.set((A()-.5)*.4,A()*6,(A()-.5)*.4)),se.set(I*1.4,I*(.8+A()*.8),I);const _=gt[c%2];_.setMatrixAt(c>>1,Y.compose(Q,Z,se)),_.setColorAt(c>>1,Ee.setScalar(.8+A()*.4))}gt.forEach(c=>o.add(c));const Me=zt(S,{color:6973040,env:g,envI:.7,triScale:.45,nStr:.7}),We=Ro(5),Ue=[],kt=[.3,1.15,1.9,2.75,3.6,4.35,5.2,5.85];for(const c of kt){const v=11.5+A()*2,y=1.2+A()*4.2;if(Ue.push({p:[Math.cos(c)*v,-.2,Math.sin(c)*v],r:[(A()-.5)*.25,A()*6,(A()-.5)*.25],s:[1,y,1]}),A()<.6){const I=c+(A()-.5)*.15,_=v+(A()-.5)*2;Ue.push({p:[Math.cos(I)*_,.25,Math.sin(I)*_],r:[Math.PI/2,0,A()*6],s:[.9,1+A()*1.5,.9]})}}const rt=new e.InstancedMesh(We,Me,Ue.length);Ue.forEach((c,v)=>{Q.set(...c.p),Z.setFromEuler(ge.set(...c.r,"YXZ")),se.set(...c.s),rt.setMatrixAt(v,Y.compose(Q,Z,se))}),rt.castShadow=!0,o.add(rt);{const c=new e.Group,v=f+.35;c.position.set(Math.cos(v)*15,-.2,Math.sin(v)*15),c.rotation.y=-v+Math.PI/2;const y=new e.Mesh(We,Me);y.scale.set(1.3,7,1.3),y.position.x=-2.6;const I=new e.Mesh(We,Me);I.scale.set(1.3,4.6,1.3),I.position.x=2.6;const _=new e.Mesh(Io(77),Me);_.position.set(-1,7.05,0),_.rotation.z=-.18,c.add(y,I,_),o.add(c)}const Ne=[Ft(1),Ft(2),Ft(3)],Oe=new e.SpriteMaterial({map:Ne[0],color:new e.Color(3,3.2,4),transparent:!0,opacity:0,blending:e.AdditiveBlending,depthWrite:!1,fog:!1}),he=new e.Sprite(Oe);he.scale.set(16,48,1),he.frustumCulled=!1,he.visible=!1,he.renderOrder=-1,o.add(he);const Mt=new e.SpriteMaterial({map:J(Et("rgba(220,230,255,1)","rgba(140,160,255,0.35)"),{aniso:1}),color:10466559,transparent:!0,opacity:0,blending:e.AdditiveBlending,depthWrite:!1,fog:!1}),be=new e.Sprite(Mt);be.scale.set(50,30,1),be.frustumCulled=!1,be.visible=!1,be.renderOrder=-1,o.add(be);const Ve=new e.Vector4(0,0,.5,.35),je=new e.Vector4(0,0,.6,.5),xt=[];for(const[c,v,y,I,_,H]of[[112,3,64,.0016,5,.92],[82,1.5,38,-.0026,7,.6]]){const E=new e.CylinderGeometry(c,c,y-v,96,1,!0);E.translate(0,(v+y)/2,0);const Se=new e.ShaderMaterial({vertexShader:Ao,fragmentShader:Wo,uniforms:{uNoise:{value:S.noise},uTime:M,uVolcA:{value:f},uSpeed:{value:I},uDens:{value:H},uRep:{value:_},uStrike:{value:Ve},uSheet:{value:je}},transparent:!0,depthWrite:!1,side:e.BackSide,fog:!1}),ue=new e.Mesh(E,Se);ue.name="clouds",ue.frustumCulled=!1,ue.renderOrder=-4+xt.length,o.add(ue),xt.push(ue)}const it=[[f,96,16.5,85,9,42,.014,1,40],[f+1.25,46,.5,30,2.6,12,.03,1.25,16],[f-1.9,58,.8,36,3,14,.026,1.1,18]],Ie=it.reduce((c,v)=>c+v[8],0),lt=new Float32Array(Ie*4),yt=new Float32Array(Ie*4),St=new Float32Array(Ie*4);{const c=U(606);let v=0;for(const[y,I,_,H,E,Se,ue,Je,Ht]of it)for(let Dt=0;Dt<Ht;Dt++,v++)lt.set([Dt/Ht+c()*.02,c(),c(),.75+c()*.5],v*4),yt.set([Math.cos(y)*I,_,Math.sin(y)*I,H],v*4),St.set([E,Se,ue,Je],v*4)}const wt={uTime:M,uWind:{value:new e.Vector2(.38,.16)},uPuff:{value:x.texture},uFlash:{value:0}},$e=new e.Mesh(Wt([["aPuff",lt,4],["aCol",yt,4],["aCol2",St,4]],Ie),new e.ShaderMaterial({vertexShader:Fo,fragmentShader:Ho,uniforms:wt,transparent:!0,depthWrite:!1,fog:!1}));$e.name="smoke",$e.frustumCulled=!1,$e.renderOrder=-2,o.add($e);const Re=14,bt=new Float32Array(Re*4);{const c=U(707);for(let v=0;v<Re;v++){const y=v/Re*Math.PI*2+c()*.3,I=18+c()*24;bt.set([Math.cos(y)*I,Math.sin(y)*I,12+c()*14,c()*10],v*4)}}const ke={uNoise:{value:S.noise},uTime:M,uFlash:{value:0},uOpacity:{value:.13},uH:{value:34}},De=new e.Mesh(Wt([["aSheet",bt,4]],Re),new e.ShaderMaterial({vertexShader:ko,fragmentShader:Do,uniforms:ke,transparent:!0,depthWrite:!1,fog:!1,side:e.DoubleSide}));De.name="rainSheets",De.frustumCulled=!1,De.renderOrder=-1,o.add(De);const qe=6,Pt=new Float32Array(qe*4);{const c=U(808);for(let v=0;v<qe;v++){const y=v/qe*Math.PI*2+c()*.6,I=12+c()*16;Pt.set([Math.cos(y)*I,Math.sin(y)*I,3+c()*5,c()*10],v*4)}}const Pe={uNoise:{value:S.noise},uTime:M,uI:{value:.085},uFlash:{value:0},uDir:{value:n},uLen:{value:60}},ct=new e.Mesh(Wt([["aShaft",Pt,4]],qe),new e.ShaderMaterial({vertexShader:Lo,fragmentShader:_o,uniforms:Pe,transparent:!0,depthWrite:!1,fog:!1,blending:e.AdditiveBlending,side:e.DoubleSide}));ct.name="shafts",ct.frustumCulled=!1,ct.renderOrder=0,o.add(ct);const ut=[];for(const[c,v,y,I,_]of[[.3,8,.85,1,[.06,.068,.085]],[1.1,9,.55,.7,[.065,.072,.09]]]){const H=new e.ShaderMaterial({vertexShader:Zt,fragmentShader:Go,uniforms:{uNoise:{value:S.noise},uLava:{value:ne},uTime:M,uFlash:{value:0},uLavaR:{value:B},uDensity:{value:y},uInner:{value:v},uScale:{value:I},uLift:{value:c},uColor:{value:new e.Color().setRGB(..._)}},transparent:!0,depthWrite:!1,fog:!1}),E=new e.Mesh($,H);E.name="mist",E.frustumCulled=!1,E.renderOrder=1,o.add(E),ut.push(H)}const Ye=new e.Mesh(new e.CircleGeometry(V,64).rotateX(-Math.PI/2),new e.ShaderMaterial({vertexShader:Zt,fragmentShader:zo,uniforms:{uNoise:{value:S.noise},uHeat:{value:D[2]},uTime:M,uR:{value:V},uLift:{value:.08}},transparent:!0,depthWrite:!1,fog:!1}));Ye.name="steam",Ye.renderOrder=1,o.add(Ye);const Xe=4e3,Le=new Float32Array(Xe*4),Ke=U(9);for(let c=0;c<Xe;c++){const v=Ke()*Math.PI*2,y=Math.sqrt(Ke())*17;Le[c*4]=Math.cos(v)*y,Le[c*4+1]=Ke()*16,Le[c*4+2]=Math.sin(v)*y,Le[c*4+3]=13+Ke()*6}const Ge={uTime:{value:0},uFlash:{value:0}},_e=new e.Mesh(Wt([["aOff",Le,4]],Xe),new e.ShaderMaterial({vertexShader:uo,fragmentShader:fo,uniforms:Ge,transparent:!0,depthWrite:!1,side:e.DoubleSide}));_e.frustumCulled=!1,_e.renderOrder=5,_e.onBeforeRender=(c,v,y)=>{re=y},o.add(_e);const ft={value:800},Fe=new e.Vector2,ze=(c,v,y,I)=>{const _=new e.BufferGeometry;_.setAttribute("position",new e.BufferAttribute(new Float32Array(c.length/4*3),3)),_.setAttribute("aData",new e.BufferAttribute(c,4));const H={uTime:{value:0},uViewH:ft,uMode:{value:v},uColor:{value:y},uFlash:{value:0}},E=new e.Points(_,new e.ShaderMaterial({vertexShader:ho,fragmentShader:vo,uniforms:H,transparent:!0,depthWrite:!1,blending:I}));return E.frustumCulled=!1,E.renderOrder=3,E.onBeforeRender=Se=>{Se.getDrawingBufferSize(Fe),ft.value=Fe.y},o.add(E),H},O=U(31337),ve=420,xe=new Float32Array(ve*4);for(let c=0;c<ve;c++){const v=O()*Math.PI*2;let y;c<100?(y=N+(O()-.5)*.15,xe[c*4+3]=.35+O()*.3):(y=7.5+Math.pow(O(),.7)*25,xe[c*4+3]=.08+O()*.12),xe[c*4]=Math.cos(v)*y,xe[c*4+1]=Math.sin(v)*y,xe[c*4+2]=O()}const ye=ze(xe,0,new e.Color(3.2,1.2,.3),e.AdditiveBlending),dt=600,Ce=new Float32Array(dt*4);for(let c=0;c<dt;c++){const v=O()*Math.PI*2,y=Math.sqrt(O())*9;Ce[c*4]=Math.cos(v)*y,Ce[c*4+1]=Math.sin(v)*y,Ce[c*4+2]=O(),Ce[c*4+3]=.9+O()*.8}const Ct=ze(Ce,1,new e.Color(.35,.42,.55),e.AdditiveBlending);let ht=2.5+Math.random()*3,Ze=-100,Tt=1+Math.random()*2,w=-100,z=0,P=0;const R=new e.Vector3,W={hemi:G.intensity,moon:T.intensity,env:i.environmentIntensity,moonColor:T.color.clone(),floorEnv:fe.envMapIntensity,groundEnv:ie.envMapIntensity,rockEnv:[de,me,Me].map(c=>c.envMapIntensity)},ce=new e.Color(14674175),ee={ringRadius:N,lightningFlash:0,update:Ae,_textures:Ne},q=()=>re?(re.getWorldDirection(R),Math.atan2(R.z,R.x)):Math.random()*Math.PI*2;function He(c){Ze=c,ht=c+3+Math.random()*6,Oe.map=Ne[Math.random()*Ne.length|0];const v=q()+(Math.random()-.5)*.9,y=48+Math.random()*12,I=Math.random()<.5?-1:1;he.scale.set(16*I,50,1),he.position.set(Math.cos(v)*y,22,Math.sin(v)*y),be.position.set(Math.cos(v)*y,44,Math.sin(v)*y),Ve.set(v,0,.62,.3+Math.random()*.15)}function Ae(c){M.value=c,c>=ht&&He(c);const v=c-Ze;P=0,v>=0&&v<1.2&&(P=Math.exp(-v*14),v>.1&&(P=Math.max(P,.75*Math.exp(-(v-.1)*12))),v>.28&&(P=Math.max(P,.5*Math.exp(-(v-.28)*7)))),ee.lightningFlash=P;const y=v>=0&&v<.55;he.visible=be.visible=y,y&&(Oe.opacity=Math.min(1,P*1.6),Mt.opacity=P*.6),Ve.y=P,c>=Tt&&(w=c,Tt=c+1.2+Math.random()*3.5,z=.35+Math.random()*.65,je.set(q()+(Math.random()-.5)*1.6,0,.45+Math.random()*.35,.25+Math.random()*.3));const I=c-w;je.y=I>=0&&I<.9?z*Math.max(Math.exp(-I*10),.7*Math.exp(-Math.abs(I-.18)*16),.45*Math.exp(-Math.abs(I-.42)*12)):0,i.backgroundIntensity=1+P*.9,i.environmentIntensity=W.env*(1+P*1),G.intensity=W.hemi+P*.9,T.intensity=W.moon+P*1.8,T.color.copy(W.moonColor).lerp(ce,P),fe.envMapIntensity=W.floorEnv*(1+P*1.6),ie.envMapIntensity=W.groundEnv*(1+P*1.6),[de,me,Me].forEach((H,E)=>{H.envMapIntensity=W.rockEnv[E]*(1+P*1.5)}),Ge.uFlash.value=P,Ct.uFlash.value=P,wt.uFlash.value=Math.max(P,je.y*.3),ke.uFlash.value=P,Pe.uFlash.value=P;for(const H of ut)H.uniforms.uFlash.value=P;if(re){const H=re.position.x,E=re.position.z,Se=Math.hypot(H,E)||1,ue=H/Se,Je=E/Se;F.position.set(-ue*8+Je*3,6,-Je*8-ue*3),oe.position.set(ue*8-Je*4,3,Je*8+ue*4)}else F.position.set(0,6,-8),oe.position.set(2,3,8);const _=.88+.12*Math.sin(c*1.7)+.05*Math.sin(c*5.3);fe.userData.uniforms.uLavaGain.value=_,ie.userData.uniforms.uLavaGain.value=.9+.1*Math.sin(c*1.3+1);for(const H of ae){const E=c+H.ph;H.light.intensity=H.base*(.8+.12*Math.sin(E*3.1)+.08*Math.sin(E*7.7))}Ge.uTime.value=c,ye.uTime.value=c,Ct.uTime.value=c}return ee}export const ARENAS={storm:{name:"Volcano Storm",desc:"Rain, lightning and lava under a stormy night sky"},temple:{name:"Sunset Temple",desc:"Ancient stone temple ring at dusk with drifting embers"}};export function buildArena(i,a,s="storm"){ARENAS[s]||(s="storm");const o=new Set(i.children),n=Gt.length,t=s==="temple"?no(i,a):Eo(i,a);return t.theme=s,t._objects=i.children.filter(r=>!o.has(r)),t._targets=Gt.splice(n),t._scene={background:i.background,environment:i.environment},t}const ot=i=>i&&i.isTexture;function Jt(i,a){if(!(!i||a.has(i))){a.add(i);for(const s of Object.values(i))ot(s)&&a.add(s);for(const s of[i.uniforms,i.userData?.uniforms])if(s)for(const{value:o}of Object.values(s))ot(o)?a.add(o):Array.isArray(o)&&o.forEach(n=>ot(n)&&a.add(n));i.dispose()}}export function disposeArena(i,a){if(!a?._objects)return;const s=new Set;for(const t of a._objects)t.traverse(r=>{r.geometry?.dispose(),Array.isArray(r.material)?r.material.forEach(l=>Jt(l,s)):Jt(r.material,s),r.isLight&&(r.shadow?.map?.dispose(),r.dispose?.())}),t.removeFromParent();for(const t of a._textures??[])s.add(t);for(const t of s)ot(t)&&t.dispose();for(const t of a._targets)t.dispose();const{background:o,environment:n}=a._scene;ot(o)&&o.dispose(),ot(n)&&n.dispose(),i.background===o&&(i.background=null),i.environment===n&&(i.environment=null),i.fog=null,a._objects=null,a.update=()=>{}}
