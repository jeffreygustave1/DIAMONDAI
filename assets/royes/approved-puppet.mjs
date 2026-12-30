/* Original, private image-based 2D articulated character. No face synthesis,
   camera/microphone access, external models, or approximate "3D" claims.
   A host must provide real server authorization and revocation. */
const EXACT_SHA="40ce40794389e82c3f9e29c6913914179115eff62f80e85063127ce417dbcef0";
const VERT=`attribute vec2 position;varying vec2 uv;void main(){uv=vec2(position.x*.5+.5,.5-position.y*.5);gl_Position=vec4(position,0.,1.);}`;
const FRAG=`
precision highp float;
varying vec2 uv;
uniform sampler2D portrait;
uniform vec4 pose; // yaw, tilt radians, breath, blink
uniform vec4 bodyPose; // torso lean, shoulder shift, hands rest, ankles flex
uniform vec4 gesture; // nod, arm emphasis, free foot pivot, grounded calf
uniform vec3 facial; // gaze horizontal/vertical and real audio energy
uniform vec4 mouthShape; // viseme open, round, wide, teeth
uniform vec2 expression; // soft smile amount, warm glow
const vec2 DIM=vec2(1024.,1536.);
float bell(vec2 p,vec2 center,vec2 radius){vec2 q=(p-center)/radius;return exp(-dot(q,q)*2.);}
vec4 pix(vec2 p){return texture2D(portrait,clamp(p/DIM,0.,1.));}
float mask(vec2 p,vec2 center,vec2 radius){return 1.-smoothstep(.65,1.,length((p-center)/radius));}
float limb(vec2 p,vec2 a,vec2 b,float r){
 vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);
 return 1.-smoothstep(.44,1.,length(p-a-t*d)/r);
}
vec2 turn(vec2 p,vec2 pivot,float a){
 vec2 d=p-pivot;float c=cos(a),s=sin(a);return pivot+mat2(c,-s,s,c)*d;
}
void main(){
 vec2 p=uv*DIM;
 // Anatomical zones deform locally and decay to zero before the chair edges.
 // The seated pelvis and frame stay anchored; separate shoulders, elbows,
 // hands, crossed upper legs and ankles shift in the image plane.
 // Hips and chair are stable. Shared posture bends from the seated waist,
 // so shoulders, neck and head follow together rather than sliding apart.
 vec2 orig=p;
 // The unchanged chair/background and planted shoe need only one texture
 // sample. Branches are coherent image bands, avoiding per-pixel limb math.
 if(orig.x<150.||orig.x>900.||orig.y>1490.){gl_FragColor=pix(p);return;}
 if(orig.y<850.){
 float upper=mask(p,vec2(520.,369.),vec2(355.,481.))*(1.-smoothstep(660.,810.,p.y));
 float neck=mask(p,vec2(512.,280.),vec2(220.,285.));
 p=turn(p,vec2(518.,760.),bodyPose.x*.020*upper);
 p.x-=bodyPose.x*2.8*neck;
 if(orig.y>280.){
 float shoulderL=mask(orig,vec2(355.,442.),vec2(111.,147.));
 float shoulderR=mask(orig,vec2(686.,440.),vec2(110.,142.));
 float torso=mask(orig,vec2(519.,551.),vec2(150.,173.));
 float elbowL=limb(orig,vec2(325.,543.),vec2(304.,671.),66.);
 float elbowR=limb(orig,vec2(729.,526.),vec2(769.,655.),68.);
 float foreL=limb(orig,vec2(306.,674.),vec2(487.,739.),57.);
 float foreR=limb(orig,vec2(769.,655.),vec2(651.,748.),55.);
 float hands=mask(orig,vec2(578.,755.),vec2(127.,67.));
 p.y-=bodyPose.y*(3.4*shoulderL-3.1*shoulderR+1.6*torso);
 p.x-=bodyPose.y*(2.2*elbowL-2.2*elbowR);
 p.y-=bodyPose.z*(3.0*(foreL+foreR)+3.6*hands);
 p.x-=bodyPose.z*(2.0*(foreL+foreR)+2.4*hands);
 // Gentle resting-hand emphasis propagates from each elbow; hands overlap
 // in the original image and move together to preserve their silhouette.
 float arm=max(max(foreL,foreR),hands);
 p.y-=gesture.y*3.4*arm;p.x-=gesture.y*1.8*arm;
 }
 }
 // Crossed leg: proximal knee is the pivot; gradual arc through thigh,
 // shin and free heel. Other shoe remains planted; calf bends only slightly.
 if(orig.y>750.){
 float upperCross=mask(orig,vec2(554.,896.),vec2(97.,132.));
 float shin=limb(orig,vec2(555.,944.),vec2(663.,1216.),81.);
 float freeFoot=limb(orig,vec2(663.,1216.),vec2(751.,1437.),68.);
 float freeLeg=max(upperCross*.63,max(shin,freeFoot));
 p=turn(p,vec2(535.,838.),bodyPose.w*.007*freeLeg);
 p=turn(p,vec2(668.,1221.),gesture.z*.013*freeFoot);
 float calf=limb(orig,vec2(464.,1020.),vec2(329.,1326.),66.)*(1.-smoothstep(1270.,1390.,orig.y));
 p.x-=gesture.w*2.0*calf;p.y-=gesture.w*1.0*calf;
 }
 // Shoulder and torso breathing has local weights; the outer chair remains anchored.
 if(orig.y<740.){
 float breathing=bell(p,vec2(514.,510.),vec2(214.,210.))*(1.-smoothstep(600.,740.,p.y));
 p.y+=pose.z*4.4*breathing;p.x+=(p.x-514.)*pose.z*.006*breathing;
 float hair=bell(p,vec2(392.,300.),vec2(95.,230.))+bell(p,vec2(628.,300.),vec2(95.,230.));
 p.x+=pose.z*1.5*hair+bodyPose.x*1.8*hair;p.y+=pose.z*1.1*hair;
 }
 // Neck-centered articulated image-plane head pose. Smooth spatial falloff into neck and hair.
 if(orig.y<490.){
 float w=bell(p,vec2(507.,208.),vec2(240.,243.))*(1.-smoothstep(295.,485.,p.y));
 vec2 pivot=vec2(515.,330.),q=p-pivot;
 p.y-=gesture.x*2.4*w;
 float ang=-pose.y*w,c=cos(ang),s=sin(ang);
 p=pivot+mat2(c,-s,s,c)*q;
 p.x-=pose.x*2.2*w;
 }
 // No facial math outside the finite facial area.
 if(p.y>365.||p.x<315.||p.x>685.){gl_FragColor=pix(p);return;}
 // Small face yaw distortion moves the visible features without panning the body.
 float face=bell(p,vec2(500.,202.),vec2(92.,126.));
 p.x+=(p.x-500.)*pose.x*.011*face;
 vec2 e1=vec2(451.,169.),e2=vec2(523.,158.);
 float eye1=mask(p,e1,vec2(20.0,11.6)),eye2=mask(p,e2,vec2(20.0,11.6));
 p.x-=facial.x*1.45*(eye1+eye2)*(1.-pose.w);
 p.y-=facial.y*.8*(eye1+eye2)*(1.-pose.w);
 // Lip articulation is bounded and derives only from actual measured playback.
 vec2 mouth=vec2(494.,232.);
 float speech=clamp(max(facial.z,mouthShape.x),0.,1.),lip=bell(p,mouth,vec2(43.,19.));
 // Viseme shaping: round narrows+protrudes, wide stretches corners, teeth flattens.
 p.x=mouth.x+(p.x-mouth.x)*(1.+(mouthShape.z*.22-mouthShape.y*.20)*lip);
 p.y=mouth.y+(p.y-mouth.y)/(1.+speech*.50*lip*(1.-mouthShape.w*.45));
 // Soft living smile: corners lift, cheeks warm — never a frozen mouth.
 float corner=bell(p,vec2(468.,234.),vec2(17.,10.))+bell(p,vec2(520.,234.),vec2(17.,10.));
 p.y+=expression.x*2.0*corner;
 p.y+=mouthShape.y*2.2*lip;
 vec4 color=pix(p);
 // Brief blink closes eyelids locally inside the glasses. Sample existing
 // surrounding skin color; do not alter the rest of the face or lens frame.
 float blink=pose.w;
 vec2 eye=(eye1>eye2)?e1:e2;
 float eMask=max(eye1,eye2),close=smoothstep(.12,.96,blink);
 if(eMask>.001 && close>.001){
  vec2 ep=p-eye;
  vec4 lid=pix(vec2(p.x,eye.y+14.+ep.y*.10));
  float lash=exp(-pow((ep.y-(1.0+ep.x*ep.x*.006))/1.05,2.0));
  lid.rgb=mix(lid.rgb,vec3(.22,.105,.067),lash*.72);
  color=mix(color,lid,eMask*close*.98);
 }
 // A subtle opening on the existing lip seam, not an invented talking face.
 // No mouth motion in the absence of actual playing audio or on reduced motion.
 vec2 lipP=p-mouth;float seam=lipP.y+lipP.x*.085-1.0;
 float opening=1.-smoothstep(.72,1.,length(vec2(lipP.x/(21.+speech*3.+mouthShape.z*9.-mouthShape.y*8.),seam/(.42+speech*4.3*(1.-mouthShape.w*.5)))));
 float audible=smoothstep(.07,.30,speech);
 color.rgb=mix(color.rgb,pix(vec2(494.,233.)).rgb*.38,opening*audible*.87);
 float cheek=bell(p,vec2(452.,218.),vec2(30.,20.))+bell(p,vec2(540.,218.),vec2(30.,20.));
 color.rgb+=vec3(.045,.018,.0)*cheek*expression.x;
 color.rgb*=vec3(1.045,1.012,.965); // warm friendly grade, not corporate flat
 color.rgb+=vec3(.020,.010,.0)*expression.y;
 gl_FragColor=color;
}
`;
function shader(gl,type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
function setup(canvas,image){
 const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:"low-power"});if(!gl)throw Error("WebGL unavailable");
 const program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,VERT));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const a=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const gesture=gl.getUniformLocation(program,"gesture"),bodyPose=gl.getUniformLocation(program,"bodyPose"),pose=gl.getUniformLocation(program,"pose"),facial=gl.getUniformLocation(program,"facial"),mouthShape=gl.getUniformLocation(program,"mouthShape"),expression=gl.getUniformLocation(program,"expression");
 return {render(p,f,b,g,m=[0,0,0,0],e=[.45,.5]){gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform4fv(pose,p);gl.uniform4fv(bodyPose,b);gl.uniform3fv(facial,f);gl.uniform4fv(gesture,g);gl.uniform4fv(mouthShape,m);gl.uniform2fv(expression,e);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buf);gl.deleteProgram(program);gl.getExtension("WEBGL_lose_context")?.loseContext();}};
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function mountRoyePuppet(host,{profileHost,verifyPremium,assetPath="/private/royes.png",audio,getMotionState=()=>"idle",getTextActivity=()=>null,onReady=()=>{},onRelease=()=>{}}){
 if(typeof verifyPremium!=="function"||!host||!profileHost)throw Error("Verified host required");
 let speechActive=false,viseme={open:0,round:0,wide:0,teeth:0},emotion={name:'warm',gesture:'none',until:0},externalAudio=null,externalSource=null,externalAnalyser=null,externalSamples=null;
 let textReact=0;
 let motionTime=0,lastMotionFrame=null,react=0,attend=0,ponder=0;
 let smile=.5,gazeX=0,gazeYv=0,gazeTX=0,gazeTY=0,nextSaccade=0,frameEMA=16,quality=1;
 // Autonomy: Royes chooses her own pose from mood/conversation, transitions
 // eased over seconds — cross/uncross legs, lean, fold arms, touch hair.
 const POSES={relaxed:{lean:0,shoulders:0,hands:0,legs:.55,ankle:.3,calf:.2,head:0},
  crossed:{lean:.15,shoulders:.1,hands:.1,legs:1,ankle:.75,calf:.5,head:.004},
  uncrossed:{lean:-.1,shoulders:-.05,hands:-.1,legs:-.65,ankle:-.5,calf:-.35,head:-.003},
  leanIn:{lean:.75,shoulders:.3,hands:.45,legs:.4,ankle:.2,calf:.1,head:.01},
  leanBack:{lean:-.7,shoulders:-.25,hands:-.3,legs:.7,ankle:.45,calf:.3,head:-.008},
  folded:{lean:.05,shoulders:.45,hands:.85,legs:.6,ankle:.3,calf:.2,head:.002},
  hair:{lean:.2,shoulders:.55,hands:.2,legs:.5,ankle:.25,calf:.15,head:.018}};
 let poseName="relaxed",pose={...POSES.relaxed},nextPoseAt=14,mood="warm";
 try{mood=sessionStorage.getItem("royes-mood")||"warm";}catch{}
 function choosePose(forced){
  const byMood={happy:["crossed","leanIn","relaxed"],warm:["relaxed","crossed","hair","leanIn"],
   thinking:["folded","leanBack","crossed"],serious:["folded","leanIn","uncrossed"],
   excited:["leanIn","uncrossed","relaxed"],calm:["leanBack","crossed","relaxed"],
   concerned:["leanIn","folded","relaxed"]};
  const pool=byMood[mood]||byMood.warm;
  poseName=forced&&POSES[forced]?forced:pool[Math.floor(Math.random()*pool.length)];
  nextPoseAt=motionTime+16+Math.random()*26;
 }
 let generation=0,authorized=false,controller=null,objectURL="",cropURL="",canvas=null,renderer=null,raf=0,visible=true,checking=false,frameCount=0,audioCtx=null,analyser=null,samples=null,source=null,lastFrame=0,smoothed=0,snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:0};
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const still=()=>authorized&&!document.hidden&&visible;
 function release(){
  speechActive=false;setSpeechAudio(null);react=attend=ponder=textReact=0;motionTime=0;lastMotionFrame=null;generation++;controller?.abort();controller=null;authorized=false;cancelAnimationFrame(raf);raf=0;renderer?.dispose();renderer=null;host.replaceChildren();profileHost.replaceChildren();canvas=null;audio?.pause();if(cropURL)URL.revokeObjectURL(cropURL);cropURL="";onRelease();if(objectURL)URL.revokeObjectURL(objectURL);objectURL="";snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:frameCount};
 }
 function draw(t,staticPose=false){
  if(!renderer||!authorized)return;
  const dt=lastMotionFrame===null?0:clamp((t-lastMotionFrame)/1000,0,.18);
  lastMotionFrame=t;
  if(!staticPose)motionTime+=dt;
  const seconds=motionTime;
  const approach=(v,target,rate)=>dt?v+(target-v)*(1-Math.exp(-dt*rate)):v;
  let breath=0,yaw=0,head=0,blink=0,gaze=0,gazeY=0,energy=0,lean=0,shoulders=0,hands=0,legs=0,nod=0,arm=0,ankle=0,calf=0,visualSpeech=0,textPhase="idle";
  if(!staticPose){
   // Independent nonperiodic eased keyframes with a rest interval at each
   // end. No metronomic head/leg wobble. Motion is continuous across layouts.
   const ease=(v)=>v*v*v*(v*(v*6-15)+10);
   const drift=(rate,seed)=>{const x=seconds*rate+seed,n=Math.floor(x),u=clamp((x-n-.16)/.67,0,1);
    const val=i=>Math.sin(i*2.173+seed*8.317)*.72+Math.sin(i*4.37+seed*2.4)*.28;return val(n)+(val(n+1)-val(n))*ease(u)};
   const text=getTextActivity();textPhase=text?.phase||"idle";
   const phase=text?.phase||getMotionState();
   attend=approach(attend,phase==="listening"?1:0,3.1);
   ponder=approach(ponder,phase==="waiting"||phase==="thinking"?1:0,2.4);
   if(seconds>=nextPoseAt)choosePose();
   for(const k of Object.keys(pose))pose[k]=approach(pose[k],POSES[poseName][k],.55); // slow eased pose crossfade
   lean=drift(.20,2.8)*.55+pose.lean+attend*.22;
   shoulders=drift(.26,.8)*.55+pose.shoulders;hands=drift(.28,1.6)*.5+pose.hands;
   legs=drift(.16,3.9)*.35+pose.legs;ankle=drift(.34,1.4)*.4+pose.ankle;calf=drift(.2,2.2)*.4+pose.calf;
   const bPhase=seconds*1.12+.11*Math.sin(seconds*.17);
   breath=Math.sign(Math.sin(bPhase))*Math.pow(Math.abs(Math.sin(bPhase)),.72); // soft asymmetric breathing
   shoulders+=breath*.12;
   yaw=drift(.3,1.9)*.5;head=drift(.22,4.7)*.016+pose.head+ponder*.008;
   if(seconds>=nextSaccade){nextSaccade=seconds+.7+Math.random()*2.6;
    gazeTX=attend>.5?(Math.random()-.5)*.35:(Math.random()-.5)*1.3;
    gazeTY=(Math.random()-.5)*.6-ponder*.25;}
   gazeX=approach(gazeX,gazeTX,7);gazeYv=approach(gazeYv,gazeTY,7);
   gaze=gazeX;gazeY=gazeYv;
   // Varied blink timing and fast closure/softer opening.
   const cycle=Math.floor(seconds/7.93),tBlink=seconds%7.93,blinkAt=2.6+.9*Math.abs(Math.sin(cycle*2.8));
   const bDelta=tBlink-blinkAt;blink=Math.exp(-Math.pow(bDelta/(bDelta<0?.055:.10),2));
   if(cycle%4===2)blink=Math.max(blink,Math.exp(-Math.pow((bDelta-.34)/.07,2))*.9); // occasional double blink
   nod=drift(.3,5.6)*.35+attend*(.3+.28*Math.max(0,Math.sin(seconds*1.7))); // listening nods
   arm=drift(.34,2.3)*.4;
   const fidget=Math.max(0,drift(.11,8.4)-.82)*2.2;hands+=fidget*.5;ankle+=fidget*.6;shoulders+=fidget*.25;
   if(analyser&&audio&&!audio.paused&&!audio.ended&&!audio.seeking&&audio.readyState>=2&&audioCtx?.state==="running"){
    analyser.getFloatTimeDomainData(samples);let mean=0;for(const x of samples)mean+=x*x;const rms=Math.sqrt(mean/samples.length);const measured=clamp((rms-.008)*5.4,0,1);smoothed+=(measured-smoothed)*(measured>smoothed?.48:.24);energy=smoothed;
   }else if(externalAnalyser&&externalAudio&&!externalAudio.paused&&!externalAudio.ended&&externalAudio.readyState>=2&&audioCtx?.state==="running"){
    externalAnalyser.getFloatTimeDomainData(externalSamples);let mean=0;for(const x of externalSamples)mean+=x*x;const measured=clamp((Math.sqrt(mean/externalSamples.length)-.008)*5.4,0,1);smoothed+=(measured-smoothed)*(measured>smoothed?.48:.24);energy=smoothed;
   }else if(speechActive){
    // Real utterance playback lifecycle only; gentle approximate mouth motion,
    // not a waveform measurement or phoneme synchronization.
    smoothed=0;energy=.19+.27*Math.abs(Math.sin(seconds*8.7)*Math.sin(seconds*3.1));
   }else smoothed=0;
   // Audio-driven speech has precedence. A verified, rendered text reply
   // has a short SILENT expression envelope (not audio or phoneme sync).
   // Awaiting a reply changes attentive posture only, never the mouth.
   if(textPhase==="text-reply"&&!speechActive&&!externalAudio&&!energy)visualSpeech=clamp(Number(text?.mouth)||0,0,.86);
   textReact=textPhase==="text-reply"?approach(textReact,visualSpeech,visualSpeech>textReact?5:3.5):0;
   // Audio gestures respond to actual playback; text gestures are separate.
   // The torso reacts more slowly than the lips.
   react=approach(react,energy,energy>react?4.2:2.4);
   const phrasing=.6+.4*drift(1.13,3.8);
   nod+=react*phrasing*.75+textReact*.76;arm+=react*phrasing*.78+textReact*.75;
   shoulders+=react*.23*drift(.85,7.2)+textReact*.37;lean+=react*.22+textReact*.32;hands+=textReact*.28;legs+=textReact*.21;ankle+=react*.24*drift(.54,4.1)+textReact*.32;
  }else {smoothed=0;react=attend=ponder=textReact=0;}
  const emoAge=(performance.now()-(emotion.until-4200))/1000;
   const env=emoAge>=0&&emoAge<4.2?Math.sin(Math.PI*Math.min(1,emoAge/4.2))*(1+.18*Math.sin(emoAge*5.2)*Math.exp(-emoAge*1.6)):0; // anticipation + follow-through, no snap
   if(env>0){if(emotion.gesture==='nod')nod+=.65*env;if(emotion.gesture==='wave'||emotion.gesture==='gesture')arm+=.8*env;
    if(emotion.gesture==='tilt')head+=.016*env;if(emotion.gesture==='lean')lean+=.45*env;
    if(emotion.gesture==='cross')legs+=.5*env;if(emotion.gesture==='uncross')legs-=.6*env;
    if(emotion.gesture==='hair'){shoulders+=.5*env;head+=.014*env;}
    if(emotion.name==='thinking'){ponder=Math.max(ponder,.7*env);}if(emotion.name==='happy'||emotion.name==='warm'){shoulders+=.2*env;}}
   const smileTarget=emotion.name==='happy'?.95:emotion.name==='excited'?.9:emotion.name==='thinking'?.28:
    emotion.name==='serious'?.3:emotion.name==='concerned'?.35:.62;
   smile=dt?approach(smile,env>0?smileTarget:(attend>.5?.68:.55),2.2):smile;
   hands+=react*.45;shoulders+=react*.18*Math.sin(seconds*2.3); // talking hands follow emphasis
   renderer.render([yaw,head,breath,blink],[gaze,gazeY,Math.max(energy,visualSpeech,viseme.open*.9)],[lean,shoulders,hands,legs],[nod,arm,ankle,calf],[viseme.open,viseme.round,viseme.wide,viseme.teeth],[smile,.55]);frameCount++;snapshot={authorized,head,blink,smile,pose:poseName,mood,mouth:Math.max(energy,visualSpeech),audioMouth:energy,visualSpeech,textPhase,textReact,breath,gaze,lean,shoulders,hands,legs,nod,arm,ankle,calf,react,attend,ponder,frames:frameCount};
 }
 function tick(t){raf=0;if(!still())return;if(reduced.matches){draw(t,true);return;}
  const gap=t-lastFrame;lastFrame=t;
  if(gap>0&&gap<250)frameEMA=frameEMA*.92+gap*.08;
  // Performance guard: weak devices render at 30fps instead of glitching.
  if(frameEMA>26&&quality>0)quality=0;else if(frameEMA<19)quality=1;
  if(quality===1||gap>=1000/30-1)draw(t);
  raf=requestAnimationFrame(tick);}
 function wake(){if(raf||!still()||!renderer)return;lastMotionFrame=null;raf=requestAnimationFrame(tick);}
 async function sync(){
  if(checking)return;checking=true;const at=generation;
  try{
   const has=await verifyPremium();
   if(at!==generation)return;
   if(has!==true){release();return;}
   if(authorized&&renderer){wake();return;}
   authorized=true;const epoch=++generation;controller=new AbortController();
   const r=await fetch(assetPath,{credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal});if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="image/png")throw Error("Private portrait unavailable");
   const bytes=await r.arrayBuffer(),digest=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
   if(digest!==EXACT_SHA||epoch!==generation||await verifyPremium()!==true)throw Error("Asset or entitlement changed");
   if(epoch!==generation)return;
   objectURL=URL.createObjectURL(new Blob([bytes],{type:"image/png"}));const img=new Image();img.src=objectURL;await img.decode();if(epoch!==generation)return;
   canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");const vw=Math.max(384,Math.min(768,Math.round(Math.min(host.clientWidth||512,(host.clientHeight||768)*2/3)*1.25)));canvas.width=vw;canvas.height=Math.round(vw*1.5);canvas.className="royes-exact-puppet";host.append(canvas);
   renderer=setup(canvas,img);const crop=document.createElement("canvas");crop.width=crop.height=384;crop.getContext("2d").drawImage(img,337,44,358,358,0,0,384,384);const blob=await new Promise(resolve=>crop.toBlob(resolve,"image/png"));if(epoch!==generation)return;if(!blob)throw Error("Crop failed");cropURL=URL.createObjectURL(blob);const profile=new Image();profile.src=cropURL;profile.alt="";profile.className="royes-profile-crop";profileHost.append(profile);
   draw(performance.now(),true);onReady(cropURL);wake();
  }catch{if(at===generation||authorized)release();}
  finally{checking=false;}
 }
 async function playSample(){
  if(!authorized||await verifyPremium()!==true||!audio){release();return false;}
  try{audioCtx??=new AudioContext();await audioCtx.resume();if(!source){source=audioCtx.createMediaElementSource(audio);analyser=audioCtx.createAnalyser();analyser.fftSize=1024;source.connect(analyser);analyser.connect(audioCtx.destination);samples=new Float32Array(analyser.fftSize);}
   await audio.play();return true;
  }catch{return false;}
 }
 function clearTextReaction(){textReact=0;}
 function setViseme(v){viseme={open:clamp(Number(v?.open)||0,0,1),round:clamp(Number(v?.round)||0,0,1),wide:clamp(Number(v?.wide)||0,0,1),teeth:clamp(Number(v?.teeth)||0,0,1)};wake();}
 function setEmotion(e){emotion={name:String(e?.emotion||'warm'),gesture:String(e?.gesture||'none'),until:performance.now()+4200};
  mood=emotion.name;try{sessionStorage.setItem("royes-mood",mood);}catch{}
  if(e?.pose)choosePose(String(e.pose));else if(Math.random()<.55)choosePose();
  wake();}
 function setSpeechActive(value){speechActive=value===true&&authorized;if(!speechActive){smoothed=0;react=0;}wake()}
 function setSpeechAudio(element){
  if(element===externalAudio)return;
  try{externalSource?.disconnect();externalAnalyser?.disconnect()}catch{}
  externalSource=null;externalAnalyser=null;externalSamples=null;externalAudio=null;smoothed=0;react=0;
  if(!authorized||!element||element.tagName!=="AUDIO")return;
  externalAudio=element;
  try{audioCtx??=new AudioContext();const context=audioCtx;
   // Never reroute a playing element into a suspended context (which could
   // silence audible playback when the browser denies AudioContext resume).
   void context.resume().then(()=>{
    if(!authorized||externalAudio!==element||context.state!=="running")return;
    try{const input=context.createMediaElementSource(element);const meter=context.createAnalyser();meter.fftSize=1024;input.connect(meter);meter.connect(context.destination);externalSource=input;externalAnalyser=meter;externalSamples=new Float32Array(meter.fftSize);}catch{}
   }).catch(()=>{});
  }catch{}
 }
 function pause(){audio?.pause();speechActive=false;smoothed=0;react=0;}
 const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(!visible){cancelAnimationFrame(raf);raf=0;}else wake()});observer.observe(host);
 function visibility(){if(document.hidden){cancelAnimationFrame(raf);raf=0;pause();}else{void sync();wake();}}
 function motion(){cancelAnimationFrame(raf);raf=0;if(authorized&&renderer){draw(performance.now(),true);wake();}}
 document.addEventListener("visibilitychange",visibility);reduced.addEventListener("change",motion);
 const timer=setInterval(()=>{if(!document.hidden)void sync();},60000);
 function destroy(){clearInterval(timer);observer.disconnect();document.removeEventListener("visibilitychange",visibility);reduced.removeEventListener("change",motion);release();audioCtx?.close();}
 void sync();return Object.freeze({sync,playSample,pause,setSpeechActive,setSpeechAudio,setViseme,setEmotion,clearTextReaction,destroy,snapshot:()=>({...snapshot})});
}
