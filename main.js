import * as THREE from 'three';

const VERSION = 'r187';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const ui = {
  hud: $('hud'), start: $('start-screen'), pause: $('pause-screen'), inventory: $('inventory-screen'), settings: $('settings-screen'), end: $('end-screen'),
  health: $('health-fill'), stamina: $('stamina-fill'), oxygen: $('oxygen-fill'), healthText: $('health-text'), staminaText: $('stamina-text'), oxygenText: $('oxygen-text'),
  objectiveTitle: $('objective-title'), objectiveCopy: $('objective-copy'), objectiveCount: $('objective-count'), objectiveFill: $('objective-fill'),
  weather: $('weather-readout'), clock: $('clock-readout'), hint: $('context-hint'), toast: $('toast'), minimap: $('minimap'), damage: $('damage-layer'),
  berries: $('berry-count'), shards: $('shard-count'), invBerries: $('inv-berries'), invShards: $('inv-shards')
};

const settings = {
  pixelScale: 3, fps: 60, crt: true, bloom: true, tilt: false, contrast: false, vignette: true, autosave: true,
  master: .70, music: .35, ambient: .65, sfx: .75, shake: .55, textSize: 100
};

const game = {
  started: false, paused: false, ended: false, time: 0, dayTime: .72, weatherIndex: 0, weather: 'OVERCAST',
  health: 100, stamina: 100, oxygen: 100, berries: 2, shards: 0, lantern: false, selectedSlot: 1,
  player: { x: 0, z: 0, vx: 0, vz: 0, roll: 0, rollDir: new THREE.Vector3(), invuln: 0, attack: 0, attackCooldown: 0, hurt: 0, moving: false, step: 0 },
  objectiveDone: false, discovered: new Set(), collected: new Set(), enemies: [], pickups: [], obstacles: [], particles: [], damageNumbers: [],
  cameraYaw: Math.PI / 4, cameraDistance: 16, cameraHeight: 13, shakeTime: 0, shakePower: 0, hitstop: 0, lastToast: 0,
  keys: {}, moveTouch: new THREE.Vector2(), pointerDown: false, pointerStart: new THREE.Vector2(), pan: new THREE.Vector2(), lastFrame: 0, accumulator: 0, autosaveAt: 0
};

let scene, camera, renderer, renderTarget, postScene, postCamera, postMaterial;
let playerMesh, playerShadow, worldGroup, waterMesh, waterFoam, cloudGroup, starField, sunLight, hemiLight, campLight, campfire, lanternLight;
let clock = new THREE.Clock();
let audio = null;
let lastUiUpdate = 0;
const WORLD = 28;
const TILE = 1.25;
const gridBlocked = new Set();
const minimapCtx = ui.minimap.getContext('2d');

function initRenderer() {
  const canvas = $('game');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x101b1d, 1);
  rebuildRenderTarget();
}

function rebuildRenderTarget() {
  const w = Math.max(320, Math.floor(window.innerWidth / settings.pixelScale));
  const h = Math.max(180, Math.floor(window.innerHeight / settings.pixelScale));
  if (renderTarget) renderTarget.dispose();
  renderTarget = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, depthBuffer: true });
  renderTarget.texture.colorSpace = THREE.SRGBColorSpace;
  if (!postMaterial) buildPostScene();
  postMaterial.uniforms.tDiffuse.value = renderTarget.texture;
  postMaterial.uniforms.resolution.value.set(w, h);
  postMaterial.uniforms.bloomOn.value = settings.bloom ? 1 : 0;
  postMaterial.uniforms.tiltOn.value = settings.tilt ? 1 : 0;
  postMaterial.uniforms.contrastOn.value = settings.contrast ? 1 : 0;
  postMaterial.uniforms.time.value = game.time;
}

