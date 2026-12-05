import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
const targetBitmap=fetch('./target.jpg').then(r=>{if(!r.ok)throw Error('Нет target.jpg');return r.blob()}).then(b=>createImageBitmap(b));targetBitmap.catch(()=>{});
const $=id=>document.getElementById(id), status=s=>{$('status').textContent=s};
const HEIGHT=1.2,GAP=.05,TARGET_WIDTH=.70,TARGET_HEIGHT=.82,TARGET_BOTTOM=.02,MODEL_YAW=Math.PI,DURATION=5;
let busy=false;let bitmapReady=null;targetBitmap.then(b=>{bitmapReady=b;$('world').disabled=false}).catch(()=>status('Не удалось загрузить target.jpg')); const modelPromise=new GLTFLoader().loadAsync('./models/building.glb');modelPromise.catch(e=>status('Ошибка GLB: '+e.message));
function lights(scene){scene.add(new T.AmbientLight(0xffffff,1.2));scene.add(new T.HemisphereLight(0xffffff,0x89909a,1.6));const key=new T.DirectionalLight(0xfff1dc,3.2);key.position.set(2.5,4,5);scene.add(key);const fill=new T.DirectionalLight(0xdde7ff,1.8);fill.position.set(-3,2,2.5);scene.add(fill);const rim=new T.DirectionalLight(0xffffff,1.1);rim.position.set(0,5,-4);scene.add(rim);}
async function building(){const model=(await modelPromise).scene.clone(true);const rotated=new T.Group();rotated.add(model);model.rotation.y+=MODEL_YAW;rotated.updateMatrixWorld(true);const b=new T.Box3().setFromObject(rotated),size=b.getSize(new T.Vector3()),s=HEIGHT/size.y;if(!Number.isFinite(s)||s<=0)throw Error('Некорректная высота GLB');const root=new T.Group();root.add(rotated);rotated.scale.setScalar(s);rotated.position.set(-(b.min.x+b.max.x)*s/2,-b.min.y*s,-b.min.z*s+GAP);const plane=new T.Plane();const materials=[];rotated.traverse(o=>{if(!o.isMesh)return;const clone=m=>{const n=m.clone();n.clippingPlanes=[plane];materials.push(n);return n};o.material=Array.isArray(o.material)?o.material.map(clone):clone(o.material)});const outline=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(size.x*s,.012,size.z*s)),new T.LineBasicMaterial({color:0x66ffe0,transparent:true}));outline.position.set(0,.008,GAP+size.z*s/2);root.add(outline);let start=null;root.visible=false;return {root,play(){start=performance.now();root.visible=true;rotated.visible=false;outline.visible=true;for(const m of materials)m.clippingPlanes=[plane];},update(){if(start===null)return;const t=(performance.now()-start)/1000,p=Math.min(1,Math.max(0,(t-.45)/(DURATION-.45)));rotated.visible=p>0;outline.visible=t<1.2;outline.material.opacity=Math.max(0,1-t/1.2);root.updateWorldMatrix(true,false);plane.setFromNormalAndCoplanarPoint(new T.Vector3(0,-1,0),new T.Vector3(0,HEIGHT*p,0)).applyMatrix4(root.matrixWorld);if(p===1){for(const m of materials)m.clippingPlanes=[];start=null;} }};}
function lock(){if(busy)return false;busy=true;for(const id of ['phone','quest','preview','world'])$(id).disabled=true;return true;}
function fail(e){status('Ошибка: '+e.message+' (можно нажать «Сначала»).');console.error(e);}
$('reset').onclick=()=>location.reload();
$('phone').onclick=async()=>{if(!lock())return;try{status('Подготовка камеры и модели…');let url='./targets.mind';const file=$('targetFile').files[0];if(file)url=URL.createObjectURL(file);else{const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error('Нет targets.mind. Откройте настройку распознавания и скомпилируйте target.jpg');}const {MindARThree}=await import('mindar-image-three');const mind=new MindARThree({container:$('view'),imageTargetSrc:url,uiLoading:'no',uiScanning:'no',uiError:'no',warmupTolerance:12,missTolerance:8,filterMinCF:0.0005,filterBeta:0.001});const {renderer,scene,camera}=mind;renderer.localClippingEnabled=true;lights(scene);const obj=await building();const anchor=mind.addAnchor(0);anchor.group.add(obj.root);obj.root.scale.setScalar(1/TARGET_WIDTH);obj.root.position.y=-(TARGET_BOTTOM+TARGET_HEIGHT/2)/TARGET_WIDTH;let found=false;anchor.onTargetFound=()=>{status('Фасад распознан. Строительство…');if(!found){found=true;obj.play();}};anchor.onTargetLost=()=>status('Фасад потерян. Наведите камеру снова.');await mind.start();status('Наведите камеру на три окна макета.');renderer.setAnimationLoop(()=>{obj.update();renderer.render(scene,camera)});}catch(e){fail(e)}};
async function desktop(xr){const scene=new T.Scene();scene.background=xr?null:new T.Color(0x18212a);const camera=new T.PerspectiveCamera(55,innerWidth/innerHeight,.02,100);camera.position.set(0,1.45,3.25);const renderer=new T.WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.localClippingEnabled=true;renderer.xr.enabled=xr;renderer.xr.setReferenceSpaceType('local');$('view').appendChild(renderer.domElement);lights(scene);const obj=await building();scene.add(obj.root);let session,source,hit,anchor=null,placed=false;const ring=new T.Mesh(new T.RingGeometry(.08,.11,48).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x66ffe0,side:T.DoubleSide}));ring.matrixAutoUpdate=false;ring.visible=false;scene.add(ring);let controls;if(xr){session=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test'],optionalFeatures:['anchors']});await renderer.xr.setSession(session);document.body.classList.add('xr');session.addEventListener('end',()=>location.reload());source=await session.requestHitTestSource({space:await session.requestReferenceSpace('viewer')});session.addEventListener('select',async e=>{if(!hit||!ring.visible||placed)return;placed=true;ring.matrix.decompose(obj.root.position,obj.root.quaternion,obj.root.scale);obj.root.scale.setScalar(1);const pose=e.frame.getViewerPose(renderer.xr.getReferenceSpace());if(pose){const p=pose.transform.position;obj.root.rotation.set(0,Math.atan2(p.x-obj.root.position.x,p.z-obj.root.position.z),0);}else obj.root.rotation.set(0,0,0);obj.play();ring.visible=false;try{anchor=await hit.createAnchor()}catch{}});}else{controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.62,.35);controls.minDistance=1.8;controls.maxDistance=6;controls.enableDamping=true;controls.dampingFactor=.08;controls.update();const grid=new T.GridHelper(6,24,0x6c7a89,0x44515f);grid.position.y=0;scene.add(grid);obj.play();status('3D просмотр. Фасад развёрнут к зрителю и подсвечен. Для повтора нажмите «Сначала».');}renderer.setAnimationLoop((now,frame)=>{if(frame&&source){const ref=renderer.xr.getReferenceSpace();hit=frame.getHitTestResults(source)[0];const pose=hit?.getPose(ref);ring.visible=false;if(pose&&!placed){ring.matrix.fromArray(pose.transform.matrix);ring.visible=new T.Vector3(0,1,0).transformDirection(ring.matrix).y>.85;}if(anchor){const p=frame.getPose(anchor.anchorSpace,ref);if(p)obj.root.position.set(p.transform.position.x,p.transform.position.y,p.transform.position.z);}}controls?.update();obj.update();renderer.render(scene,camera)});addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});}
$('preview').onclick=async()=>{if(!lock())return;try{await desktop(false)}catch(e){fail(e)}};
$('quest').onclick=async()=>{if(!lock())return;try{if(!navigator.xr||!await navigator.xr.isSessionSupported('immersive-ar'))throw Error('Immersive AR недоступен. Откройте сайт в Quest Browser по HTTPS.');status('Наведитесь на пол у центра основания макета и нажмите курок.');await desktop(true)}catch(e){fail(e)}};

// Experimental image tracking: the image is used only to establish a world pose.
$('world').onclick=async()=>{
 if(!bitmapReady||!lock())return;
 let session,renderer;
 try{
  if(!navigator.xr)throw Error('WebXR недоступен. Используйте Chrome на Android или режим MindAR.');
  // Request directly from the click, before waiting for model loading.
  session=await navigator.xr.requestSession('immersive-ar',{
   requiredFeatures:['image-tracking'],optionalFeatures:['anchors','dom-overlay'],
   trackedImages:[{image:bitmapReady,widthInMeters:TARGET_WIDTH}],
   domOverlay:{root:$('panel')}
  });
  const scene=new T.Scene();lights(scene);
  const camera=new T.PerspectiveCamera(55,innerWidth/innerHeight,.02,100);
  renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setSize(innerWidth,innerHeight);renderer.localClippingEnabled=true;
  renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
  $('view').appendChild(renderer.domElement);
  session.addEventListener('end',()=>location.reload());
  await renderer.xr.setSession(session);
  const obj=await building();scene.add(obj.root);
  const position=new T.Vector3(),forward=new T.Vector3(),smoothPos=new T.Vector3();
  const quat=new T.Quaternion(),smoothQuat=new T.Quaternion(),scale=new T.Vector3();
  const matrix=new T.Matrix4();let samples=0,lastSeen=0,placed=false,anchor=null;
  status('Наведите камеру на фасад и держите неподвижно до фиксации.');
  if(session.getTrackedImageScores){try{const scores=await session.getTrackedImageScores();if(scores[0]==='untrackable')status('Фото не подходит для WebXR. Выйдите и используйте MindAR.');}catch{}}
  renderer.setAnimationLoop((now,frame)=>{
   if(!frame)return;
   const ref=renderer.xr.getReferenceSpace();
   if(!ref)return;
   if(!placed){
    const results=frame.getImageTrackingResults?.()||[];
    const result=results.find(r=>r.index===0&&r.trackingState==='tracked');
    const pose=result&&frame.getPose(result.imageSpace,ref);
    if(pose){
     matrix.fromArray(pose.transform.matrix).decompose(position,quat,scale);
     // Floor point at the bottom of the physical target, with an upright facade.
     position.add(new T.Vector3(0,-TARGET_HEIGHT/2-TARGET_BOTTOM,0).applyQuaternion(quat));
     forward.set(0,0,1).applyQuaternion(quat);forward.y=0;
     if(forward.lengthSq()>.01){
      forward.normalize();quat.setFromAxisAngle(new T.Vector3(0,1,0),Math.atan2(forward.x,forward.z));
      if(!samples||now-lastSeen>250||smoothPos.distanceTo(position)>.12){samples=0;smoothPos.copy(position);smoothQuat.copy(quat);}
      else{smoothPos.lerp(position,.15);smoothQuat.slerp(quat,.15);}
      samples++;lastSeen=now;
      status('Фиксация фасада: '+Math.min(100,Math.round(samples/30*100))+'%');
      if(samples>=30){
       placed=true;obj.root.position.copy(smoothPos);obj.root.quaternion.copy(smoothQuat);obj.play();
       status('Здание зафиксировано. Можно убрать макет из кадра.');
       if(frame.createAnchor){try{const p=smoothPos,q=smoothQuat;frame.createAnchor(new XRRigidTransform({x:p.x,y:p.y,z:p.z},{x:q.x,y:q.y,z:q.z,w:q.w}),ref).then(a=>{anchor=a}).catch(()=>{});}catch{}}
      }
     }
    }else if(now-lastSeen>250){samples=0;}
   }else if(anchor){const pose=frame.getPose(anchor.anchorSpace,ref);if(pose){const p=pose.transform.position,q=pose.transform.orientation;obj.root.position.lerp(new T.Vector3(p.x,p.y,p.z),.15);obj.root.quaternion.slerp(new T.Quaternion(q.x,q.y,q.z,q.w),.15);}}
   obj.update();renderer.render(scene,camera);
  });
 }catch(e){if(session){try{await session.end()}catch{}}renderer?.dispose();busy=false;for(const id of ['phone','quest','preview','world'])$(id).disabled=false;status('Пространственный режим недоступен: '+e.message+'. Попробуйте MindAR или ручное размещение.');}
};
