import*as n from"three";const mt={Sports_Male_01:{len:.0105,shells:20,lean:.75,flow:"crown",stretch:2.2,freq:560,radius:.42,spec:.22,beard:{len:.0018,shells:6,freq:900}},Sports_Female_02:{len:.0065,shells:18,lean:1.5,flow:"back",stretch:9,ao:.62,freq:800,radius:.62,spec:.32},Male_Adult_05:{len:.009,shells:20,lean:.8,flow:"crown",stretch:2.2,freq:600,radius:.42,spec:.18,beard:{len:.0032,shells:9,freq:820,light:!0}},Male_Adult_18:{len:.014,shells:16,lean:1.1,flow:"fringe",stretch:3,freq:430,radius:.4,spec:.03,ao:.4,hood:!0,beard:{len:.0022,shells:7,freq:950}}},l=256;export function addShellHair(v,x,c){const S=mt[x];if(!S)return;let b=null;if(v.model.traverse(g=>{g.isSkinnedMesh&&!b&&(b=g)}),!b||!Array.isArray(b.material))return;const fe=v.partMats?.head,p=b.material.indexOf(fe);if(p<0)return;const te=v.bones.Bip01_MMiddleEyebrow;if(!te)return;v.model.updateMatrixWorld(!0);const ue=v.model.worldToLocal(te.getWorldPosition(new n.Vector3)),he=b.geometry,D=b.matrix.clone(),j=new n.Matrix3().getNormalMatrix(D),oe=new n.Matrix3().getNormalMatrix(D.clone().invert()),re=1/(b.getWorldScale(new n.Vector3).x/Math.max(1e-6,v.model.parent.getWorldScale(new n.Vector3).x)),L=[];for(const g of he.groups)if(g.materialIndex===p)for(let m=g.start;m<g.start+g.count;m+=3)L.push(m);if(!L.length)return;const A=new Image;A.crossOrigin="anonymous",A.onload=()=>{try{vt(v,b,S,A,L,{B:ue,toModel:D,nModel:j,toMeshDir:oe,unitPerM:re})}catch(g){console.warn("hair build failed",g)}},A.onerror=()=>console.warn("hair: head texture failed to load"),A.src=v.avatarBase+"head_color.jpg"}export function updateShellHair(v){const x=v.hair;x&&(x.uniforms.uTime.value=performance.now()/1e3)}const z=(v,x,c)=>{const S=Math.min(1,Math.max(0,(c-v)/(x-v)));return S*S*(3-2*S)};function Ve(v,x,c){const S=Math.max(v,x,c),b=Math.min(v,x,c);return[S,S>1e-4?(S-b)/S:0]}function vt(v,x,c,S,b,fe){const{B:p,toModel:te,nModel:ue,toMeshDir:he,unitPerM:D}=fe,j=document.createElement("canvas");j.width=j.height=l;const oe=j.getContext("2d",{willReadFrequently:!0});oe.drawImage(S,0,0,l,l);const P=oe.getImageData(0,0,l,l).data,re=(e,t)=>{e=e-Math.floor(e),t=t-Math.floor(t);const r=Math.min(l-1,Math.floor(e*l)),s=(Math.min(l-1,Math.floor((1-t)*l))*l+r)*4;return[P[s]/255,P[s+1]/255,P[s+2]/255]},L=x.geometry,A=L.attributes.position,g=L.attributes.normal,m=L.attributes.uv,ot=L.attributes.skinIndex,rt=L.attributes.skinWeight,Le=new n.Vector3,at=new n.Vector3,B=e=>Le.fromBufferAttribute(A,e).applyMatrix4(te),me=e=>at.fromBufferAttribute(g,e).applyMatrix3(ue).normalize(),Be=[],Ce=[];for(const e of b)for(let t=0;t<3;t++){const r=B(e+t),o=r.y-p.y,s=r.z-p.z;if(o<-19&&o>-30&&s>-9&&Math.abs(r.x)<5){const a=re(m.getX(e+t),m.getY(e+t)),[d,y]=Ve(...a);d>.05&&(Be.push(d),Ce.push(y))}}const He=e=>(e.sort((t,r)=>t-r),e.length?e[e.length>>1]:.7),ve=He(Be),nt=Math.max(.15,He(Ce)),C=new Uint8Array(l*l*4),_e=(e,t,r)=>{const[o]=Ve(e,t,r);return 1-z(.4,.62,o/ve)},Re=(e,t,r)=>{const[o,s]=Ve(e,t,r),a=1-z(.55,.85,o/ve),d=c.beard?.light?(1-z(.6,.86,s/nt))*z(.25,.45,o/ve):0;return Math.max(a,d)},ae=new Float32Array(l*l*2);for(let e=0;e<l*l;e++){const t=P[e*4]/255,r=P[e*4+1]/255,o=P[e*4+2]/255,s=t+r+o<.03;ae[e*2]=s?0:_e(t,r,o),ae[e*2+1]=s?0:Re(t,r,o)}for(let e=0;e<l;e++)for(let t=0;t<l;t++){let r=0,o=0;for(let a=-1;a<=1;a++)for(let d=-1;d<=1;d++){const y=Math.min(l-1,Math.max(0,t+d)),I=(Math.min(l-1,Math.max(0,e+a))*l+y)*2;r+=ae[I],o+=ae[I+1]}const s=((l-1-e)*l+t)*4;C[s]=Math.round(r/9*255),C[s+1]=Math.round(o/9*255)}{const t=new Float32Array(l*l*2);for(let r=0;r<2;r++)for(let o=0;o<l;o++)for(let s=0;s<l;s++){let a=0,d=0;for(let w=-7;w<=7;w++){const I=r?s:Math.min(l-1,Math.max(0,s+w)),h=(r?Math.min(l-1,Math.max(0,o+w)):o)*l+I;r?(a+=t[h*2],d+=t[h*2+1]):(a+=C[h*4],d+=C[h*4+1])}const y=o*l+s;r?(C[y*4+2]=Math.round(a/15),C[y*4+3]=Math.round(d/15)):(t[y*2]=a/15,t[y*2+1]=d/15)}}if(c.hood)for(let e=0;e<l*l;e++)C[e*4]=255,C[e*4+2]=255;const Y=new n.DataTexture(C,l,l,n.RGBAFormat);Y.magFilter=n.LinearFilter,Y.minFilter=n.LinearFilter,Y.wrapS=Y.wrapT=n.RepeatWrapping,Y.needsUpdate=!0;const Te=(e,t,r)=>{e=e-Math.floor(e),t=t-Math.floor(t);const o=Math.min(l-1,Math.floor(e*l)),s=Math.min(l-1,Math.floor(t*l));return C[(s*l+o)*4+r]/255},Ue=new n.Vector3(0,p.y-2,p.z-9),Ne=e=>{const t=e.y-p.y,r=e.z-p.z,o=z(-7.5,-4.5,r),s=z(1,3,t),a=z(-14,-10,t);return Math.max(o*s,(1-o)*a)},Oe=e=>{const t=e.y-p.y,r=e.z-p.z;return z(-9.5,-6.5,r)*(1-z(-6.2,-4.8,t))*z(-19,-15,t)},st=(e,t)=>t.dot(ee.copy(e).sub(Ue).normalize());let T=null,K=null;if(c.hood){const e=[],t=x.material.indexOf(v.partMats.body),r=new n.Vector3,o=new n.Vector3,s=new n.Vector3;for(const h of L.groups)if(h.materialIndex===t)for(let i=h.start;i<h.start+h.count;i+=3)B(i),!(Le.y<p.y-14&&B(i+1).y<p.y-14)&&(r.copy(B(i)),o.copy(B(i+1)),s.copy(B(i+2)),!(Math.max(r.y,o.y,s.y)<p.y-14)&&e.push(r.x,r.y,r.z,o.x,o.y,o.z,s.x,s.y,s.z));const a=(h,i)=>{let M=1/0;for(let u=0;u<e.length;u+=9){const X=e[u+3]-e[u],R=e[u+4]-e[u+1],k=e[u+5]-e[u+2],q=e[u+6]-e[u],O=e[u+7]-e[u+1],W=e[u+8]-e[u+2],ce=i.y*W-i.z*O,de=i.z*q-i.x*W,E=i.x*O-i.y*q,$e=X*ce+R*de+k*E;if(Math.abs($e)<1e-9)continue;const Ae=1/$e,ze=h.x-e[u],ke=h.y-e[u+1],qe=h.z-e[u+2],Fe=(ze*ce+ke*de+qe*E)*Ae;if(Fe<0||Fe>1)continue;const Ze=ke*k-qe*R,Je=qe*X-ze*k,Qe=ze*R-ke*X,et=(i.x*Ze+i.y*Je+i.z*Qe)*Ae;if(et<0||Fe+et>1)continue;const Ie=(q*Ze+O*Je+W*Qe)*Ae;Ie>0&&Ie<M&&(M=Ie)}return M};T=new Map,K=new Map;const d=new Map,y=[],w=new Set;for(const h of b)for(let i=0;i<3;i++)w.add(h+i);const I=new n.Vector3;for(const h of w){const i=B(h).clone(),M=me(h).clone();if(i.y<p.y-12||i.z<p.z-16||(I.copy(i).sub(Ue).normalize(),M.dot(I)<.2))continue;const u=a(i.clone().addScaledVector(M,-.05),M);d.set(h,u),u<4&&y.push(i)}const V=c.len*D;for(const[h,i]of d){const M=B(h).clone();if(i<4){T.set(h,1),K.set(h,Math.max(0,Math.min(1,(i-.25)/V)));continue}let u=1/0;for(const O of y){const W=O.distanceToSquared(M);W<u&&(u=W)}u=Math.sqrt(u);const X=M.y-p.y,R=Math.abs(M.x),k=R>5.5?2.6:1.4,q=(1-z(k*.5,k,u))*z(R>5.5?-4.5:2.4,R>5.5?-1.5:3.6,X);q>.02&&(T.set(h,q),K.set(h,1))}}const U=[],lt=[[1,0,0],[0,1,0],[0,0,1],[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5]],$=[new n.Vector3,new n.Vector3,new n.Vector3];let We=new n.Vector3,pe=0,Xe=new n.Vector3,ye=0;for(const e of b){let t=0;for(let a=0;a<3;a++)$[a].copy(B(e+a)),t+=st($[a],me(e+a));if(t/3<.15)continue;let r=0,o=0;for(const a of lt){const d=m.getX(e)*a[0]+m.getX(e+1)*a[1]+m.getX(e+2)*a[2],y=m.getY(e)*a[0]+m.getY(e+1)*a[1]+m.getY(e+2)*a[2],w=ee.set(0,0,0).addScaledVector($[0],a[0]).addScaledVector($[1],a[1]).addScaledVector($[2],a[2]);r=Math.max(r,Ne(w)*Te(d,y,0)),c.beard&&(o=Math.max(o,Oe(w)*Te(d,y,1)))}if(T&&(r=Math.max(T.get(e)??0,T.get(e+1)??0,T.get(e+2)??0)),c.beard&&o>.12&&o>=r)U.push({t:e,kind:1});else if(r>.12)U.push({t:e,kind:0});else continue;const s=U[U.length-1].kind;for(let a=0;a<3;a++){const d=re(m.getX(e+a),m.getY(e+a));(s?Re(...d):_e(...d))>.8&&(s?(Xe.add(ee.fromArray(d)),ye++):(We.add(ee.fromArray(d)),pe++))}}if(!U.length)return;const xe=e=>new n.Color().setRGB(e.x,e.y,e.z,n.SRGBColorSpace),G=c.hood?xe(new n.Vector3(.075,.06,.055)):xe(pe?We.divideScalar(pe):new n.Vector3(.12,.09,.07)),it=xe(ye?Xe.divideScalar(ye):new n.Vector3(.3,.25,.2)),ct=new n.Vector3(0,p.y+8.5,p.z-13),dt=new n.Vector3(0,p.y+1.5,p.z-22),ft=(e,t,r)=>{const o=new n.Vector3;if(r===1)o.set(0,-1,.35);else if(c.flow==="back")o.copy(dt).sub(e).normalize().addScaledVector(tt,.25);else if(c.flow==="fringe")o.set(Math.sign(e.x||1)*.25,-1,.45);else{o.copy(e).sub(ct),o.y*=.3,o.normalize(),o.addScaledVector(tt,.55);const s=z(-6,-1,e.z-p.z);o.addScaledVector(ee.set(Math.sign(e.x||1)*.35,.3,.3),s)}return o.addScaledVector(t,-o.dot(t)),o.lengthSq()<1e-6&&o.set(0,-1,0).addScaledVector(t,-t.y),o.normalize().applyMatrix3(he).normalize()},De=e=>e?c.beard.shells:c.shells;let H=0;for(const e of U)H+=3*De(e.kind);const ne=new Float32Array(H*3),se=new Float32Array(H*3),we=new Float32Array(H*2),Pe=new Float32Array(H*4),Ye=new Float32Array(H*4),le=new Float32Array(H*3),Ge=new Float32Array(H),ie=new Float32Array(H*3),be=new Float32Array(H*2),ge=U.map(({t:e,kind:t})=>{const r=[];for(let o=0;o<3;o++){const s=e+o,a=B(s).clone(),d=me(s).clone();r.push({i:s,f:ft(a,d,t),geo:t?Oe(a):T?T.get(s)??0:Ne(a),len:!t&&K?K.get(s)??0:1})}return r}),Ee=e=>Math.round(m.getX(e)*4096)+","+Math.round(m.getY(e)*4096),Me=new Map,Z=new n.Vector3,J=new n.Vector3,Se=new n.Vector3;for(const e of ge){const[t,r,o]=e.map(i=>i.i);Se.fromBufferAttribute(A,t),Z.fromBufferAttribute(A,r).sub(Se),J.fromBufferAttribute(A,o).sub(Se);const s=Z.dot(Z),a=Z.dot(J),d=J.dot(J),y=s*d-a*a;if(Math.abs(y)<1e-12)continue;const w=m.getX(r)-m.getX(t),I=m.getY(r)-m.getY(t),V=m.getX(o)-m.getX(t),h=m.getY(o)-m.getY(t);for(const i of e){const M=Z.dot(i.f),u=J.dot(i.f),X=(d*M-a*u)/y,R=(s*u-a*M)/y,k=X*w+R*V,q=X*I+R*h,O=k*k+q*q;if(O<1e-14)continue;const W=Ee(i.i),ce=(k*k-q*q)/O,de=2*k*q/O,E=Me.get(W)??[0,0];E[0]+=ce,E[1]+=de,Me.set(W,E)}}for(const e of ge)for(const t of e){const r=Me.get(Ee(t.i))??[1,0],o=Math.hypot(r[0],r[1])||1;t.uf=[r[0]/o,r[1]/o]}let f=0;const ut=Math.max(c.shells,c.beard?.shells??0);for(let e=0;e<ut;e++)for(let t=0;t<U.length;t++){const r=U[t].kind,o=De(r);if(e>=o)continue;const s=(e+1)/o;for(const{i:a,f:d,geo:y,uf:w,len:I}of ge[t]){Ge[f]=I,ne[f*3]=A.getX(a),ne[f*3+1]=A.getY(a),ne[f*3+2]=A.getZ(a),se[f*3]=g.getX(a),se[f*3+1]=g.getY(a),se[f*3+2]=g.getZ(a),we[f*2]=m.getX(a),we[f*2+1]=m.getY(a);for(let V=0;V<4;V++)Pe[f*4+V]=ot.getComponent(a,V),Ye[f*4+V]=rt.getComponent(a,V);le[f*3]=d.x,le[f*3+1]=d.y,le[f*3+2]=d.z,be[f*2]=w[0],be[f*2+1]=w[1],ie[f*3]=s,ie[f*3+1]=r,ie[f*3+2]=y,f++}}const _=new n.BufferGeometry;_.setAttribute("position",new n.BufferAttribute(ne.subarray(0,f*3),3)),_.setAttribute("normal",new n.BufferAttribute(se.subarray(0,f*3),3)),_.setAttribute("uv",new n.BufferAttribute(we.subarray(0,f*2),2)),_.setAttribute("skinIndex",new n.BufferAttribute(Pe.subarray(0,f*4),4)),_.setAttribute("skinWeight",new n.BufferAttribute(Ye.subarray(0,f*4),4)),_.setAttribute("aFlow",new n.BufferAttribute(le.subarray(0,f*3),3)),_.setAttribute("aHair",new n.BufferAttribute(ie.subarray(0,f*3),3)),_.setAttribute("aUvFlow",new n.BufferAttribute(be.subarray(0,f*2),2)),_.setAttribute("aHLen",new n.BufferAttribute(Ge.subarray(0,f),1));const ht=v.partMats.head,N=new n.MeshPhysicalMaterial({map:ht.map,roughness:.6,metalness:0,envMapIntensity:.55,specularIntensity:.25,specularColor:G.clone().multiplyScalar(1/Math.max(.02,Math.max(G.r,G.g,G.b))),sheen:.15,sheenRoughness:.5,sheenColor:G.clone().multiplyScalar(2.5),alphaTest:.5,side:n.FrontSide});c.hood&&Object.assign(N,{specularIntensity:.06,sheen:.04,envMapIntensity:.2,roughness:.75});const je={uMask:{value:Y},uLen:{value:c.len*D},uBeardLen:{value:(c.beard?.len??.002)*D},uLean:{value:c.lean},uFreq:{value:c.freq},uBeardFreq:{value:c.beard?.freq??900},uRadius:{value:c.radius},uStretch:{value:new n.Vector2(1/(c.stretch??1),1)},uSpec:{value:c.spec},uAO:{value:c.ao??.38},uHairCol:{value:G},uBeardCol:{value:it},uTime:{value:0}},Q=v.inflate,Ke=v.boneCount;N.onBeforeCompile=e=>{Object.assign(e.uniforms,je),Q&&(e.uniforms.uInf={value:Array.from(Q)}),e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
        attribute vec3 aFlow;
        attribute vec3 aHair;
        attribute vec2 aUvFlow;
        attribute float aHLen;
        varying vec2 vUvFlow;
        uniform float uLen, uBeardLen, uLean;
        ${Q?`uniform float uInf[${Ke}];`:""}
        varying vec3 vHair;
        varying vec3 vStrandT;`).replace("#include <skinnormal_vertex>",`#include <skinnormal_vertex>
        vec3 hFlow = aFlow;
        #ifdef USE_SKINNING
          hFlow = (skinMatrix * vec4(aFlow, 0.0)).xyz;
        #endif
        hFlow = normalize(hFlow);`).replace("#include <skinning_vertex>",`#include <skinning_vertex>
        vec3 hN = normalize(objectNormal);
        ${Q?`#ifdef USE_SKINNING
          transformed += hN * (uInf[int(skinIndex.x)] * skinWeight.x + uInf[int(skinIndex.y)] * skinWeight.y
                             + uInf[int(skinIndex.z)] * skinWeight.z + uInf[int(skinIndex.w)] * skinWeight.w);
        #endif`:""}
        float hS = aHair.x;
        float hL = (aHair.y > 0.5 ? uBeardLen : uLen) * aHLen;
        float hLean = aHair.y > 0.5 ? 0.9 : uLean;
        // strands rise from the scalp then bend over along the combing direction
        transformed += hN * hL * hS * (1.0 - 0.35 * hS * min(hLean, 1.0)) + hFlow * hL * hLean * hS * hS;
        vHair = aHair;
        vUvFlow = aUvFlow;
        vStrandT = normalize(normalMatrix * (hFlow * hLean + hN * (1.0 - 0.6 * hS)));`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
        uniform sampler2D uMask;
        uniform float uFreq, uBeardFreq, uRadius, uSpec, uAO;
        uniform vec2 uStretch;
        uniform vec3 uHairCol, uBeardCol;
        varying vec3 vHair;
        varying vec3 vStrandT;
        varying vec2 vUvFlow;
        vec3 hhash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          q += dot(q, q.yxz + 33.33);
          return fract((q.xxy + q.yzz) * q.zyx);
        }
        // one jittered grid of strand cross-sections; returns (coverage, strand random)
        vec2 strandGrid(vec2 p, float shell, float dens, float radius) {
          p.y += hhash(vec2(floor(p.x), 3.7)).x + 0.35 * sin(p.x * 0.9 + p.y * 0.05);   // stagger columns
          vec2 ci = floor(p), f = fract(p);
          vec3 r = hhash(ci);
          vec2 c = 0.5 + (r.xy - 0.5) * 0.45;
          float exists = step(r.z, dens * 1.15);
          float lenR = fract(r.z * 7.31 + r.x * 3.1);
          float L = mix(0.45, 1.0, lenR) * mix(0.2, 1.0, dens);
          float taper = clamp(1.0 - shell / L, 0.0, 1.0);
          float rad = radius * pow(taper, 0.6);
          float d = length(f - c);
          float aa = clamp(length(fwidth(p)), 0.02, 0.5);
          return vec2(exists * smoothstep(rad + aa * 0.5, rad - aa * 0.5, d), lenR);
        }
        vec2 strandsDir(vec2 uv, float freq, float shell, float dens, float radius, float ang) {
          // frame rotated to a fixed (quantised) angle: x along the flow, stretched
          float c = cos(ang), s = sin(ang);
          vec2 r = vec2(c * uv.x + s * uv.y, -s * uv.x + c * uv.y) * freq;
          vec2 a = strandGrid(r * uStretch, shell, dens, radius);
          vec2 b = strandGrid(r * 1.13 * uStretch + vec2(17.3, 5.1), shell, dens, radius * 0.9);
          return a.x >= b.x ? a : b;
        }
        vec2 strands(vec2 uv, float freq, float shell, float dens, float radius) {
          #ifdef HAIR_FLOW
            // blend the two nearest of 8 fixed orientations -> no swirl distortion
            float th = atan(vUvFlow.y, vUvFlow.x) * 0.5;
            float k = (th + PI) / (PI / 8.0);
            float k0 = floor(k), t = k - k0;
            vec2 a = strandsDir(uv, freq, shell, dens, radius, k0 * PI / 8.0);
            vec2 b = strandsDir(uv, freq, shell, dens, radius, (k0 + 1.0) * PI / 8.0);
            a.x *= min(1.0, 2.0 - 2.0 * t); b.x *= min(1.0, 2.0 * t);
            return a.x >= b.x ? a : b;
          #else
            return strandsDir(uv, freq, shell, dens, radius, 0.0);
          #endif
        }`).replace("#include <map_fragment>",`
        float hShell = vHair.x;
        bool beard = vHair.y > 0.5;
        vec4 mk = texture2D(uMask, vMapUv);
        float mval = beard ? mk.g : mk.r;
        float inner = smoothstep(0.25, 0.8, beard ? mk.a : mk.b);
        float dens = clamp(mval * vHair.z * mix(0.25, 1.0, inner), 0.0, 1.0);
        float freq = beard ? uBeardFreq : uFreq;
        float rad = (beard ? 0.24 : uRadius) * mix(0.6, 1.0, dens);
        // level of detail: never let strand cells get below ~2 px (no shimmering at range)
        float fp = length(fwidth(vMapUv * freq));
        float lod = max(0.0, log2(fp / 0.45));
        float l0 = floor(lod);
        vec2 s0 = strands(vMapUv, freq * exp2(-l0), hShell, dens, rad);
        vec2 s1 = strands(vMapUv, freq * exp2(-l0 - 1.0), hShell, dens, rad);
        vec2 st = mix(s0, s1, smoothstep(0.0, 1.0, lod - l0));
        vec4 texelColor = texture2D(map, vMapUv);
        vec3 base = beard ? uBeardCol : uHairCol;
        #ifdef HAIR_NOTEX
          vec3 hc = beard ? mix(base, texelColor.rgb, smoothstep(0.45, 0.9, mval) * 0.85) : base;
        #else
          vec3 hc = mix(base, texelColor.rgb, smoothstep(0.45, 0.9, mval) * 0.85);
        #endif
        hc *= mix(0.78, 1.18, st.y);                          // per-strand tone variation
        // self-shadowing towards the roots (weaker where hair is sparse: hairline, stubble)
        float occl = beard ? 0.7 : mix(0.75, uAO, smoothstep(0.3, 0.9, dens));
        hc *= mix(occl, 1.0, pow(hShell, 0.75));
        hc = mix(hc, hc * vec3(1.12, 1.06, 1.0), hShell * hShell * 0.5);  // lighter tips
        diffuseColor.rgb *= hc;
        diffuseColor.a = st.x;
        float hairAO = mix(occl, 1.0, hShell);`).replace("#include <opaque_fragment>",`
        {
          vec3 T = normalize(vStrandT);
          vec3 Vv = normalize(vViewPosition);
          vec3 hl = vec3(0.0);
          #if NUM_DIR_LIGHTS > 0
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              vec3 Ld = directionalLights[i].direction;
              float nl = saturate(dot(normal, Ld) * 0.5 + 0.5);
              vec3 Hh = normalize(Ld + Vv);
              float th = dot(T, Hh);
              float sth = sqrt(max(0.0, 1.0 - th * th));
              // primary (white, sharp) + secondary (tinted, shifted, broad) Kajiya-Kay lobes
              float th2 = dot(normalize(T + normal * 0.25), Hh);
              float s2 = sqrt(max(0.0, 1.0 - th2 * th2));
              hl += directionalLights[i].color * nl * (pow(sth, 90.0) * 0.6 + pow(s2, 18.0) * 0.5 * diffuseColor.rgb * 4.0);
            }
          #endif
          outgoingLight += hl * uSpec * hairAO;
          outgoingLight *= mix(1.0, hairAO, 0.25);
        }
        #include <opaque_fragment>`)},N.defines={},(c.stretch??1)>1&&(N.defines.HAIR_FLOW=""),c.hood&&(N.defines.HAIR_NOTEX=""),N.customProgramCacheKey=()=>"shellhair"+(Q?Ke:0)+((c.stretch??1)>1?"f":"")+(c.hood?"h":""),v.mats.push(N);const F=new n.SkinnedMesh(_,N);F.name="shellHair",F.position.copy(x.position),F.quaternion.copy(x.quaternion),F.scale.copy(x.scale),F.bindMode=x.bindMode,F.bind(x.skeleton,x.bindMatrix),F.frustumCulled=!1,F.castShadow=!1,F.receiveShadow=!0,x.parent.add(F),v.hair={mesh:F,uniforms:je,mat:N}}const ee=new n.Vector3,tt=new n.Vector3(0,-1,0);