function buildPostScene() {
  postScene = new THREE.Scene();
  postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  postMaterial = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(640, 360) }, time: { value: 0 },
      bloomOn: { value: 1 }, tiltOn: { value: 0 }, contrastOn: { value: 0 },
      vignetteOn: { value: 1 }, chroma: { value: .0015 }
    },
    vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float time; uniform float bloomOn; uniform float tiltOn; uniform float contrastOn; uniform float vignetteOn; uniform float chroma;
      varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        vec2 uv=vUv; vec2 px=1.0/resolution;
        float edge=abs(uv.y-.5)*2.0;
        float blurAmt=tiltOn*pow(edge,3.0)*1.25;
        vec2 shift=vec2(chroma,0.0);
        vec3 col;
        col.r=texture2D(tDiffuse,uv+shift).r;
        col.g=texture2D(tDiffuse,uv).g;
        col.b=texture2D(tDiffuse,uv-shift).b;
        if(blurAmt>.001){
          vec3 blur=vec3(0.0); blur+=texture2D(tDiffuse,uv+px*vec2(-1.0,0.0)*blurAmt*3.0).rgb;
          blur+=texture2D(tDiffuse,uv+px*vec2(1.0,0.0)*blurAmt*3.0).rgb;
          blur+=texture2D(tDiffuse,uv+px*vec2(0.0,-1.0)*blurAmt*3.0).rgb;
          blur+=texture2D(tDiffuse,uv+px*vec2(0.0,1.0)*blurAmt*3.0).rgb;
          col=mix(col,blur*.25,blurAmt*.55);
        }
        if(bloomOn>.5){
          vec3 glow=texture2D(tDiffuse,uv+px*vec2(1.5,0.0)).rgb+texture2D(tDiffuse,uv-px*vec2(1.5,0.0)).rgb;
          glow+=texture2D(tDiffuse,uv+px*vec2(0.0,1.5)).rgb+texture2D(tDiffuse,uv-px*vec2(0.0,1.5)).rgb;
          glow=max(glow*.25-vec3(.58),vec3(0.0)); col+=glow*.25;
        }
        col=pow(max(col,vec3(0.0)),vec3(.94,1.0,1.04));
        col*=vec3(1.04,1.0,.93);
        if(contrastOn>.5){col=(col-.5)*1.18+.5;}
        float d=(hash(floor(uv*resolution)+floor(time*12.0))-.5)/255.0; col+=d;
        float vig=smoothstep(1.25,.28,length((uv-.5)*vec2(1.0,.88)));
        col*=mix(1.0,vig,.42*vignetteOn);
        float scan=sin(uv.y*resolution.y*3.14159)*.018;
        col-=scan;
        gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
      }
    `
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial);
  postScene.add(quad);
}

function createCanvasTexture(draw, w=64, h=64) {
  const c = document.createElement('canvas'); c.width=w; c.height=h;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; draw(ctx,w,h);
  const t = new THREE.CanvasTexture(c); t.magFilter=THREE.NearestFilter; t.minFilter=THREE.NearestFilter; t.colorSpace=THREE.SRGBColorSpace; t.generateMipmaps=false;
  return t;
}

function makeSpriteMaps(kind) {
  const base = document.createElement('canvas'); base.width=48; base.height=72;
  const normal = document.createElement('canvas'); normal.width=48; normal.height=72;
  const emissive = document.createElement('canvas'); emissive.width=48; emissive.height=72;
  const c=base.getContext('2d'), n=normal.getContext('2d'), e=emissive.getContext('2d');
  [c,n,e].forEach(x=>x.imageSmoothingEnabled=false);
  const rect=(ctx,x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h)};
  rect(c,13,4,22,18,'#202a2b'); rect(c,16,2,16,18,kind==='enemy'?'#c6c5ad':'#d6b98a');
  rect(c,15,7,18,5,kind==='enemy'?'#323d3d':'#171f20'); rect(c,13,13,22,6,kind==='enemy'?'#c6c5ad':'#cda778');
  rect(c,18,12,4,3,'#172426'); rect(c,27,12,4,3,kind==='enemy'?'#b8e6d8':'#1b2424');
  rect(c,16,20,17,25,kind==='enemy'?'#56635f':'#355c5b'); rect(c,11,24,7,18,'#273e3e'); rect(c,31,24,7,18,'#273e3e');
  rect(c,18,23,13,3,kind==='enemy'?'#84958a':'#b44f47'); rect(c,18,44,7,19,'#293a39'); rect(c,27,44,7,19,'#1c2b2b');
  rect(c,15,62,11,5,'#11191a'); rect(c,27,62,11,5,'#11191a');
  if(kind==='player'){rect(c,9,28,7,14,'#b44f47');rect(c,7,37,9,5,'#8b413c');rect(c,20,29,9,4,'#d2b17b');}
  if(kind==='enemy'){rect(c,17,11,5,3,'#9be0d0');rect(c,27,11,5,3,'#9be0d0');rect(c,15,1,19,4,'#11191a');rect(c,9,23,29,4,'#697a70');}
  // normal map: neutral pixels with slight directional variation on the silhouette
  rect(n,0,0,48,72,'#8080ff');
  for(let y=0;y<72;y++) for(let x=0;x<48;x++){const p=c.getImageData(x,y,1,1).data;if(p[3]>0&&!(p[0]===0&&p[1]===0&&p[2]===0)){n.fillStyle=`rgb(${Math.min(255,128+(x%3-1)*10)},${Math.min(255,128+(y%3-1)*10)},245)`;n.fillRect(x,y,1,1)}}
  if(kind==='enemy'){rect(e,18,12,4,3,'#7de5d0');rect(e,27,12,4,3,'#7de5d0');}
  const map=new THREE.CanvasTexture(base), norm=new THREE.CanvasTexture(normal), em=new THREE.CanvasTexture(emissive);
  [map,norm,em].forEach(t=>{t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.generateMipmaps=false}); map.colorSpace=THREE.SRGBColorSpace; em.colorSpace=THREE.SRGBColorSpace;
  return {map,normalMap:norm,emissiveMap:em};
}

function makeCloudTexture() {
  return createCanvasTexture((ctx,w,h)=>{
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<90;i++){const x=rand(4,w-4),y=rand(10,h-10),r=rand(3,10);ctx.fillStyle=`rgba(194,210,196,${rand(.025,.09)})`;ctx.beginPath();ctx.ellipse(x,y,r*1.6,r,0,0,Math.PI*2);ctx.fill();}
  },128,64);
}

function createWorld() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x829b99);
  scene.fog = new THREE.FogExp2(0x8ca5a0, .025);
  worldGroup = new THREE.Group(); scene.add(worldGroup);
  camera = new THREE.OrthographicCamera(-12,12,6.75,-6.75,.1,180);
  camera.position.set(14,16,14); camera.lookAt(0,0,0);

  hemiLight = new THREE.HemisphereLight(0xb7d3cb,0x35403a,1.05); scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xffd7a2,2.1); sunLight.position.set(-12,22,8); sunLight.castShadow=true; sunLight.shadow.mapSize.set(2048,2048); sunLight.shadow.camera.left=-24; sunLight.shadow.camera.right=24; sunLight.shadow.camera.top=24; sunLight.shadow.camera.bottom=-24; sunLight.shadow.bias=-.0002; scene.add(sunLight); scene.add(sunLight.target);
  campLight = new THREE.PointLight(0xff9b56,2.1,12,2); campLight.position.set(-2,2,-1); scene.add(campLight);

  const groundMat = new THREE.MeshStandardMaterial({color:0x516b55,roughness:1});
  const tileGeo = new THREE.BoxGeometry(TILE,.14,TILE);
  const grass = new THREE.InstancedMesh(tileGeo,groundMat,WORLD*WORLD); grass.receiveShadow=true;
  const dummy=new THREE.Object3D(); let idx=0;
  for(let x=-WORLD/2;x<WORLD/2;x++) for(let z=-WORLD/2;z<WORLD/2;z++){
    const wx=x*TILE, wz=z*TILE; const pond = ((wx-5.1)/4.2)**2+((wz-3.3)/3.3)**2<1;
    dummy.position.set(wx,-.09,wz); dummy.scale.set(1,1,1); dummy.updateMatrix(); grass.setMatrixAt(idx,dummy.matrix);
    const color=new THREE.Color(pick([0x526c55,0x5a7359,0x60785d,0x4c6552,0x68795d]));
    if(Math.abs(x)<3&&Math.abs(z)<3) color.lerp(new THREE.Color(0x6c7058),.35);
    grass.setColorAt(idx,color); idx++;
    if(pond) { /* water is drawn above the terrain */ }
  }
  worldGroup.add(grass);

  // Dirt track from the shelter toward the waterline.
  const pathMat = new THREE.MeshStandardMaterial({color:0x887b5e,roughness:1});
  for(let i=0;i<13;i++){
    const z=7-i*.92, x=-2.2+Math.sin(i*.4)*.55;
    const p=new THREE.Mesh(new THREE.BoxGeometry(1.45,.035,.82),pathMat);p.position.set(x,.005,z);p.rotation.y=rand(-.12,.12);p.receiveShadow=true;worldGroup.add(p);
  }

  // Pond shader: animated caustics, depth tint and ripples.
  waterMesh = new THREE.Mesh(new THREE.CircleGeometry(1,64),new THREE.ShaderMaterial({
    uniforms:{time:{value:0},base:{value:new THREE.Color(0x28666b)},deep:{value:new THREE.Color(0x102f3b)}},
    vertexShader:`varying vec2 vUv; varying vec3 vPos; void main(){vUv=uv;vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform float time;uniform vec3 base;uniform vec3 deep;varying vec2 vUv;varying vec3 vPos;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}void main(){vec2 uv=vUv;float wave=sin(uv.x*31.0+time*1.8)*cos(uv.y*27.0-time*1.2);float caustic=pow(max(0.0,sin((uv.x+uv.y)*46.0+time*2.0)*cos((uv.x-uv.y)*35.0-time)),4.0);float edge=smoothstep(0.0,.12,min(min(uv.x,uv.y),min(1.0-uv.x,1.0-uv.y)));vec3 col=mix(deep,base,.45+wave*.08);col+=caustic*.14;col=mix(vec3(.56,.63,.52),col,edge);float foam=(1.0-smoothstep(.02,.08,edge))*0.12;col=mix(col,vec3(.72,.78,.68),foam);gl_FragColor=vec4(col,.94);}`,
    transparent:true,depthWrite:false
  })); waterMesh.rotation.x=-Math.PI/2; waterMesh.scale.set(4.25,3.35,1); waterMesh.position.set(5.1,.035,3.3); worldGroup.add(waterMesh);
  waterFoam = new THREE.Mesh(new THREE.TorusGeometry(1,.025,4,64),new THREE.MeshBasicMaterial({color:0xb9c9b2,transparent:true,opacity:.26}));waterFoam.rotation.x=Math.PI/2;waterFoam.scale.set(4.23,3.33,1);waterFoam.position.set(5.1,.06,3.3);worldGroup.add(waterFoam);

  // Sky dome, stars and moon.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{top:{value:new THREE.Color(0x344d5a)},bottom:{value:new THREE.Color(0xb0b4a0)},time:{value:0}},vertexShader:`varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`uniform vec3 top;uniform vec3 bottom;uniform float time;varying vec3 vPos;void main(){float h=normalize(vPos).y;float t=smoothstep(-.25,.72,h);vec3 col=mix(bottom,top,t);col+=vec3(.025,.015,.005)*sin(time*.04);gl_FragColor=vec4(col,1.0);}`}));scene.add(sky);sky.userData.sky=true;
  const starGeo=new THREE.BufferGeometry();const starPos=[];for(let i=0;i<320;i++){const a=Math.random()*Math.PI*2, y=rand(.15,.95), r=105;starPos.push(Math.cos(a)*r*Math.sqrt(1-y*y),y*r,Math.sin(a)*r*Math.sqrt(1-y*y));}starGeo.setAttribute('position',new THREE.Float32BufferAttribute(starPos,3));starField=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xdce8d5,size:.65,transparent:true,opacity:.7,sizeAttenuation:false}));scene.add(starField);
  const moon=new THREE.Mesh(new THREE.SphereGeometry(1.4,16,12),new THREE.MeshBasicMaterial({color:0xd6d7bb}));moon.position.set(-35,34,-48);scene.add(moon);

  cloudGroup=new THREE.Group();scene.add(cloudGroup);const cloudTex=makeCloudTexture();
  for(let i=0;i<8;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(rand(16,28),rand(5,9)),new THREE.MeshBasicMaterial({map:cloudTex,transparent:true,opacity:rand(.16,.3),depthWrite:false,side:THREE.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.set(rand(-30,30),rand(15,22),rand(-30,30));m.userData.speed=rand(.08,.22);cloudGroup.add(m);}

  createCabin(); createCampfire(); createFoliage(); createLanternPosts(); createPickups(); createEnemies(); createPlayer(); createParticles();
}

function createCabin(){
  const g=new THREE.Group();g.position.set(-5.8,0,-4.7);worldGroup.add(g);
  const wall=new THREE.Mesh(new THREE.BoxGeometry(4.2,2.5,3.2),new THREE.MeshStandardMaterial({color:0x625e4b,roughness:.94}));wall.position.y=1.25;wall.castShadow=true;wall.receiveShadow=true;g.add(wall);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(3.15,1.35,4),new THREE.MeshStandardMaterial({color:0x343f3b,roughness:1}));roof.position.y=3.05;roof.rotation.y=Math.PI/4;roof.scale.z=.78;roof.castShadow=true;g.add(roof);
  const door=new THREE.Mesh(new THREE.BoxGeometry(.8,1.8,.08),new THREE.MeshStandardMaterial({color:0x292e2a}));door.position.set(.8,.9,1.64);g.add(door);
  const winMat=new THREE.MeshBasicMaterial({color:0xc58c54});for(const x of [-1.15,1.7]){const win=new THREE.Mesh(new THREE.BoxGeometry(.62,.6,.09),winMat);win.position.set(x,1.45,1.65);g.add(win);}
  const porch=new THREE.Mesh(new THREE.BoxGeometry(2.1,.16,1.2),new THREE.MeshStandardMaterial({color:0x746b55}));porch.position.set(.8,.08,2.1);porch.receiveShadow=true;g.add(porch);
  const lamp=new THREE.PointLight(0xe7ad70,.65,5);lamp.position.set(1.5,2.0,2.1);g.add(lamp);
  const chimney=new THREE.Mesh(new THREE.BoxGeometry(.5,1.3,.55),new THREE.MeshStandardMaterial({color:0x4d5147}));chimney.position.set(-1.25,3.1,-.4);chimney.castShadow=true;g.add(chimney);
  game.obstacles.push({x:-5.8,z:-4.7,r:2.35});
}

