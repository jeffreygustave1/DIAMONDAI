/* Original, private image-based 2D articulated character. No face synthesis,
   camera/microphone access, external models, or approximate "3D" claims.
   A host must provide real server authorization and revocation. */
import {LOOK_IMAGES} from "./looks-data.mjs?v=royes-wardrobe-3";
const EXACT_SHA="40ce40794389e82c3f9e29c6913914179115eff62f80e85063127ce417dbcef0";
const VERT=`attribute vec2 position;varying vec2 uv;void main(){uv=vec2(position.x*.5+.5,.5-position.y*.5);gl_Position=vec4(position,0.,1.);}`;
const FRAG=`
precision highp float;
varying vec2 uv;
uniform sampler2D portrait;uniform sampler2D portraitB;
uniform float fade;uniform vec2 cropA;uniform vec2 cropB;
uniform vec4 mouthLm; // mouth x,y, half-width, chin y (normalized)
uniform vec4 eyesLm; // eye1 x,y eye2 x,y
uniform vec4 glassLm; // glasses center x,y radius x,y
uniform vec4 state; // glassesOff, bookHeld, handRaise, suitAmount
uniform vec4 bookPos; // rest x,y held x,y
uniform vec4 pose; // yaw, tilt radians, breath, blink
uniform vec4 bodyPose; // torso lean, shoulder shift, hands rest, ankles flex
uniform vec4 gesture; // nod, arm emphasis, free foot pivot, grounded calf
uniform vec3 facial; // gaze horizontal/vertical and real audio energy
uniform vec4 mouthShape; // viseme open, round, wide, teeth
uniform vec2 expression; // soft smile amount, warm glow
const vec2 DIM=vec2(1024.,1536.);
float bell(vec2 p,vec2 center,vec2 radius){vec2 q=(p-center)/radius;return exp(-dot(q,q)*2.);}
vec4 pix(vec2 p){vec2 q=p/DIM;vec4 a=texture2D(portrait,clamp(vec2(q.x*cropA.x+cropA.y,q.y),0.,1.));
 if(fade<=.001)return a;vec4 b=texture2D(portraitB,clamp(vec2(q.x*cropB.x+cropB.y,q.y),0.,1.));return mix(a,b,fade);}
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
 vec4 bp=bodyPose*state.w;vec4 gt=gesture*state.w; // suit body warp only on suit
 // Gentle whole-frame life for portrait looks: breath sway, lean, nod.
 float sway=(1.-state.w);
 p.x+=sway*(bp.x*0.+pose.z*1.6+bodyPose.x*2.2);
 p.y+=sway*(pose.z*2.0-gesture.x*1.6);
 p=turn(p,vec2(512.,900.),sway*(pose.y*.55+bodyPose.x*.004));
 // The unchanged chair/background and planted shoe need only one texture
 // sample. Branches are coherent image bands, avoiding per-pixel limb math.
 if(orig.y<850.){
 float upper=mask(p,vec2(520.,369.),vec2(355.,481.))*(1.-smoothstep(660.,810.,p.y));
 float neck=mask(p,vec2(512.,280.),vec2(220.,285.));
 p=turn(p,vec2(518.,760.),bp.x*.020*upper);
 p.x-=bp.x*2.8*neck;
 if(orig.y>280.){
 float shoulderL=mask(orig,vec2(355.,442.),vec2(111.,147.));
 float shoulderR=mask(orig,vec2(686.,440.),vec2(110.,142.));
 float torso=mask(orig,vec2(519.,551.),vec2(150.,173.));
 float elbowL=limb(orig,vec2(325.,543.),vec2(304.,671.),66.);
 float elbowR=limb(orig,vec2(729.,526.),vec2(769.,655.),68.);
 float foreL=limb(orig,vec2(306.,674.),vec2(487.,739.),57.);
 float foreR=limb(orig,vec2(769.,655.),vec2(651.,748.),55.);
 float hands=mask(orig,vec2(578.,755.),vec2(127.,67.));
 p.y-=bp.y*(3.4*shoulderL-3.1*shoulderR+1.6*torso);
 p.x-=bp.y*(2.2*elbowL-2.2*elbowR);
 p.y-=bp.z*(3.0*(foreL+foreR)+3.6*hands);
 p.x-=bp.z*(2.0*(foreL+foreR)+2.4*hands);
 // Gentle resting-hand emphasis propagates from each elbow; hands overlap
 // in the original image and move together to preserve their silhouette.
 float arm=max(max(foreL,foreR),hands);
 p.y-=gt.y*3.4*arm;p.x-=gt.y*1.8*arm;
 }
 }
 // Crossed leg: proximal knee is the pivot; gradual arc through thigh,
 // shin and free heel. Other shoe remains planted; calf bends only slightly.
 if(orig.y>750.){
 float upperCross=mask(orig,vec2(554.,896.),vec2(97.,132.));
 float shin=limb(orig,vec2(555.,944.),vec2(663.,1216.),81.);
 float freeFoot=limb(orig,vec2(663.,1216.),vec2(751.,1437.),68.);
 float freeLeg=max(upperCross*.63,max(shin,freeFoot));
 p=turn(p,vec2(535.,838.),bp.w*.007*freeLeg);
 p=turn(p,vec2(668.,1221.),gt.z*.013*freeFoot);
 float calf=limb(orig,vec2(464.,1020.),vec2(329.,1326.),66.)*(1.-smoothstep(1270.,1390.,orig.y));
 p.x-=gt.w*2.0*calf;p.y-=gt.w*1.0*calf;
 }
 // Shoulder and torso breathing has local weights; the outer chair remains anchored.
 if(orig.y<740.){
 float breathing=bell(p,vec2(514.,510.),vec2(214.,210.))*(1.-smoothstep(600.,740.,p.y));
 p.y+=pose.z*4.4*breathing;p.x+=(p.x-514.)*pose.z*.006*breathing;
 float hair=bell(p,vec2(392.,300.),vec2(95.,230.))+bell(p,vec2(628.,300.),vec2(95.,230.));
 p.x+=pose.z*1.5*hair+bp.x*1.8*hair;p.y+=pose.z*1.1*hair;
 }
 // Neck-centered articulated image-plane head pose. Smooth spatial falloff into neck and hair.
 if(orig.y<490.){
 float w=bell(p,vec2(507.,208.),vec2(240.,243.))*(1.-smoothstep(295.,485.,p.y));
 vec2 pivot=vec2(515.,330.),q=p-pivot;
 p.y-=gt.x*2.4*w;
 float ang=-pose.y*w,c=cos(ang),s=sin(ang);
 p=pivot+mat2(c,-s,s,c)*q;
 p.x-=pose.x*2.2*w;
 }
 vec2 e1=eyesLm.xy*DIM,e2=eyesLm.zw*DIM;
 vec2 mouth=mouthLm.xy*DIM;float mouthHW=mouthLm.z*DIM.x;
 float face=bell(p,mouth+vec2(0.,-mouthHW*.55),vec2(mouthHW*2.6,mouthHW*3.4));
 p.x+=(p.x-mouth.x)*pose.x*.011*face;
 float eye1=mask(p,e1,vec2(mouthHW*.62,mouthHW*.36)),eye2=mask(p,e2,vec2(mouthHW*.62,mouthHW*.36));
 p.x-=facial.x*1.45*(eye1+eye2)*(1.-pose.w);
 p.y-=facial.y*.8*(eye1+eye2)*(1.-pose.w);
 // Lip articulation is bounded and derives only from actual measured playback.
 float speech=clamp(max(facial.z,mouthShape.x),0.,1.),lip=bell(p,mouth,vec2(mouthHW*1.35,mouthHW*.62));
 // Whole mouth moves like a person: jaw drops (chin follows), corners travel
 // with wide/round, upper lip lifts a touch. No pry-open stretch warp.
 float jaw=speech*(1.-mouthShape.w*.35);
 float jawZone=mask(p,vec2(mouth.x,mouth.y+mouthHW*.95),vec2(mouthHW*1.5,mouthHW*1.15));
 p.y-=jaw*mouthHW*.34*jawZone; // sample higher => chin/jaw visually drops
 p.x=mouth.x+(p.x-mouth.x)*(1.+(mouthShape.z*.10-mouthShape.y*.16)*lip);
 float corner=bell(p,mouth+vec2(-mouthHW*.82,mouthHW*.06),vec2(mouthHW*.5,mouthHW*.3))
             +bell(p,mouth+vec2(mouthHW*.82,mouthHW*.06),vec2(mouthHW*.5,mouthHW*.3));
 p.y+=expression.x*mouthHW*.07*corner*(1.-speech*.5);
 p.y-=mouthShape.y*mouthHW*.10*lip; // rounded lips come forward/down slightly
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
 // Layered mouth: cavity, upper teeth, tongue hint, upper+lower lips with
 // moving corners — drawn over her own lips, scaled by speech energy.
 {
  vec2 q=vec2((p.x-mouth.x)/mouthHW,(p.y-mouth.y)/mouthHW);
  q.y-=jaw*.16; // cavity center follows jaw
  float wf=1.+mouthShape.z*.22-mouthShape.y*.30; // wide vs round
  float openH=.05+speech*.52*(1.-mouthShape.w*.30);
  float smileCurve=expression.x*.10*(q.x*q.x-.35);
  vec2 mq=vec2(q.x/wf,q.y-smileCurve*(1.-speech*.6));
  float outer=1.-smoothstep(.86,1.02,length(vec2(mq.x,mq.y/(openH+.30))));
  float cavity=1.-smoothstep(.78,.98,length(vec2(mq.x*.96,mq.y/max(openH,.05))));
  vec3 lipCol=pix(mouth+vec2(0.,-mouthHW*.10)).rgb;
  lipCol=mix(lipCol,vec3(.62,.30,.28),.38);
  vec3 mouthCol=lipCol*(0.92+.16*(1.-smoothstep(-.4,.4,mq.y))); // lower lip catches light
  float audible=smoothstep(.04,.22,speech);
  // interior: dark depth, teeth band up top, tongue low
  vec3 inner=vec3(.16,.05,.045);
  float teethBand=smoothstep(-openH*.95,-openH*.55,mq.y)*(1.-smoothstep(-openH*.15,openH*.25,mq.y));
  inner=mix(inner,vec3(.96,.93,.86),teethBand*clamp(.35+mouthShape.w*.65+speech*.4,0.,1.));
  float tongue=smoothstep(openH*.15,openH*.75,mq.y);
  inner=mix(inner,vec3(.55,.22,.22),tongue*.75);
  mouthCol=mix(mouthCol,inner,cavity*audible);
  // lip seam when closed/closing (m,b,p land shut)
  float seam=exp(-pow(mq.y/(.035+speech*.05),2.))*(1.-smoothstep(.75,1.,abs(mq.x)));
  mouthCol=mix(mouthCol,lipCol*.55,seam*(1.-audible*.7));
  color.rgb=mix(color.rgb,mouthCol,outer*clamp(.25+audible*.75,0.,1.));
 }
 float cheek=bell(p,mouth+vec2(-mouthHW*1.35,-mouthHW*.45),vec2(mouthHW*.95,mouthHW*.62))+bell(p,mouth+vec2(mouthHW*1.35,-mouthHW*.45),vec2(mouthHW*.95,mouthHW*.62));
 color.rgb+=vec3(.045,.018,.0)*cheek*expression.x;
 color.rgb*=vec3(1.045,1.012,.965);
 color.rgb+=vec3(.020,.010,.0)*expression.y;
 // --- Glasses: she removes them herself. Original frames are inpainted out
 // (skin/hair sampled just outside the ring) as the drawn pair lifts away.
 {
  vec2 gc=glassLm.xy*DIM;vec2 gr=glassLm.zw*DIM;
  vec2 g1=gc+vec2(-gr.x*.62,0.),g2=gc+vec2(gr.x*.62,0.);
  float ring1=abs(length((p-g1)/vec2(gr.x*.58,gr.y))-1.);
  float ring2=abs(length((p-g2)/vec2(gr.x*.58,gr.y))-1.);
  float bridge=length(p-gc)/ (gr.x*.35);
  float frameMask=(1.-smoothstep(.05,.16,min(ring1,ring2)))+ (1.-smoothstep(.7,1.,bridge))*.8;
  frameMask=clamp(frameMask,0.,1.)*smoothstep(.02,.35,state.x);
  if(frameMask>.001){
   vec4 skin=pix(p+vec2(0.,gr.y*.85)); // cheek/forehead skin below/above ring
   vec4 skin2=pix(p+vec2(sign(p.x-gc.x)*gr.x*.5,gr.y*.4));
   color=mix(color,mix(skin,skin2,.45),frameMask*.96);
  }
  // Drawn glasses travel face -> hand/chair rest as state.x goes 0->1.
  float t=state.x;float ease=t*t*(3.-2.*t);
  vec2 rest=vec2(.795,.735)*DIM;
  vec2 dc=mix(gc,rest,ease)+vec2(0.,-sin(ease*3.14159)*gr.y*1.1); // lift arc
  float ang=ease*.38;vec2 dp=turn(p,dc,ang)-dc;
  float sc=mix(1.,.82,ease);
  vec2 d1=vec2(-gr.x*.62,0.)*sc,d2=vec2(gr.x*.62,0.)*sc;
  float dr1=abs(length((dp-d1)/ (vec2(gr.x*.58,gr.y)*sc))-1.);
  float dr2=abs(length((dp-d2)/ (vec2(gr.x*.58,gr.y)*sc))-1.);
  float dBridge=(1.-smoothstep(.6,1.,length(dp/(vec2(gr.x*.34,gr.y*.16)*sc))));
  float temple=(1.-smoothstep(.02,.09,abs(dp.y+gr.y*.25*sc)/gr.y))*
    smoothstep(gr.x*1.05,gr.x*1.2,abs(dp.x))*(1.-smoothstep(gr.x*1.55,gr.x*1.75,abs(dp.x)));
  float drawn=clamp((1.-smoothstep(.045,.13,min(dr1,dr2)))+dBridge+temple*(1.-ease),0.,1.);
  float lens=clamp((1.-smoothstep(.9,1.,length((dp-d1)/(vec2(gr.x*.58,gr.y)*sc))))+
                   (1.-smoothstep(.9,1.,length((dp-d2)/(vec2(gr.x*.58,gr.y)*sc)))),0.,1.);
  color.rgb=mix(color.rgb,vec3(1.02,.98,.94),lens*.06);
  color.rgb=mix(color.rgb,vec3(.23,.13,.08),drawn*.92);
 }
 // --- Her book: rests on the chair beside her; she picks it up and holds it.
 {
  float t=state.y;float ease=t*t*(3.-2.*t);
  vec2 bc=mix(bookPos.xy,bookPos.zw,ease)*DIM;
  bc.y-=sin(ease*3.14159)*46.;
  float ang=mix(-.14,.06,ease);
  vec2 bp=turn(p,bc,ang)-bc;
  vec2 half=vec2(74.,98.);
  // soft contact shadow
  float shadow=1.-smoothstep(.7,1.15,length((p-bc-vec2(10.,half.y*.92))/vec2(half.x*1.25,26.)));
  color.rgb*=1.-shadow*.28;
  vec2 d=abs(bp)-half;
  float box=length(max(d,0.))+min(max(d.x,d.y),0.);
  float inside=1.-smoothstep(-2.,1.5,box);
  if(inside>.001){
   vec3 cover=mix(vec3(.36,.16,.14),vec3(.48,.22,.17),smoothstep(-half.x,half.x,bp.x));
   vec3 pages=vec3(.93,.88,.76);
   vec3 bookCol=cover;
   float pageEdge=smoothstep(half.x-13.,half.x-9.,bp.x);
   bookCol=mix(bookCol,pages,pageEdge);
   float spine=1.-smoothstep(-half.x+12.,-half.x+16.,bp.x);
   bookCol=mix(bookCol,cover*.62,spine);
   float band=exp(-pow((bp.y+half.y*.52)/5.,2.))+exp(-pow((bp.y-half.y*.55)/5.,2.));
   bookCol+=vec3(.30,.22,.08)*band; // gilt bands
   float title=smoothstep(.55,.9,sin(bp.y*.55)*sin(bp.x*.3))*
     (1.-smoothstep(half.x*.45,half.x*.6,abs(bp.x)))*(1.-smoothstep(half.y*.3,half.y*.42,abs(bp.y+half.y*.1)));
   bookCol=mix(bookCol,vec3(.85,.70,.42),title*.5);
   float sheen=(1.-smoothstep(-half.x,half.x,bp.x+bp.y*.6))*.10;
   color.rgb=mix(color.rgb,bookCol+sheen,inside);
  }
 }
 gl_FragColor=color;
}
`;
function shader(gl,type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
function makeTex(gl,image){const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return tex;}
function setup(canvas,image){
 const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:"low-power"});if(!gl)throw Error("WebGL unavailable");
 const program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,VERT));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const a=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const texA=makeTex(gl,image);let texB=makeTex(gl,image);
 const U=n=>gl.getUniformLocation(program,n);
 const loc={gesture:U("gesture"),bodyPose:U("bodyPose"),pose:U("pose"),facial:U("facial"),mouthShape:U("mouthShape"),expression:U("expression"),fade:U("fade"),cropA:U("cropA"),cropB:U("cropB"),mouthLm:U("mouthLm"),eyesLm:U("eyesLm"),glassLm:U("glassLm"),state:U("state"),bookPos:U("bookPos"),portrait:U("portrait"),portraitB:U("portraitB")};
 return {
  setTextureB(img){const old=texB;texB=makeTex(gl,img);gl.deleteTexture(old);},
  commitBtoA(img){const old=texA;/* swap by re-upload */gl.bindTexture(gl.TEXTURE_2D,texA);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);},
  render(p,f,b,g,m,e,x){gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texA);gl.uniform1i(loc.portrait,0);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,texB);gl.uniform1i(loc.portraitB,1);
   gl.uniform4fv(loc.pose,p);gl.uniform4fv(loc.bodyPose,b);gl.uniform3fv(loc.facial,f);gl.uniform4fv(loc.gesture,g);
   gl.uniform4fv(loc.mouthShape,m);gl.uniform2fv(loc.expression,e);
   gl.uniform1f(loc.fade,x.fade);gl.uniform2fv(loc.cropA,x.cropA);gl.uniform2fv(loc.cropB,x.cropB);
   gl.uniform4fv(loc.mouthLm,x.mouthLm);gl.uniform4fv(loc.eyesLm,x.eyesLm);gl.uniform4fv(loc.glassLm,x.glassLm);
   gl.uniform4fv(loc.state,x.state);gl.uniform4fv(loc.bookPos,x.bookPos);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);},
  dispose(){gl.deleteTexture(texA);gl.deleteTexture(texB);gl.deleteBuffer(buf);gl.deleteProgram(program);gl.getExtension("WEBGL_lose_context")?.loseContext();}};
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function mountRoyePuppet(host,{profileHost,verifyPremium,assetPath="/private/royes.png",audio,getMotionState=()=>"idle",getTextActivity=()=>null,onReady=()=>{},onRelease=()=>{}}){
 if(typeof verifyPremium!=="function"||!host||!profileHost)throw Error("Verified host required");
 let speechActive=false,viseme={open:0,round:0,wide:0,teeth:0},visemeTarget={open:0,round:0,wide:0,teeth:0},emotion={name:'warm',gesture:'none',until:0},externalAudio=null,externalSource=null,externalAnalyser=null,externalSamples=null;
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
 // ---- Wardrobe: 4 looks. Suit = serious/work, others warm casual. ----
 const LOOKS={
  suit:{label:"Suit",crop:[1,0],mouth:[.482,.151,.032,.185],eyes:[.440,.110,.511,.103],glass:[.476,.106,.052,.024],book:[.84,.70,.52,.60]},
  cream:{label:"Cream knit",crop:[.8333,.0833],mouth:[.534,.454,.080,.536],eyes:[.494,.321,.666,.352],glass:[.584,.335,.095,.052],book:[.83,.84,.50,.86]},
  terracotta:{label:"Terracotta wrap",crop:[.8333,.0833],mouth:[.483,.424,.084,.491],eyes:[.446,.300,.600,.327],glass:[.534,.314,.092,.050],book:[.83,.84,.50,.86]},
  sage:{label:"Sage cardigan",crop:[.8333,.0833],mouth:[.492,.461,.074,.544],eyes:[.458,.326,.629,.366],glass:[.546,.340,.095,.052],book:[.83,.84,.50,.86]}};
 const lookImages={};let lookName="suit",lookFrom="suit",lookFade=1,lookImagesReady=false;
 let glassesOff=0,glassesTarget=0,bookHeld=0,bookTarget=0,handRaise=0;
 let nextLifeShift=40,lifeAction=null,lifeActionUntil=0;
 // ---- Daily life engine (her simulated life inside Diamond) ----
 const BOOKS=["a novel about a lighthouse keeper","poems by a Haitian writer","a book on how habits form","a travel memoir about the Caribbean","a mystery set in New Orleans"];
 function lifeNow(date=new Date()){
  const h=date.getHours()+date.getMinutes()/60,day=date.getDate();
  if(h>=5&&h<8)return{activity:"waking up with coffee",look:"cream",pose:"relaxed",glasses:0,book:0,energy:.55,mood:"calm",next:"getting ready for morning work",light:.75};
  if(h>=8&&h<12)return{activity:"morning work",look:"suit",pose:"leanIn",glasses:0,book:0,energy:.85,mood:"serious",next:"a midday break with her book",light:.45};
  if(h>=12&&h<14)return{activity:"midday break, reading",look:"terracotta",pose:"crossed",glasses:0,book:1,energy:.7,mood:"warm",next:"afternoon work",light:.6};
  if(h>=14&&h<18)return{activity:"afternoon work",look:day%2?"suit":"terracotta",pose:"folded",glasses:0,book:0,energy:.8,mood:"thinking",next:"winding down for the evening",light:.5};
  if(h>=18&&h<22)return{activity:"evening relax time",look:"sage",pose:"leanBack",glasses:day%2?1:0,book:day%3?1:0,energy:.6,mood:"happy",next:"night wind-down",light:.85};
  return{activity:"night wind-down",look:"sage",pose:"crossed",glasses:1,book:1,energy:.35,mood:"calm",next:"sleep, then coffee in the morning",light:1};
 }
 let life=lifeNow(),lifeKey="";
 function diary(entry){
  try{const today=new Date().toDateString();let d=JSON.parse(localStorage.getItem("royes-diary")||"{}");
   if(d.date!==today)d={date:today,entries:[]};
   if(!d.entries.includes(entry)){d.entries.push(entry);d.entries=d.entries.slice(-8);localStorage.setItem("royes-diary",JSON.stringify(d));}
  }catch{}
 }
 function applyLife(force=false){
  const next=lifeNow(),key=next.activity;
  if(!force&&key===lifeKey)return;life=next;lifeKey=key;
  mood=life.mood;glassesTarget=life.glasses;bookTarget=life.book;choosePose(life.pose);
  const stored=(()=>{try{return localStorage.getItem("royes-look")}catch{return null}})();
  if(!stored||force)setLook(life.look,{byHer:true});
  const book=BOOKS[new Date().getDate()%BOOKS.length];
  diary(life.activity==="midday break, reading"||life.activity==="night wind-down"
    ?`Reading ${book}.`:`${life.activity[0].toUpperCase()+life.activity.slice(1)} — feeling ${life.mood}.`);
 }
 function lifeContext(){
  let entries=[];try{entries=JSON.parse(localStorage.getItem("royes-diary")||"{}").entries||[]}catch{}
  return{activity:life.activity,next:life.next,energy:life.energy,mood,look:lookName,
   glasses:glassesTarget?"off":"on",book:bookTarget?"holding her book":"book beside her",
   diary:entries.slice(-4),localTime:new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})};
 }
 async function loadLookImages(){
  if(lookImagesReady)return;lookImagesReady=true;
  const names=["cream","terracotta","sage"];
  await Promise.all(names.map((n,i)=>new Promise(res=>{const img=new Image();img.onload=()=>{lookImages[n]=img;res()};img.onerror=res;img.src=LOOK_IMAGES[i];})));
 }
 function setLook(name,{byHer=false,member=false}={}){
  if(!LOOKS[name]||name===lookName&&lookFade>=1)return false;
  if(member){try{localStorage.setItem("royes-look",name)}catch{}}
  const target=lookImages[name]||(name==="suit"?lookImages.suit:null);
  if(!target){void loadLookImages().then(()=>setLook(name,{byHer,member}));return true;}
  if(renderer)renderer.setTextureB(target);
  lookFrom=lookName;lookName=name;lookFade=0;wake();return true;
 }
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
  speechActive=false;viseme={open:0,round:0,wide:0,teeth:0};visemeTarget={...viseme};setSpeechAudio(null);react=attend=ponder=textReact=0;motionTime=0;lastMotionFrame=null;generation++;controller?.abort();controller=null;authorized=false;cancelAnimationFrame(raf);raf=0;renderer?.dispose();renderer=null;host.replaceChildren();profileHost.replaceChildren();canvas=null;audio?.pause();if(cropURL)URL.revokeObjectURL(cropURL);cropURL="";onRelease();if(objectURL)URL.revokeObjectURL(objectURL);objectURL="";snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:frameCount};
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
   // Coarticulation: lips glide between shapes, never snap or pry.
   if(dt){for(const k of["open","round","wide","teeth"]){
     const rate=k==="open"?(visemeTarget.open>viseme.open?16:13):7;
     viseme[k]+=(visemeTarget[k]-viseme[k])*(1-Math.exp(-dt*rate));}}
   // Glasses/book transitions + hand rising to temple / to the book.
   if(dt&&!staticPose){
     const beforeG=glassesOff,beforeB=bookHeld;
     glassesOff=approach(glassesOff,glassesTarget,.75);
     bookHeld=approach(bookHeld,bookTarget,.65);
     handRaise=approach(handRaise,Math.max(Math.abs(glassesOff-beforeG)*22,Math.abs(bookHeld-beforeB)*16,lifeAction==="sip"?.8:0),3.2);
     if(seconds>=nextLifeShift){ // small autonomous life shifts
       nextLifeShift=seconds+35+Math.random()*50;
       const acts=["sip","stretch","read","glasses","book"];
       lifeAction=acts[Math.floor(Math.random()*acts.length)];lifeActionUntil=seconds+4;
       if(lifeAction==="read")bookTarget=1;
       if(lifeAction==="glasses")glassesTarget=glassesTarget?0:1;
       if(lifeAction==="book")bookTarget=bookTarget?0:1;
       if(lifeAction==="stretch")choosePose("leanBack");
     }
     if(lifeAction&&seconds>lifeActionUntil)lifeAction=null;
     if(lifeAction==="sip"){head+=.012;hands+=.5;}
     if(lifeAction==="read"){gazeY+=.55;head+=.010;}
     if(Math.floor(seconds)%30===0)applyLife();
   }
   if(lookFade<1&&dt){lookFade=Math.min(1,lookFade+dt/1.15);
     if(lookFade>=1&&renderer&&lookImages[lookName])renderer.commitBtoA(lookImages[lookName]);}
   const LA=LOOKS[lookFrom]||LOOKS.suit,LB=LOOKS[lookName]||LOOKS.suit;
   const mix4=(a,b)=>a.map((v,i)=>v+(b[i]-v)*lookFade);
   shoulders+=handRaise*.55;hands+=handRaise*.7;arm+=handRaise*.6;
   renderer.render([yaw,head,breath,blink],[gaze,gazeY,Math.max(energy,visualSpeech,viseme.open*.9)],[lean,shoulders,hands,legs],[nod,arm,ankle,calf],
     [viseme.open,viseme.round,viseme.wide,viseme.teeth],[smile,life.light],
     {fade:lookFade,cropA:LA.crop,cropB:LB.crop,mouthLm:mix4(LA.mouth,LB.mouth),eyesLm:mix4(LA.eyes,LB.eyes),
      glassLm:mix4(LA.glass,LB.glass),state:[glassesOff,bookHeld,handRaise,lookName==="suit"?1-lookFade:lookFrom==="suit"?lookFade:0],
      bookPos:mix4(LA.book,LB.book)});
   frameCount++;snapshot={authorized,head,blink,smile,pose:poseName,mood,look:lookName,glassesOff,bookHeld,life:life.activity,mouth:Math.max(energy,visualSpeech),audioMouth:energy,visualSpeech,textPhase,textReact,breath,gaze,lean,shoulders,hands,legs,nod,arm,ankle,calf,react,attend,ponder,frames:frameCount};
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
   lookImages.suit=img;await loadLookImages();if(epoch!==generation)return;
   try{const stored=localStorage.getItem("royes-look");if(stored&&LOOKS[stored]&&stored!=="suit"){lookFrom="suit";lookName=stored;}}catch{}
   canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");const vw=Math.max(384,Math.min(768,Math.round(Math.min(host.clientWidth||512,(host.clientHeight||768)*2/3)*1.25)));canvas.width=vw;canvas.height=Math.round(vw*1.5);canvas.className="royes-exact-puppet";host.append(canvas);
   renderer=setup(canvas,img);
   if(lookName!=="suit"&&lookImages[lookName]){renderer.setTextureB(lookImages[lookName]);lookFade=1;lookFrom=lookName;renderer.commitBtoA(lookImages[lookName]);}
   applyLife(true);const crop=document.createElement("canvas");crop.width=crop.height=384;crop.getContext("2d").drawImage(img,337,44,358,358,0,0,384,384);const blob=await new Promise(resolve=>crop.toBlob(resolve,"image/png"));if(epoch!==generation)return;if(!blob)throw Error("Crop failed");cropURL=URL.createObjectURL(blob);const profile=new Image();profile.src=cropURL;profile.alt="";profile.className="royes-profile-crop";profileHost.append(profile);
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
 function setViseme(v){visemeTarget={open:clamp(Number(v?.open)||0,0,1),round:clamp(Number(v?.round)||0,0,1),wide:clamp(Number(v?.wide)||0,0,1),teeth:clamp(Number(v?.teeth)||0,0,1)};wake();}
 function setEmotion(e){emotion={name:String(e?.emotion||'warm'),gesture:String(e?.gesture||'none'),until:performance.now()+4200};
  mood=emotion.name;try{sessionStorage.setItem("royes-mood",mood);}catch{}
  if(e?.pose)choosePose(String(e.pose));else if(Math.random()<.55)choosePose();
  if(e?.glasses==="off")glassesTarget=1;if(e?.glasses==="on")glassesTarget=0;
  if(e?.prop==="book")bookTarget=1;if(e?.prop==="putdown")bookTarget=0;
  if(e?.look&&LOOKS[e.look])setLook(e.look,{byHer:true});
  if(mood==="serious"&&Math.random()<.6)setLook("suit",{byHer:true});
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
 void sync();return Object.freeze({sync,playSample,pause,setSpeechActive,setSpeechAudio,setViseme,setEmotion,clearTextReaction,destroy,
  setLook:name=>setLook(name,{member:true}),getLook:()=>lookName,looks:()=>Object.keys(LOOKS),
  life:lifeContext,snapshot:()=>({...snapshot})});
}