function createCampfire(){
  campfire=new THREE.Group();campfire.position.set(-2,0,-1);worldGroup.add(campfire);
  const stoneMat=new THREE.MeshStandardMaterial({color:0x777666,roughness:1});
  for(let i=0;i<9;i++){const a=i/9*Math.PI*2;const s=new THREE.Mesh(new THREE.DodecahedronGeometry(.25,0),stoneMat);s.position.set(Math.cos(a)*.68,.16,Math.sin(a)*.68);s.scale.y=.6;s.castShadow=true;campfire.add(s);}
  const logMat=new THREE.MeshStandardMaterial({color:0x4a3025,roughness:1});for(let i=0;i<2;i++){const log=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,1.05,6),logMat);log.rotation.z=Math.PI/2;log.rotation.y=i*Math.PI/2;log.position.y=.25;log.castShadow=true;campfire.add(log);}
  const flameTex=createCanvasTexture((ctx,w,h)=>{ctx.clearRect(0,0,w,h);for(let i=0;i<20;i++){ctx.fillStyle=`rgba(255,${Math.floor(rand(105,205))},${Math.floor(rand(45,100))},${rand(.12,.5)})`;ctx.beginPath();ctx.ellipse(rand(12,52),rand(12,60),rand(3,9),rand(7,18),rand(-.5,.5),0,Math.PI*2);ctx.fill();}},64,72);
  const flame=new THREE.Mesh(new THREE.PlaneGeometry(1.25,1.5),new THREE.MeshBasicMaterial({map:flameTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));flame.position.y=.95;flame.userData.flame=true;campfire.add(flame);
  const core=new THREE.Mesh(new THREE.SphereGeometry(.26,8,6),new THREE.MeshBasicMaterial({color:0xffa052}));core.position.y=.45;campfire.add(core);
  campLight.position.set(-2,1.4,-1);
  game.obstacles.push({x:-2,z:-1,r:1.0});
}

function createTree(x,z,scale=1){
  const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);worldGroup.add(g);
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.17,.28,2.1,6),new THREE.MeshStandardMaterial({color:0x514538,roughness:1}));trunk.position.y=1.05;trunk.castShadow=true;trunk.receiveShadow=true;g.add(trunk);
  const leafColors=[0x294b42,0x355a49,0x3e624c,0x45664f];
  for(let i=0;i<3;i++){const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(rand(1.0,1.35),1),new THREE.MeshStandardMaterial({color:pick(leafColors),roughness:1,flatShading:true}));crown.position.set(rand(-.25,.25),2.25+i*.55,rand(-.2,.2));crown.scale.set(1,rand(.8,1.25),1);crown.castShadow=true;g.add(crown);}
  const moss=new THREE.Mesh(new THREE.IcosahedronGeometry(.45,0),new THREE.MeshStandardMaterial({color:0x6a7950,roughness:1}));moss.position.set(.35,.4,.1);g.add(moss);
  game.obstacles.push({x,z,r:.58*scale});
}

function createFoliage(){
  for(let i=0;i<65;i++){
    let x=rand(-16,16),z=rand(-16,16);const d=Math.hypot(x-5.1,z-3.3);if(d<5.3||Math.hypot(x,z)<3.5|| (x<-3&&x>-8&&z<-2&&z>-8))continue;
    createTree(x,z,rand(.75,1.35));
  }
  const shrubMat=new THREE.MeshStandardMaterial({color:0x6f8051,roughness:1,flatShading:true});
  for(let i=0;i<105;i++){
    const x=rand(-15,15),z=rand(-15,15);if(Math.hypot(x-5.1,z-3.3)<4.8||Math.hypot(x,z)<3)continue;
    const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(rand(.12,.32),0),shrubMat);bush.position.set(x,.18,z);bush.scale.y=.65;bush.castShadow=true;worldGroup.add(bush);
  }
  for(let i=0;i<14;i++){
    const x=rand(-13,13),z=rand(-13,13);if(Math.hypot(x,z)<4)continue;
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(.04,.06,.25,5),new THREE.MeshStandardMaterial({color:0xe0d4ad}));stem.position.set(x,.16,z);worldGroup.add(stem);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(.2,8,5),new THREE.MeshStandardMaterial({color:pick([0x9c5651,0xd0a65f,0x8c7ca4]),emissive:0x20100d,roughness:.75}));cap.position.set(x,.32,z);cap.scale.y=.55;worldGroup.add(cap);
  }
}

function createLanternPosts(){
  const positions=[[-8,1],[-8,8],[3,-8],[11,-6],[11,9]];
  positions.forEach(([x,z])=>{
    const g=new THREE.Group();g.position.set(x,0,z);worldGroup.add(g);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.06,.09,2.4,5),new THREE.MeshStandardMaterial({color:0x3c4640,roughness:.7}));pole.position.y=1.2;pole.castShadow=true;g.add(pole);
    const head=new THREE.Mesh(new THREE.BoxGeometry(.48,.32,.48),new THREE.MeshStandardMaterial({color:0x4c5145,emissive:0x4d3720,emissiveIntensity:.55}));head.position.y=2.45;g.add(head);
    const light=new THREE.PointLight(0xffcf8b,.6,6,2);light.position.y=2.3;g.add(light);
  });
}

function createPickup(x,z,type,id){
  const g=new THREE.Group();g.position.set(x,0,z);worldGroup.add(g);
  let mesh;
  if(type==='shard'){
    mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.42,0),new THREE.MeshStandardMaterial({color:0x9ee6d6,emissive:0x2a9986,emissiveIntensity:1.25,roughness:.25,metalness:.15}));mesh.position.y=.65;mesh.castShadow=true;
    const light=new THREE.PointLight(0x74e5d1,.75,4);light.position.y=.65;g.add(light);
  }else{
    mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(.22,0),new THREE.MeshStandardMaterial({color:0xc56d63,emissive:0x3a0c0c,roughness:.55}));mesh.position.y=.35;mesh.castShadow=true;
  }
  g.add(mesh);const ring=new THREE.Mesh(new THREE.TorusGeometry(.48,.025,4,18),new THREE.MeshBasicMaterial({color:type==='shard'?0x9ee6d6:0xd3b77b,transparent:true,opacity:.55}));ring.rotation.x=Math.PI/2;ring.position.y=.1;g.add(ring);
  game.pickups.push({id,type,x,z,group:g,mesh,active:true});
}
function createPickups(){
  createPickup(7.5,-4.8,'shard','shard-a');createPickup(-10,5.5,'shard','shard-b');createPickup(10.8,9.2,'shard','shard-c');
  createPickup(-10,-1,'berry','berry-a');createPickup(2,-10,'berry','berry-b');createPickup(12,0,'berry','berry-c');
}

function createEnemy(x,z,id){
  const maps=makeSpriteMaps('enemy');const mat=new THREE.MeshStandardMaterial({map:maps.map,normalMap:maps.normalMap,emissiveMap:maps.emissiveMap,emissive:new THREE.Color(0x72cbbb),emissiveIntensity:.55,transparent:true,alphaTest:.08,roughness:1,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.05,1.62),mat);mesh.position.set(x,.84,z);mesh.castShadow=false;worldGroup.add(mesh);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.45,12),new THREE.MeshBasicMaterial({color:0x10191a,transparent:true,opacity:.42,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.set(x,.025,z);worldGroup.add(shadow);
  game.enemies.push({id,x,z,mesh,shadow,hp:3,maxHp:3,attackCd:rand(.5,1.5),path:[],pathAt:0,stun:0,flash:0,alive:true,alert:false});
}
function createEnemies(){createEnemy(-11,-8,'strayed-1');createEnemy(12,-10,'strayed-2');createEnemy(11,13,'strayed-3');}

function createPlayer(){
  const maps=makeSpriteMaps('player');const mat=new THREE.MeshStandardMaterial({map:maps.map,normalMap:maps.normalMap,emissiveMap:maps.emissiveMap,emissive:new THREE.Color(0x2a100d),emissiveIntensity:.45,transparent:true,alphaTest:.08,roughness:1,side:THREE.DoubleSide});
  playerMesh=new THREE.Mesh(new THREE.PlaneGeometry(.92,1.42),mat);playerMesh.position.set(0,.75,0);worldGroup.add(playerMesh);
  playerShadow=new THREE.Mesh(new THREE.CircleGeometry(.38,14),new THREE.MeshBasicMaterial({color:0x0a1213,transparent:true,opacity:.48,depthWrite:false}));playerShadow.rotation.x=-Math.PI/2;playerShadow.position.set(0,.022,0);worldGroup.add(playerShadow);
  lanternLight=new THREE.PointLight(0xffd69b,0,6,2);lanternLight.position.set(0,1.0,0);worldGroup.add(lanternLight);
}

function createParticles(){
  const geo=new THREE.BufferGeometry();const count=180;const positions=new Float32Array(count*3);const velocities=[];
  for(let i=0;i<count;i++){positions[i*3]=rand(-18,18);positions[i*3+1]=rand(.3,10);positions[i*3+2]=rand(-18,18);velocities.push(new THREE.Vector3(rand(-.4,.4),rand(-.2,.25),rand(-.4,.4)));}
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));const points=new THREE.Points(geo,new THREE.PointsMaterial({color:0xc7d9c7,size:.035,transparent:true,opacity:.48,depthWrite:false}));worldGroup.add(points);game.dust={points,velocities};
  const rainCount=1100;const rgeo=new THREE.BufferGeometry();const rpos=new Float32Array(rainCount*3);for(let i=0;i<rainCount;i++){rpos[i*3]=rand(-24,24);rpos[i*3+1]=rand(0,20);rpos[i*3+2]=rand(-24,24);}rgeo.setAttribute('position',new THREE.BufferAttribute(rpos,3));const rain=new THREE.Points(rgeo,new THREE.PointsMaterial({color:0x9cbcc0,size:.055,transparent:true,opacity:.0,depthWrite:false}));worldGroup.add(rain);game.rain={points:rain,positions:rpos,count:rainCount};
  const snowGeo=new THREE.BufferGeometry();const spos=new Float32Array(280*3);for(let i=0;i<280;i++){spos[i*3]=rand(-22,22);spos[i*3+1]=rand(0,16);spos[i*3+2]=rand(-22,22);}snowGeo.setAttribute('position',new THREE.BufferAttribute(spos,3));const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:0xe4eee7,size:.07,transparent:true,opacity:0,depthWrite:false}));worldGroup.add(snow);game.snow={points:snow,positions:spos,count:280};
}

function setupAudio(){
  try{
    const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
    const ctx=new Ctx();const master=ctx.createGain();master.gain.value=settings.master;master.connect(ctx.destination);
    const ambient=ctx.createGain();ambient.gain.value=settings.ambient*.18;ambient.connect(master);
    const music=ctx.createGain();music.gain.value=settings.music*.16;music.connect(master);
    const sfx=ctx.createGain();sfx.gain.value=settings.sfx*.55;sfx.connect(master);
    const windBuf=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const data=windBuf.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.25;
    const wind=ctx.createBufferSource();wind.buffer=windBuf;wind.loop=true;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=380;const windGain=ctx.createGain();windGain.gain.value=.28;wind.connect(filter);filter.connect(windGain);windGain.connect(ambient);wind.start();
    const osc1=ctx.createOscillator(),osc2=ctx.createOscillator();osc1.type='sine';osc2.type='triangle';osc1.frequency.value=110;osc2.frequency.value=164.81;const mg=ctx.createGain();mg.gain.value=.16;osc1.connect(mg);osc2.connect(mg);mg.connect(music);osc1.start();osc2.start();
    const rainGain=ctx.createGain();rainGain.gain.value=0;rainGain.connect(ambient);const rainSource=ctx.createBufferSource();rainSource.buffer=windBuf;rainSource.loop=true;const rainFilter=ctx.createBiquadFilter();rainFilter.type='lowpass';rainFilter.frequency.value=2200;rainSource.connect(rainFilter);rainFilter.connect(rainGain);rainSource.start();
    audio={ctx,master,ambient,music,sfx,windGain,rainGain,osc1,osc2,mg};
  }catch(e){console.warn('Audio unavailable',e);}
}
function sound(type){
  if(!audio||audio.ctx.state==='suspended')return;const ctx=audio.ctx;const o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(audio.sfx);const now=ctx.currentTime;
  const cfg={pulse:[520,180,.22,'sine'],hit:[170,70,.14,'triangle'],pickup:[720,1120,.22,'sine'],hurt:[110,55,.28,'sawtooth'],roll:[280,90,.16,'triangle'],interact:[390,590,.16,'sine'],step:[85,55,.045,'triangle'],complete:[480,960,.6,'sine']}[type]||[330,220,.12,'sine'];
  o.type=cfg[3];o.frequency.setValueAtTime(cfg[0],now);o.frequency.exponentialRampToValueAtTime(Math.max(25,cfg[1]),now+cfg[2]);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.28,now+.015);g.gain.exponentialRampToValueAtTime(.0001,now+cfg[2]);o.start(now);o.stop(now+cfg[2]+.02);
}

function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');game.lastToast=2.2;}
function damageNumber(x,z,text){const p=new THREE.Vector3(x,1.5,z).project(camera);const el=document.createElement('div');el.className='damage-number';el.textContent=text;el.style.left=`${(p.x*.5+.5)*window.innerWidth}px`;el.style.top=`${(-p.y*.5+.5)*window.innerHeight}px`;ui.damage.appendChild(el);setTimeout(()=>el.remove(),850);}
function updateBars(){
  ui.health.style.width=`${game.health}%`;ui.stamina.style.width=`${game.stamina}%`;ui.oxygen.style.width=`${game.oxygen}%`;
  ui.healthText.textContent=Math.round(game.health);ui.staminaText.textContent=Math.round(game.stamina);ui.oxygenText.textContent=Math.round(game.oxygen);
  ui.berries.textContent=game.berries;ui.shards.textContent=game.shards;ui.invBerries.textContent=`${game.berries} available`;ui.invShards.textContent=`${game.shards} recovered`;
  ui.objectiveCount.textContent=`${Math.min(game.shards,3)} / 3`;ui.objectiveFill.style.width=`${Math.min(game.shards,3)/3*100}%`;
  if(game.objectiveDone){ui.objectiveTitle.textContent='Signal restored';ui.objectiveCopy.textContent='The relay has answered. The clearing is quiet again.';}else if(game.shards>=3){ui.objectiveTitle.textContent='Return to the campfire';ui.objectiveCopy.textContent='Bring the three fragments back to the warm light.';}else{ui.objectiveTitle.textContent='Gather the lost lights';ui.objectiveCopy.textContent='Find 3 luminous fragments scattered around the clearing.';}
}

function updateMinimap(){
  const ctx=minimapCtx,w=144,h=144;ctx.clearRect(0,0,w,h);ctx.fillStyle='#172725';ctx.fillRect(0,0,w,h);
  const scale=4.4,ox=w/2-game.player.x*scale,oy=h/2-game.player.z*scale;
  for(let x=-16;x<=16;x++)for(let z=-16;z<=16;z++){const px=ox+x*TILE*scale,pz=oy+z*TILE*scale;const d=Math.hypot(x*TILE-game.player.x,z*TILE-game.player.z);if(d<8)game.discovered.add(`${x},${z}`);if(px<0||px>w||pz<0||pz>h)continue;if(game.discovered.has(`${x},${z}`)){ctx.fillStyle=((x+z)%4===0)?'#516b53':'#344c42';ctx.fillRect(px,pz,3,3);}}
  ctx.fillStyle='#2b7274';ctx.beginPath();ctx.ellipse(ox+5.1*scale,oy+3.3*scale,4.1*scale,3.1*scale,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#a17f54';ctx.fillRect(ox-5.8*scale-4,oy-4.7*scale-4,8,8);ctx.fillStyle='#e1b97b';ctx.beginPath();ctx.arc(ox-2*scale,oy-1*scale,3,0,Math.PI*2);ctx.fill();
  game.pickups.forEach(p=>{if(!p.active||p.type!=='shard')return;const px=ox+p.x*scale,pz=oy+p.z*scale;ctx.fillStyle='#9de6d2';ctx.fillRect(px-2,pz-2,4,4);});
  ctx.fillStyle='#d2c28f';ctx.beginPath();ctx.arc(w/2,h/2,3.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#10191a';ctx.lineWidth=1;ctx.stroke();
  ctx.strokeStyle='rgba(221,231,211,.3)';ctx.strokeRect(.5,.5,w-1,h-1);
}

function setWeather(index){
  game.weatherIndex=index%5;game.weather=['OVERCAST','RAIN','STORM','MIST','SNOW'][game.weatherIndex];
  showToast(`WEATHER SHIFT · ${game.weather}`);
  if(audio){const v=game.weather==='RAIN'?.35:game.weather==='STORM'?.55:0;audio.rainGain.gain.setTargetAtTime(v*settings.ambient,audio.ctx.currentTime,.8);}
}
function updateWeather(dt){
  const rain=game.weather==='RAIN'||game.weather==='STORM';const snow=game.weather==='SNOW';game.rain.points.material.opacity=lerp(game.rain.points.material.opacity,rain?(game.weather==='STORM'?.78:.45):0,dt*1.5);game.snow.points.material.opacity=lerp(game.snow.points.material.opacity,snow?.8:0,dt*1.5);
  const rp=game.rain.positions,sp=game.snow.positions;
  for(let i=0;i<game.rain.count;i++){let k=i*3;rp[k]-=dt*(game.weather==='STORM'?2.2:1.2);rp[k+1]-=dt*(game.weather==='STORM'?18:12);rp[k+2]-=dt*(game.weather==='STORM'?2.8:1.2);if(rp[k+1]<0){rp[k]=rand(-24,24);rp[k+1]=rand(12,22);rp[k+2]=rand(-24,24);}}
  game.rain.points.geometry.attributes.position.needsUpdate=true;
  for(let i=0;i<game.snow.count;i++){let k=i*3;sp[k]+=Math.sin(game.time+i)*dt*.3;sp[k+1]-=dt*1.2;sp[k+2]+=dt*.15;if(sp[k+1]<0){sp[k]=rand(-22,22);sp[k+1]=rand(12,18);sp[k+2]=rand(-22,22);}}
  game.snow.points.geometry.attributes.position.needsUpdate=true;
  const mist=game.weather==='MIST';const storm=game.weather==='STORM';scene.fog.density=lerp(scene.fog.density,mist?.052:storm?.032:rain?.028:snow?.023:.021,dt*.7);
  const tint=game.weather==='STORM'?0x586d72:game.weather==='MIST'?0x8fa7a0:game.weather==='SNOW'?0xaab9b8:0x829b99;
  scene.fog.color.lerp(new THREE.Color(tint),dt*.4);
  if(game.weather==='STORM'){sunLight.intensity=lerp(sunLight.intensity,.55,dt*.3);}else{sunLight.intensity=lerp(sunLight.intensity,game.dayTime<.2||game.dayTime>.78?.55:1.8,dt*.15);}
}

function updateDayNight(dt){
  game.dayTime=(game.dayTime+dt/420)%1;
  const phase=Math.sin(game.dayTime*Math.PI*2-Math.PI/2)*.5+.5;
  const night=1-phase;
  const skyTop=new THREE.Color(0x344e5b).lerp(new THREE.Color(0x111b2c),night*.9);
  const skyBottom=new THREE.Color(0xb6b6a0).lerp(new THREE.Color(0x273a44),night*.88);
  const sky=scene.children.find(o=>o.userData.sky);if(sky){sky.material.uniforms.top.value.copy(skyTop);sky.material.uniforms.bottom.value.copy(skyBottom);sky.material.uniforms.time.value=game.time;}
  hemiLight.intensity=lerp(.25,1.15,phase);hemiLight.color.set(0x9db9c2).lerp(new THREE.Color(0xb7d3cb),phase);hemiLight.groundColor.set(0x25303b).lerp(new THREE.Color(0x35403a),phase);
  sunLight.intensity=lerp(.22,2.0,phase);sunLight.color.set(0x8ca8c1).lerp(new THREE.Color(0xffd7a2),phase);sunLight.position.set(Math.cos(game.dayTime*Math.PI*2)*24,6+phase*23,Math.sin(game.dayTime*Math.PI*2)*18);
  starField.material.opacity=night*.8;campLight.intensity=1.3+Math.sin(game.time*6)*.2;campLight.distance=11;
  const mins=Math.floor(game.dayTime*24*60);ui.clock.textContent=`${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`;
}

function isWater(x,z){return ((x-5.1)/4.15)**2+((z-3.3)/3.25)**2<1;}
function collides(x,z){
  for(const o of game.obstacles){const d=Math.hypot(x-o.x,z-o.z);if(d<o.r+.34)return true;}
  return false;
}
function movePlayer(dt){
  const p=game.player;let ix=(game.keys.KeyD||game.keys.ArrowRight?1:0)-(game.keys.KeyA||game.keys.ArrowLeft?1:0)+game.moveTouch.x;
  let iz=(game.keys.KeyW||game.keys.ArrowUp?1:0)-(game.keys.KeyS||game.keys.ArrowDown?1:0)-game.moveTouch.y;
  const len=Math.hypot(ix,iz);if(len>1){ix/=len;iz/=len;}
  const right=new THREE.Vector3(Math.cos(game.cameraYaw),0,-Math.sin(game.cameraYaw));const forward=new THREE.Vector3(-Math.sin(game.cameraYaw),0,-Math.cos(game.cameraYaw));
  const dir=right.multiplyScalar(ix).add(forward.multiplyScalar(iz));
  p.moving=dir.lengthSq()>.01;
  const inWater=isWater(p.x,p.z);const speed=(p.roll>0?9.2:inWater?2.0:4.2)*(game.lantern?.9:1);
  if(p.roll<=0){const accel=p.moving?22:18;p.vx=lerp(p.vx,dir.x*speed,Math.min(1,accel*dt));p.vz=lerp(p.vz,dir.z*speed,Math.min(1,accel*dt));}
  let nx=p.x+p.vx*dt,nz=p.z+p.vz*dt;
  if(p.roll>0){p.roll=Math.max(0,p.roll-dt);nx=p.x+p.rollDir.x*9.2*dt;nz=p.z+p.rollDir.z*9.2*dt;p.vx=p.rollDir.x*4;p.vz=p.rollDir.z*4;}
  if(!collides(nx,p.z))p.x=clamp(nx,-16,16);else p.vx=0;
  if(!collides(p.x,nz))p.z=clamp(nz,-16,16);else p.vz=0;
  if(!p.moving&&p.roll<=0){p.vx*=Math.pow(.08,dt);p.vz*=Math.pow(.08,dt);}
  if(p.invuln>0)p.invuln-=dt;if(p.attackCooldown>0)p.attackCooldown-=dt;if(p.attack>0)p.attack-=dt;if(p.hurt>0)p.hurt-=dt;
  if(p.moving&&p.roll<=0){p.step+=dt*(inWater?4:7);if(p.step>1){p.step=0;if(Math.random()<.35)sound('step');}}
  if(p.roll<=0&&p.stamina<100)p.stamina=clamp(p.stamina+dt*15,0,100);
  if(inWater){p.oxygen=clamp(p.oxygen-dt*13,0,100);p.stamina=clamp(p.stamina-dt*2,0,100);if(p.oxygen<=0){p.health=clamp(p.health-dt*8,0,100);if(p.health<=0)respawn();}}
  else p.oxygen=clamp(p.oxygen+dt*28,0,100);
  if(p.hurt>0)playerMesh.material.emissiveIntensity=1.5;else playerMesh.material.emissiveIntensity=game.lantern?.9:.45;
  playerMesh.position.set(p.x,.75+(p.moving?Math.sin(game.time*12)*.035:0),p.z);playerShadow.position.set(p.x,.022,p.z);playerShadow.scale.setScalar(p.roll>0?.8:1);
  playerMesh.rotation.y=Math.atan2(camera.position.x-p.x,camera.position.z-p.z);
  lanternLight.position.set(p.x,.9,p.z);lanternLight.intensity=game.lantern?1.3:0;
  if(inWater)ui.hint.textContent='The water is cold. Find the bank.';
}

function doRoll(){const p=game.player;if(!game.started||game.paused||p.roll>0||p.stamina<24)return;let d=new THREE.Vector3(p.vx,0,p.vz);if(d.lengthSq()<.1){d.set(-Math.sin(game.cameraYaw),0,-Math.cos(game.cameraYaw));}d.normalize();p.rollDir.copy(d);p.roll=.42;p.invuln=.48;p.stamina-=24;sound('roll');game.shakeTime=.12;game.shakePower=.12;}
function doPulse(){const p=game.player;if(!game.started||game.paused||p.attackCooldown>0)return;p.attackCooldown=.42;p.attack=.22;sound('pulse');
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.1,.055,5,32),new THREE.MeshBasicMaterial({color:0x9be2d0,transparent:true,opacity:.9}));ring.rotation.x=Math.PI/2;ring.position.set(p.x,.25,p.z);worldGroup.add(ring);game.particles.push({mesh:ring,life:.42,max:.42,kind:'ring'});
  for(const e of game.enemies){if(!e.alive)continue;const d=Math.hypot(e.x-p.x,e.z-p.z);if(d<2.35){e.hp--;e.stun=.55;e.flash=.18;game.hitstop=.055;const dir=new THREE.Vector3(e.x-p.x,0,e.z-p.z).normalize();e.x+=dir.x*.55;e.z+=dir.z*.55;e.mesh.position.set(e.x,.84,e.z);damageNumber(e.x,e.z,'-1');sound('hit');if(e.hp<=0){e.alive=false;e.mesh.visible=false;e.shadow.visible=false;showToast('A strayed one fades into the mist.');createPickup(e.x,e.z,'shard',`echo-${e.id}`);}}}
}
function useBerry(){if(game.berries<=0){showToast('No berries left.');return;}if(game.health>=100){showToast('Vitality is already full.');return;}game.berries--;game.health=clamp(game.health+32,0,100);sound('pickup');showToast('Wild berry used · vitality restored.');updateBars();}
function toggleLantern(){game.lantern=!game.lantern;showToast(game.lantern?'Field lantern on.':'Field lantern off.');sound('interact');}
function interact(){
  if(!game.started||game.paused)return;const p=game.player;
  const candidates=game.pickups.filter(x=>x.active).map(x=>({type:'pickup',item:x,d:Math.hypot(x.x-p.x,x.z-p.z)})).filter(x=>x.d<1.65).sort((a,b)=>a.d-b.d);
  if(candidates.length){const item=candidates[0].item;item.active=false;item.group.visible=false;if(item.type==='shard'){game.shards++;showToast('Luminous fragment recovered.');sound('pickup');}else{game.berries++;showToast('Wild berries gathered.');sound('pickup');}updateBars();saveGame();return;}
  const dCamp=Math.hypot(p.x+2,p.z+1);
  if(dCamp<2.25){if(game.shards>=3&&!game.objectiveDone){game.objectiveDone=true;game.ended=true;ui.end.classList.remove('hidden');sound('complete');showToast('The relay answers.');saveGame();}else if(game.shards<3){showToast(`The campfire waits. ${3-game.shards} fragment${3-game.shards===1?'':'s'} still missing.`);sound('interact');}else showToast('The fire keeps its quiet watch.');return;}
  const dCabin=Math.hypot(p.x+5.8,p.z+4.7);if(dCabin<3.3){showToast('An empty shelter. Someone left in a hurry.');sound('interact');return;}
  showToast('Nothing close enough to interact with.');
}
function respawn(){game.health=100;game.player.x=-2;game.player.z=-1;game.player.vx=0;game.player.vz=0;game.player.oxygen=100;showToast('You wake beside the campfire.');updateBars();}
function takeDamage(amount){const p=game.player;if(p.invuln>0)return;p.invuln=.9;p.hurt=.3;game.health=clamp(game.health-amount,0,100);game.shakeTime=.22;game.shakePower=.45*settings.shake;sound('hurt');if(game.health<=0)respawn();updateBars();}

function aStar(startX,startZ,endX,endZ){
  const toKey=(x,z)=>`${x},${z}`;const sx=Math.round(startX/TILE),sz=Math.round(startZ/TILE),ex=Math.round(endX/TILE),ez=Math.round(endZ/TILE);
  const open=[{x:sx,z:sz,g:0,f:Math.abs(ex-sx)+Math.abs(ez-sz)}],came=new Map(),cost=new Map([[toKey(sx,sz),0]]),closed=new Set();
  const dirs=[[1,0],[-1,0],[0,1],[0,-1]];let loops=0;
  while(open.length&&loops++<260){open.sort((a,b)=>a.f-b.f);const cur=open.shift(),ck=toKey(cur.x,cur.z);if(cur.x===ex&&cur.z===ez){const path=[];let k=ck;while(came.has(k)){const [x,z]=k.split(',').map(Number);path.unshift({x:x*TILE,z:z*TILE});k=came.get(k);}return path;}
    if(closed.has(ck))continue;closed.add(ck);
    for(const [dx,dz] of dirs){const nx=cur.x+dx,nz=cur.z+dz,nk=toKey(nx,nz);if(Math.abs(nx)>14||Math.abs(nz)>14||closed.has(nk))continue;const wx=nx*TILE,wz=nz*TILE;if(collides(wx,wz))continue;const ng=cur.g+1;if(ng<(cost.get(nk)??Infinity)){came.set(nk,ck);cost.set(nk,ng);open.push({x:nx,z:nz,g:ng,f:ng+Math.abs(ex-nx)+Math.abs(ez-nz)});}}
  }return [];
}
function updateEnemies(dt){
  const p=game.player;
  for(const e of game.enemies){if(!e.alive)continue;e.attackCd-=dt;if(e.stun>0){e.stun-=dt;e.mesh.material.emissiveIntensity=1.4;continue;}e.mesh.material.emissiveIntensity=e.flash>0?1.5:.55;e.flash=Math.max(0,e.flash-dt);
    const d=Math.hypot(e.x-p.x,e.z-p.z);if(d<13){e.alert=true;if(e.pathAt<=0){e.path=aStar(e.x,e.z,p.x,p.z);e.pathAt=1.1+Math.random()*.35;}e.pathAt-=dt;
      if(d>1.35){let target=e.path[0];if(target&&Math.hypot(target.x-e.x,target.z-e.z)<.5){e.path.shift();target=e.path[0];}if(target){const dx=target.x-e.x,dz=target.z-e.z,l=Math.hypot(dx,dz)||1;e.x+=dx/l*dt*1.6;e.z+=dz/l*dt*1.6;}else{e.x+=(p.x-e.x)/d*dt*1.5;e.z+=(p.z-e.z)/d*dt*1.5;}}
      else if(e.attackCd<=0){e.attackCd=1.55;takeDamage(12);const dx=(p.x-e.x)/(d||1),dz=(p.z-e.z)/(d||1);p.vx+=dx*2.6;p.vz+=dz*2.6;}
    }
    e.mesh.position.set(e.x,.84+Math.sin(game.time*4+e.x)*.04,e.z);e.shadow.position.set(e.x,.025,e.z);e.mesh.rotation.y=Math.atan2(camera.position.x-e.x,camera.position.z-e.z);
  }
}

function updatePickups(dt){for(const p of game.pickups){if(!p.active)continue;p.mesh.rotation.y+=dt*.7;p.mesh.position.y=(p.type==='shard'?.65:.35)+Math.sin(game.time*2.3+p.x)*.08;p.group.children.forEach(c=>{if(c.geometry?.type==='TorusGeometry')c.rotation.z+=dt*.6;});}}
function updateParticles(dt){
  const d=game.dust;const pos=d.points.geometry.attributes.position;for(let i=0;i<d.velocities.length;i++){const v=d.velocities[i];pos.array[i*3]+=v.x*dt;pos.array[i*3+1]+=v.y*dt;pos.array[i*3+2]+=v.z*dt;if(pos.array[i*3+1]<.15||pos.array[i*3+1]>9) v.y*=-1;}pos.needsUpdate=true;
  for(let i=game.particles.length-1;i>=0;i--){const p=game.particles[i];p.life-=dt;if(p.kind==='ring'){const t=1-p.life/p.max;p.mesh.scale.setScalar(1+t*2.5);p.mesh.material.opacity=p.life/p.max;}if(p.life<=0){worldGroup.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();game.particles.splice(i,1);}}
  campfire.children.forEach(c=>{if(c.userData.flame){c.rotation.y=-camera.rotation.y;c.scale.y=1+Math.sin(game.time*11)*.09;}});
}

function updateCamera(dt){
  const p=game.player;const yaw=game.cameraYaw;const target=new THREE.Vector3(p.x,0,p.z);const offset=new THREE.Vector3(Math.sin(yaw)*game.cameraDistance,game.cameraHeight,Math.cos(yaw)*game.cameraDistance);
  const desired=target.clone().add(offset);camera.position.lerp(desired,1-Math.pow(.0007,dt));camera.lookAt(target.x,target.y+.2,target.z);
  if(game.shakeTime>0){game.shakeTime=Math.max(0,game.shakeTime-dt);const power=game.shakePower*settings.shake;camera.position.x+=rand(-power,power);camera.position.y+=rand(-power,power);camera.lookAt(target.x,target.y+.2,target.z);}
  playerMesh.rotation.y=Math.atan2(camera.position.x-p.x,camera.position.z-p.z);
  game.enemies.forEach(e=>{if(e.alive)e.mesh.rotation.y=Math.atan2(camera.position.x-e.x,camera.position.z-e.z);});
}

function updateContext(){
  const p=game.player;let best=1.65,txt='Explore the clearing';
  for(const x of game.pickups){if(!x.active)continue;const d=Math.hypot(x.x-p.x,x.z-p.z);if(d<best){best=d;txt=x.type==='shard'?'Recover luminous fragment':'Gather wild berries';}}
  if(Math.hypot(p.x+2,p.z+1)<2.25){txt=game.shards>=3?'Restore the relay':'Return to the campfire';}
  else if(Math.hypot(p.x+5.8,p.z+4.7)<3.3)txt='Inspect the abandoned shelter';
  ui.hint.textContent=txt;
}

function toggleInventory(){ui.inventory.classList.toggle('hidden');game.paused=!ui.inventory.classList.contains('hidden');}
function toggleSettings(){ui.settings.classList.toggle('hidden');game.paused=!ui.settings.classList.contains('hidden');if(game.paused)ui.pause.classList.add('hidden');}
function pauseGame(){if(!game.started||game.ended)return;game.paused=true;ui.pause.classList.remove('hidden');}
function resumeGame(){game.paused=false;ui.pause.classList.add('hidden');ui.settings.classList.add('hidden');ui.inventory.classList.add('hidden');}
function selectSlot(n){game.selectedSlot=n;document.querySelectorAll('.slot').forEach(x=>x.classList.toggle('selected',Number(x.dataset.slot)===n));if(n===2)ui.hint.textContent='Press E to gather · click to use berry';}
function saveGame(){if(!settings.autosave)return;try{localStorage.setItem('beyondVeilSave',JSON.stringify({health:game.health,berries:game.berries,shards:game.shards,collected:game.pickups.filter(p=>!p.active).map(p=>p.id),objectiveDone:game.objectiveDone}));}catch(e){}}
function loadGame(){try{const s=JSON.parse(localStorage.getItem('beyondVeilSave')||'null');if(!s)return;game.health=s.health??100;game.berries=s.berries??2;game.shards=s.shards??0;game.objectiveDone=!!s.objectiveDone;for(const p of game.pickups){if(s.collected?.includes(p.id)){p.active=false;p.group.visible=false;}}}catch(e){}}

function startGame(){
  if(game.started)return;game.started=true;ui.start.classList.add('hidden');ui.hud.classList.remove('hidden');if(!audio){setupAudio();}if(audio&&audio.ctx.state==='suspended')audio.ctx.resume();loadGame();updateBars();updateMinimap();showToast('The relay is silent. Find the three lights.');
  if(window.matchMedia('(pointer:coarse)').matches)$('mobile-controls').classList.remove('hidden');
}

function updateAudio(){if(!audio)return;const t=audio.ctx.currentTime;audio.master.gain.setTargetAtTime(settings.master,t,.1);audio.music.gain.setTargetAtTime(settings.music*.16,t,.1);audio.ambient.gain.setTargetAtTime(settings.ambient*.18,t,.1);audio.sfx.gain.setTargetAtTime(settings.sfx*.55,t,.1);}
function bindSettings(){
  const bindRange=(id,key,out,suffix='%')=>{$(id).addEventListener('input',e=>{settings[key]=Number(e.target.value)/(id==='pixel-scale'||id==='fps-cap'?1:100);if(id==='pixel-scale')settings.pixelScale=Number(e.target.value);if(id==='fps-cap')settings.fps=Number(e.target.value);$(out).textContent=`${e.target.value}${suffix}`;if(id==='pixel-scale')rebuildRenderTarget();if(['master-volume','music-volume','ambient-volume','sfx-volume'].includes(id))updateAudio();if(id==='text-size'){settings.textSize=Number(e.target.value);document.documentElement.style.fontSize=`${settings.textSize}%`;}});};
  bindRange('pixel-scale','pixelScale','pixel-output','×');bindRange('text-size','textSize','text-output','%');
  bindRange('master-volume','master','master-output');bindRange('music-volume','music','music-output');bindRange('ambient-volume','ambient','ambient-output');bindRange('sfx-volume','sfx','sfx-output');bindRange('shake-intensity','shake','shake-output');
  $('fps-cap').addEventListener('change',e=>{settings.fps=Number(e.target.value);$('fps-output').textContent=`${settings.fps} FPS`;});
  const toggle=(id,key,fn)=>$(id).addEventListener('change',e=>{settings[key]=e.target.checked;if(fn)fn();});
  toggle('crt-toggle','crt',()=> $('scanlines').style.display=settings.crt?'block':'none');toggle('bloom-toggle','bloom',()=>postMaterial.uniforms.bloomOn.value=settings.bloom?1:0);toggle('tilt-toggle','tilt',()=>postMaterial.uniforms.tiltOn.value=settings.tilt?1:0);toggle('contrast-toggle','contrast',()=>postMaterial.uniforms.contrastOn.value=settings.contrast?1:0);toggle('vignette-toggle','vignette',()=>postMaterial.uniforms.vignetteOn.value=settings.vignette?1:0);toggle('autosave-toggle','autosave');
  $('fullscreen-button').onclick=()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.();else document.exitFullscreen?.();};
  $('settings-resume').onclick=resumeGame;
}

function bindInput(){
  window.addEventListener('keydown',e=>{game.keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.repeat)return;
    if(e.code==='KeyE')interact();if(e.code==='Space')doRoll();if(e.code==='KeyF'||e.code==='Enter')doPulse();if(e.code==='KeyI'&&game.started)toggleInventory();if(e.code==='Escape'&&game.started){if(!ui.settings.classList.contains('hidden')||!ui.inventory.classList.contains('hidden'))resumeGame();else if(!ui.pause.classList.contains('hidden'))resumeGame();else pauseGame();}
    if(e.code==='KeyQ'){game.cameraYaw-=Math.PI/2;}if(e.code==='KeyR'){game.cameraYaw+=Math.PI/2;}if(e.code==='KeyT')setWeather(game.weatherIndex+1);
    if(e.code==='Digit1')selectSlot(1);if(e.code==='Digit2'){if(game.selectedSlot===2)useBerry();else selectSlot(2);}if(e.code==='Digit3')selectSlot(3);if(e.code==='Digit4'){selectSlot(4);toggleLantern();}
    if(e.code==='KeyB')toggleInventory();
  });window.addEventListener('keyup',e=>{game.keys[e.code]=false;});
  $('game').addEventListener('pointerdown',e=>{if(!game.started||game.paused)return;game.pointerDown=true;game.pointerStart.set(e.clientX,e.clientY);if(e.button===0&&e.detail===2)doPulse();});
  window.addEventListener('pointerup',e=>{if(game.pointerDown&&Math.hypot(e.clientX-game.pointerStart.x,e.clientY-game.pointerStart.y)<8&&e.button===0&&game.started&&!game.paused)doPulse();game.pointerDown=false;});
  $('game').addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('wheel',e=>{game.cameraDistance=clamp(game.cameraDistance+Math.sign(e.deltaY)*1.1,10,23);},{passive:true});
  window.addEventListener('resize',()=>{renderer.setSize(window.innerWidth,window.innerHeight,false);rebuildRenderTarget();camera.left=-12*window.innerWidth/window.innerHeight;camera.right=12*window.innerWidth/window.innerHeight;camera.top=6.75;camera.bottom=-6.75;camera.updateProjectionMatrix();});
  $('start-button').onclick=startGame;$('resume-button').onclick=resumeGame;$('restart-button').onclick=()=>{localStorage.removeItem('beyondVeilSave');location.reload();};$('pause-settings').onclick=()=>{ui.pause.classList.add('hidden');ui.settings.classList.remove('hidden');};
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(b.dataset.close==='inventory')ui.inventory.classList.add('hidden');if(b.dataset.close==='settings')ui.settings.classList.add('hidden');game.paused=false;});
  $('mobile-interact').onclick=interact;$('mobile-roll').onclick=doRoll;$('mobile-pulse').onclick=doPulse;
  document.querySelectorAll('.slot').forEach(el=>el.addEventListener('click',()=>{const n=Number(el.dataset.slot);if(n===2&&game.selectedSlot===2)useBerry();else selectSlot(n);}));
  const joy=$('joystick'),knob=$('joystick-knob');let joyId=null;joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(joyId);moveJoy(e);});joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)moveJoy(e);});joy.addEventListener('pointerup',e=>{if(e.pointerId===joyId){joyId=null;game.moveTouch.set(0,0);knob.style.transform='translate(0,0)';}});
  function moveJoy(e){const r=joy.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),len=Math.hypot(dx,dy),m=Math.min(1,len/42),x=len?dx/len*m:0,y=len?dy/len*m:0;game.moveTouch.set(x,y);knob.style.transform=`translate(${x*30}px,${y*30}px)`;}
}

function frame(now){requestAnimationFrame(frame);if(!game.started){renderer.render(scene,camera);return;}if(game.paused){renderer.render(scene,camera);return;}
  const cap=1000/settings.fps;if(now-game.lastFrame<cap)return;let dt=Math.min(.045,(now-game.lastFrame)/1000||.016);game.lastFrame=now;
  if(game.hitstop>0){game.hitstop-=dt;dt*=.12;}
  game.time+=dt;movePlayer(dt);updateEnemies(dt);updatePickups(dt);updateParticles(dt);updateWeather(dt);updateDayNight(dt);updateCamera(dt);updateContext();
  waterMesh.material.uniforms.time.value=game.time;waterFoam.rotation.z=Math.sin(game.time*.4)*.015;cloudGroup.children.forEach(c=>{c.position.x+=c.userData.speed*dt;if(c.position.x>35)c.position.x=-35;});
  ui.weather.textContent=game.weather;
  if(now-lastUiUpdate>160){updateBars();updateMinimap();lastUiUpdate=now;}
  if(game.lastToast>0){game.lastToast-=dt;if(game.lastToast<=0)ui.toast.classList.remove('show');}
  if(settings.autosave&&game.time-game.autosaveAt>18){saveGame();game.autosaveAt=game.time;}
  if(audio){audio.rainGain.gain.setTargetAtTime((game.weather==='STORM'?.55:game.weather==='RAIN'?.32:0)*settings.ambient,audio.ctx.currentTime,.8);}
  postMaterial.uniforms.time.value=game.time;postMaterial.uniforms.vignetteOn.value=settings.vignette?1:0;
  renderer.setRenderTarget(renderTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(postScene,postCamera);
}

function boot(){
  initRenderer();createWorld();bindInput();bindSettings();ui.weather.textContent=game.weather;updateBars();
  // Keep the initial scene rendered behind the title screen.
  requestAnimationFrame(frame);
  console.info(`Beyond the Veil · Three.js ${VERSION}`);
}

boot();