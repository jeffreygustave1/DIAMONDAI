/* Original, private image-based 2D articulated character. No face synthesis,
   camera/microphone access, external models, or approximate "3D" claims.
   A host must provide real server authorization and revocation. */
const EXACT_SHA="40ce40794389e82c3f9e29c6913914179115eff62f80e85063127ce417dbcef0";
const VERT=`attribute vec2 position;varying vec2 uv;void main(){uv=vec2(position.x*.5+.5,.5-position.y*.5);gl_Position=vec4(position,0.,1.);}`;
const FRAG=`
precision highp float;
varying vec2 uv;
uniform sampler2D portrait;
uniform float conversationBlend;
uniform vec4 pose; // yaw, tilt radians, breath, blink
uniform vec4 bodyPose; // torso lean, shoulder shift, hands rest, ankles flex
uniform vec4 gesture; // nod, arm emphasis, free foot pivot, grounded calf
uniform vec3 facial; // gaze horizontal/vertical and real audio energy
uniform vec3 articulation; // bilateral shrug and focused foot flex
uniform float smilePose; // small closed-mouth expression; not speech
const vec2 DIM=vec2(1024.,1536.);
float bell(vec2 p,vec2 center,vec2 radius){vec2 q=(p-center)/radius;return exp(-dot(q,q)*2.);}
vec4 pix(vec2 p){
 vec4 color=texture2D(portrait,clamp(p/DIM,0.,1.));
 // Only feather low-alpha fringe in the desktop conversation. Opaque
 // character/face/wardrobe pixels and original private source are untouched;
 // the call and mobile retain the high-alpha silhouette.
 color.a*=mix(1.,smoothstep(0.,.82,color.a),conversationBlend);
 return color;
}
// The exact source has faint residual alpha and arbitrary RGB in its
// transparent margins. Clear these pixels on every surface and supply
// premultiplied (not straight) RGBA to the browser compositor. This prevents
// translucent-canvas rectangles/halos without changing the high-alpha artwork
// or touching its private source, portrait crop, animation or layout.
vec4 surfaceColor(vec4 color){
 color.a*=smoothstep(8./255.,32./255.,color.a);
 return vec4(color.rgb*color.a,color.a);
}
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
 if(orig.x<150.||orig.x>900.||orig.y>1535.){gl_FragColor=surfaceColor(pix(p));return;}
 if(orig.y<850.){
 float upper=mask(p,vec2(520.,369.),vec2(355.,481.))*(1.-smoothstep(660.,810.,p.y));
 float neck=mask(p,vec2(512.,280.),vec2(220.,285.));
 p=turn(p,vec2(518.,760.),bodyPose.x*.052*upper);
 p.x-=bodyPose.x*3.8*neck;
 if(orig.y>280.){
 float shoulderL=mask(orig,vec2(355.,442.),vec2(111.,147.));
 float shoulderR=mask(orig,vec2(686.,440.),vec2(110.,142.));
 float torso=mask(orig,vec2(519.,551.),vec2(150.,173.));
 float elbowL=limb(orig,vec2(325.,543.),vec2(304.,671.),66.);
 float elbowR=limb(orig,vec2(729.,526.),vec2(769.,655.),68.);
 float foreL=limb(orig,vec2(306.,674.),vec2(487.,739.),57.);
 float foreR=limb(orig,vec2(769.,655.),vec2(651.,748.),55.);
 float hands=mask(orig,vec2(578.,755.),vec2(127.,67.));
 p.y-=bodyPose.y*(12.2*shoulderL-10.5*shoulderR+4.6*torso);
 p.y-=articulation.x*(16.*(shoulderL+shoulderR)+4.0*torso);
 p.x-=bodyPose.y*(8.5*elbowL-8.5*elbowR);
 p.y-=bodyPose.z*(9.4*(foreL+foreR)+11.5*hands);
 p.x-=bodyPose.z*(6.4*(foreL+foreR)+7.8*hands);
 // Gentle resting-hand emphasis propagates from each elbow; hands overlap
 // in the original image and move together to preserve their silhouette.
 float arm=max(max(foreL,foreR),hands);
 p.y-=gesture.y*16.0*arm;p.x-=gesture.y*8.0*arm;
 p=turn(p,vec2(310.,674.),gesture.y*.020*foreL);
 p=turn(p,vec2(769.,655.),-gesture.y*.018*foreR);
 }
 }
 // Crossed leg: proximal knee is the pivot; gradual arc through thigh,
 // shin and free heel. Other shoe remains planted; calf bends only slightly.
 if(orig.y>750.){
 float upperCross=mask(orig,vec2(554.,896.),vec2(97.,132.));
 float shin=limb(orig,vec2(555.,944.),vec2(663.,1216.),81.);
 float freeFoot=limb(orig,vec2(663.,1216.),vec2(751.,1437.),68.);
 float freeLeg=max(upperCross*.63,max(shin,freeFoot));
 p=turn(p,vec2(535.,838.),bodyPose.w*.039*freeLeg);
 p=turn(p,vec2(668.,1221.),gesture.z*.058*freeFoot);
 // Toe pivots around the crossed ankle, not a whole-image translation.
 p=turn(p,vec2(719.,1340.),articulation.y*.105*mask(orig,vec2(748.,1412.),vec2(101.,109.)));
 float calf=limb(orig,vec2(464.,1020.),vec2(329.,1326.),66.)*(1.-smoothstep(1270.,1390.,orig.y));
 p.x-=gesture.w*7.4*calf;p.y-=gesture.w*4.1*calf;
 // Heel stays still, image-plane toe lift on the lower-left planted shoe.
 // No displacement of the crossed foot from this channel.
 float grounded=mask(orig,vec2(256.,1490.),vec2(105.,111.))*(1.-smoothstep(305.,360.,orig.x));
 p=turn(p,vec2(344.,1428.),articulation.z*.24*grounded);
 }
 // Shoulder and torso breathing has local weights; the outer chair remains anchored.
 if(orig.y<740.){
 float breathing=bell(p,vec2(514.,510.),vec2(214.,210.))*(1.-smoothstep(600.,740.,p.y));
 p.y+=pose.z*4.5*breathing;p.x+=(p.x-514.)*pose.z*.0045*breathing;
 }
 // Neck-centered articulated image-plane head pose. Smooth spatial falloff into neck and hair.
 if(orig.y<490.){
 float w=bell(p,vec2(507.,208.),vec2(240.,243.))*(1.-smoothstep(295.,485.,p.y));
 vec2 pivot=vec2(515.,330.),q=p-pivot;
 p.y-=gesture.x*7.1*w;
 float ang=-pose.y*w,c=cos(ang),s=sin(ang);
 p=pivot+mat2(c,-s,s,c)*q;
 p.x-=pose.x*3.0*w;
 }
 // No facial math outside the finite facial area.
 if(p.y>365.||p.x<315.||p.x>685.){gl_FragColor=surfaceColor(pix(p));return;}
 // Small face yaw distortion moves the visible features without panning the body.
 float face=bell(p,vec2(500.,202.),vec2(92.,126.));
 p.x+=(p.x-500.)*pose.x*.011*face;
 vec2 e1=vec2(451.,169.),e2=vec2(523.,158.);
 float eye1=mask(p,e1,vec2(20.0,11.6)),eye2=mask(p,e2,vec2(20.0,11.6));
 p.x-=facial.x*1.45*(eye1+eye2)*(1.-pose.w);
 p.y-=facial.y*.8*(eye1+eye2)*(1.-pose.w);
 // Lip articulation is bounded and derives only from actual measured playback.
 vec2 mouth=vec2(494.,232.);
 float speech=clamp(facial.z,0.,1.),lip=bell(p,mouth,vec2(43.,19.));
 // Text replies can lift the existing mouth corners and cheeks subtly.
 // This is a closed-mouth smile on the approved portrait, never jaw opening.
 float smile=clamp(smilePose,0.,1.)*(1.-speech);
 float leftCorner=bell(p,mouth+vec2(-21.,1.),vec2(16.,14.));
 float rightCorner=bell(p,mouth+vec2(21.,1.),vec2(16.,14.));
 p.y+=smile*2.7*(leftCorner+rightCorner);
 p.x-=smile*.022*(p.x-mouth.x)*(leftCorner+rightCorner);

 p.y=mouth.y+(p.y-mouth.y)/(1.+speech*.72*lip);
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
 float opening=1.-smoothstep(.72,1.,length(vec2(lipP.x/(21.+speech*3.),seam/(.42+speech*5.9))));
 float audible=smoothstep(.07,.30,speech);
 color.rgb=mix(color.rgb,pix(vec2(494.,233.)).rgb*.38,opening*audible*.87);
 gl_FragColor=surfaceColor(color);
}
`;
function shader(gl,type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
function setup(canvas,image){
 const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true,powerPreference:"low-power"});if(!gl)throw Error("WebGL unavailable");
 const program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,VERT));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const a=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const conversationBlend=gl.getUniformLocation(program,"conversationBlend"),gesture=gl.getUniformLocation(program,"gesture"),bodyPose=gl.getUniformLocation(program,"bodyPose"),pose=gl.getUniformLocation(program,"pose"),facial=gl.getUniformLocation(program,"facial"),smilePose=gl.getUniformLocation(program,"smilePose"),articulation=gl.getUniformLocation(program,"articulation");
 return {mode:"webgl",render(p,f,b,g,blend=0,smile=0,extra=[0,0,0]){gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform4fv(pose,p);gl.uniform4fv(bodyPose,b);gl.uniform3fv(facial,f);gl.uniform4fv(gesture,g);gl.uniform1f(conversationBlend,blend);gl.uniform1f(smilePose,smile);gl.uniform3fv(articulation,[extra[0]||0,extra[1]||0,extra[2]||0]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);},groundedPixels(){const x=Math.floor(canvas.width*185/1024),w=Math.ceil(canvas.width*190/1024),h=Math.ceil(canvas.height*190/1536),buf=new Uint8Array(w*h*4);gl.readPixels(x,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);return buf;},crossedPixels(){const x=Math.floor(canvas.width*650/1024),w=Math.ceil(canvas.width*215/1024),h=Math.ceil(canvas.height*256/1536),buf=new Uint8Array(w*h*4);gl.readPixels(x,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);return buf;},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buf);gl.deleteProgram(program);gl.getExtension("WEBGL_lose_context")?.loseContext();}};
}
// CPU Canvas2D fallback for systems without usable WebGL. Same verified
// source artwork, same shared pose/audio clock. No new image or 3D claim.
// Precompute small, smoothly weighted local displacements; the chair and
// margins remain anchored. Bound pixel work independently of device DPR.
function setupCanvas2D(canvas,image){
 const width=Math.min(384,canvas.width),height=Math.round(width*1.5);
 const scratch=document.createElement("canvas");scratch.width=width;scratch.height=height;
 const display=canvas.getContext("2d",{alpha:true});const ctx=scratch.getContext("2d",{alpha:true,willReadFrequently:true});if(!ctx||!display)throw Error("Canvas unavailable");
 ctx.drawImage(image,0,0,width,height);
 const src=ctx.getImageData(0,0,width,height).data,out=ctx.createImageData(width,height),n=width*height;
 // Coefficients are in source-artwork coordinates, then scaled to the buffer.
 const fields=Array.from({length:19},()=>new Float32Array(n)),sx=width/1024,sy=height/1536;
 const bell2=(x,y,cx,cy,rx,ry)=>Math.exp(-2*(((x-cx)/rx)**2+((y-cy)/ry)**2));
 const weight=(x,y,cx,cy,rx,ry)=>{const r=Math.hypot((x-cx)/rx,(y-cy)/ry);const t=Math.max(0,Math.min(1,(r-.65)/.35));return 1-t*t*(3-2*t)};
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i,x=i/sx,y=j/sy;
  if(x<150||x>900||y>1535)continue;
  const head=bell2(x,y,507,208,240,243)*(1-Math.max(0,Math.min(1,(y-295)/190)));
  const upper=weight(x,y,520,369,355,481)*(1-Math.max(0,Math.min(1,(y-660)/150)));
  const left=weight(x,y,355,442,111,147),right=weight(x,y,686,440,110,142);
  const hands=weight(x,y,578,755,127,67)+.6*weight(x,y,390,710,120,78)+.6*weight(x,y,715,693,100,82);
  const legs=weight(x,y,605,1080,126,250),foot=weight(x,y,715,1350,82,135);
  const breath=bell2(x,y,514,510,214,210)*(1-Math.max(0,Math.min(1,(y-600)/140)));
  fields[0][k]=-3*head*sx;fields[1][k]=(y-330)*head*sx;fields[2][k]=-(x-515)*head*sy;
  fields[3][k]=-(y-760)*.052*upper*sx;fields[4][k]=(x-518)*.052*upper*sy;
  fields[5][k]=(-12.2*left+10.5*right)*sy;fields[6][k]=-8*hands*sx;fields[7][k]=-11.5*hands*sy;
  fields[8][k]=(y-838)*.039*legs*sx;fields[9][k]=(y-1221)*.058*foot*sx;
  fields[10][k]=4.5*breath*sy;fields[11][k]=-7.1*head*sy;
  fields[12][k]=(y-232)*bell2(x,y,494,232,43,19)*sy;fields[13][k]=3.8*bell2(x,y,494,232,52,23)*Math.min(1,Math.abs(x-494)/35)*sy;
  fields[14][k]=-16*(left+right)*sy;const toe=weight(x,y,748,1412,101,109);fields[15][k]=(y-1340)*.105*toe*sx;fields[16][k]=-(x-719)*.105*toe*sy;
  const grounded=weight(x,y,256,1490,105,111)*(1-Math.max(0,Math.min(1,(x-305)/55)));fields[17][k]=(y-1428)*.24*grounded*sx;fields[18][k]=-(x-344)*.24*grounded*sy;
 }
 const alpha=Array.from({length:256},(_,a)=>{const t=Math.max(0,Math.min(1,(a-8)/24));return Math.round(a*t*t*(3-2*t))});
 const smooth=(a)=>{const t=Math.max(0,Math.min(1,a/.82));return t*t*(3-2*t)};
 return {mode:"canvas2d",render(p,f,b,g,blend=0,smile=0,extra=[0,0,0]){
  const dest=out.data,energy=Math.max(0,Math.min(1,f[2]));
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const k=j*width+i,ix=k*4;
   const dx=p[0]*fields[0][k]-p[1]*fields[1][k]+b[0]*fields[3][k]+(b[2]+g[1]*.7)*fields[6][k]+b[3]*fields[8][k]+g[2]*fields[9][k]+extra[1]*fields[15][k]+(extra[2]||0)*fields[17][k];
   const dy=-p[1]*fields[2][k]+b[0]*fields[4][k]+b[1]*fields[5][k]+(b[2]+g[1]*.8)*fields[7][k]+p[2]*fields[10][k]+g[0]*fields[11][k]-energy*.42*fields[12][k]+smile*fields[13][k]+extra[0]*fields[14][k]+extra[1]*fields[16][k]+(extra[2]||0)*fields[18][k];
   const x=Math.max(0,Math.min(width-1,i+dx)),y=Math.max(0,Math.min(height-1,j+dy)),x0=x|0,y0=y|0,u=x-x0,v=y-y0,x1=Math.min(width-1,x0+1),y1=Math.min(height-1,y0+1);
   const a00=(y0*width+x0)*4,a10=(y0*width+x1)*4,a01=(y1*width+x0)*4,a11=(y1*width+x1)*4;
   for(let c=0;c<4;c++)dest[ix+c]=((src[a00+c]*(1-u)+src[a10+c]*u)*(1-v)+(src[a01+c]*(1-u)+src[a11+c]*u)*v);
   let a=alpha[dest[ix+3]];if(blend)a=Math.round(a*smooth(a/255));dest[ix+3]=a;
  }
  ctx.putImageData(out,0,0);display.clearRect(0,0,canvas.width,canvas.height);display.drawImage(scratch,0,0,canvas.width,canvas.height);
 },groundedPixels(){const x=Math.floor(canvas.width*185/1024),w=Math.ceil(canvas.width*190/1024),h=Math.ceil(canvas.height*190/1536);return display.getImageData(x,canvas.height-h,w,h).data;},crossedPixels(){const x=Math.floor(canvas.width*650/1024),w=Math.ceil(canvas.width*215/1024),h=Math.ceil(canvas.height*256/1536);return display.getImageData(x,canvas.height-h,w,h).data;},dispose(){ctx.clearRect(0,0,width,height);display.clearRect(0,0,canvas.width,canvas.height);scratch.width=0;scratch.height=0;}};
}

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// One deterministic eased pose clock, shared by every visible surface. The
// authored seated posture is always the rest pose. State changes trigger
// coherent weight transfers and hand/head responses rather than all joints
// performing independent repetitive oscillations.
const ease=v=>{v=clamp(v,0,1);return v*v*v*(v*(v*6-15)+10)};
const mix=(a,b,t)=>a+(b-a)*t;
function smoothNoise(t,rate,seed){
 const x=t*rate+seed,n=Math.floor(x),u=ease((x-n-.13)/.70);
 const val=i=>Math.sin(i*2.173+seed*8.317)*.72+Math.sin(i*4.37+seed*2.4)*.28;
 return mix(val(n),val(n+1),u);
}
function pulse(age,start,duration,rise=.26,fall=.35){
 const t=(age-start)/duration;if(t<=0||t>=1)return 0;
 return ease(t/rise)*ease((1-t)/fall);
}
// Different timings within bounded windows create brief intentional
// actions and genuine rest periods, rather than a sinusoid in every limb.
// Stateless hashing keeps motion repeatable across 12/30 fps mirrors.
function seeded(n,seed){
 const x=Math.sin((n+1)*127.1+seed*311.7)*43758.5453123;
 return x-Math.floor(x);
}
function relaxedShift(t,period,offset,seed){
 const x=(t+offset)/period,n=Math.floor(x),age=(x-n)*period;
 const direction=seeded(n,seed)>.48?1:-1;
 const start=.8+seeded(n,seed+1)*2.4,duration=3.8+seeded(n,seed+3)*2.2;
 // Ease into a small weight transfer; hold; ease out completely.
 return direction*(.75+seeded(n,seed+7)*.25)*pulse(age,start,duration,.31,.34);
}
// Eyes normally hold a fixation then perform a quick saccade. The slower
// head motion trails these targets, preserving the original eye/face pixels.
function gazeFixation(time,period,seed){
 const x=time/period,n=Math.floor(x),age=(x-n)*period;
 const old=(seeded(n-1,seed)*2-1)*.85,next=(seeded(n,seed)*2-1)*.85;
 return mix(old,next,ease(age/.11));
}
function livingBlink(time){
 const period=5.8,n=Math.floor(time/period),age=time%period;
 const start=.65+seeded(n,8.7)*3.85;
 const blink=at=>{const delta=age-at;return Math.exp(-Math.pow(delta/(delta<0?.046:.091),2));};
 // Most blinks are single; occasional double blinks also occur naturally.
 return Math.max(blink(start),seeded(n,11.1)>.89?blink(start+.25):0);
}
import {AVATAR_ACTIONS,normalizeAvatarAction} from "./avatar-actions.mjs?v=4";
const zeroPose=()=>({head:0,blink:0,breath:0,gaze:0,gazeY:0,yaw:0,lean:0,shoulders:0,hands:0,legs:0,nod:0,arm:0,ankle:0,calf:0,react:0,attend:0,ponder:0,smile:0,shrug:0,toeTap:0,groundTap:0,textReact:0,gesturePhase:"idle"});
export function createRoyeMotion(){
 let p=zeroPose(),phase="idle",phaseAt=0;
 function sample({time=0,dt=0,phase:next="idle",energy=0,textExpression=0,replyTone="warm",action=null,actionAge=0,staticPose=false}={}){
  if(staticPose){p=zeroPose();phase="idle";phaseAt=time;return {...p};}
  dt=clamp(dt,0,.18);energy=clamp(Number(energy)||0,0,1);textExpression=clamp(Number(textExpression)||0,0,1);
  const state=["listening","thinking","text-reply","speaking"].includes(next)?next:"idle";
  if(state!==phase){phase=state;phaseAt=time;}
  const age=Math.max(0,time-phaseAt),n=(rate,seed)=>smoothNoise(time,rate,seed),weight=relaxedShift(time,15.1,2.4,1.1),restHand=relaxedShift(time,11.7,1.6,4.8),crossLeg=relaxedShift(time,15.9,3.8,2.4),ankleRest=relaxedShift(time,10.9,2.1,3.2);
  const active=phase!=="idle",relax=active?.42:1;
  const listening=phase==="listening",thinking=phase==="thinking",reply=phase==="text-reply",speaking=phase==="speaking";
  // Brief acknowledgment, listening nod and conversational resting-hand
  // emphasis use whole pose combinations with natural holds and returns.
  // Explicitly cautious replies should not perform the same cheerful nod and
  // smile as congratulations. Neutral replies still have subtle movement.
  const careful=reply&&replyTone==="careful",neutral=reply&&replyTone==="neutral";
  const replyAccent=careful?.22:neutral?.58:1;
  const ack=listening?pulse(age,.08,1.2):0;
  const laterNod=listening&&age>3.5?pulse((age-3.5)%5.8,0,1.18):0;
  const thought=thinking?pulse(age,.18,2.8,.35,.32):0;
  const answerRise=reply?pulse(age,0,2.1,.22,.40):0;
  const answerSettle=reply?pulse(age,2.0,2.4,.30,.46):0;
  const emphasis=speaking?energy*(.58+.42*clamp(n(.92,3.8)+.5,0,1)):0;
  const target=zeroPose();
  target.breath=Math.sin(time*1.29+.10*Math.sin(time*.21))*(thinking?.76:1);
  target.yaw=n(.31,1.9)*.84*relax+(listening?.13:thinking?-.46:0)+emphasis*.10;
  target.head=n(.24,4.7)*.028*relax+weight*.009*relax+(listening?.022:thinking?-.026:0)+answerRise*.018*replyAccent-emphasis*.009+(careful?-.011:0);
  target.gaze=gazeFixation(time,2.27,3.7)*relax+(thinking?-.46:listening?.08:0);
  target.gazeY=gazeFixation(time,3.71,6.2)*.60*relax-(thinking?.25:0)+answerRise*.1*replyAccent-(careful?.07:0);
  target.lean=n(.22,2.8)*.43*relax+weight*.88*relax+(listening?.62:thinking?-.24:0)+answerRise*.50*replyAccent+answerSettle*.18+(careful?.14:0)+emphasis*.37;
  target.shoulders=n(.27,.8)*.40*relax+weight*.63*relax+(listening?.24:thinking?-.20:0)+answerRise*.38*replyAccent+textExpression*.25*replyAccent+emphasis*.50;
  target.hands=n(.28,1.6)*.38*relax+restHand*.75*relax+(listening?-.18:0)+answerRise*.48*replyAccent+answerSettle*.26*replyAccent+emphasis*.46;
  target.legs=n(.21,3.9)*.16*relax+crossLeg*1.08*relax+(thinking?.15:0)+answerSettle*.27+emphasis*.12;
  target.ankle=n(.37,1.4)*.16*relax+ankleRest*.99*relax+crossLeg*.29*relax+answerSettle*.16;
  target.calf=n(.24,2.2)*.18*relax-crossLeg*.67*relax;
  target.groundTap=phase==="idle"&&!action?Math.max(0,relaxedShift(time,17.7,6.4,9.2))*.26:0;
  target.nod=n(.26,5.6)*.37*relax+ack*.79+laterNod*.62-thought*.24+answerRise*.92*replyAccent+emphasis*.80;
  target.arm=n(.33,2.3)*.28*relax+restHand*.67*relax+(listening?.14:0)+answerRise*.72*replyAccent+answerSettle*.43*replyAccent+textExpression*.33*replyAccent+emphasis*.89;
  target.smile=reply?(careful?0:neutral?clamp(.05+answerRise*.24+textExpression*.08,0,.32):clamp(.24+answerRise*.65+answerSettle*.21+textExpression*.20,0,.9)):listening?.11*ack:0;
  target.react=energy;target.textReact=reply?Math.max(answerRise*.65,textExpression*.62):0;target.attend=listening?1:0;target.ponder=thinking?1:0;
  // Explicit bounded local gesture. No new geometry or false full-body pose.
  const name=normalizeAvatarAction(action),duration=(AVATAR_ACTIONS[name]||0)/1000;
  if(name&&actionAge>=0&&actionAge<duration){
   const strength=pulse(actionAge,0,duration,.27,.34);
   if(name==="nod"){target.nod=.95*strength;target.head=.017*strength;target.lean=.32*strength;}
   else if(name==="smile"){target.smile=.88*strength;target.head=.012*strength;}
   else if(name==="lean"){target.lean=1.18*strength;target.shoulders=.44*strength;target.nod=.18*strength;}
   else if(name==="adjustHands"){target.hands=1.12*strength;target.arm=.78*strength;target.shoulders=.23*strength;}
   else if(name==="adjustFoot"){target.legs=.72*strength;target.ankle=1.05*strength;target.calf=-.58*strength;}
   else if(name==="tiltHead"){target.head=.046*strength;target.yaw=.36*strength;target.gazeY=.32*strength;}
   else if(name==="shrug"){target.shrug=.95*strength;target.head=-.022*strength;target.hands=.25*strength;}
   else if(name==="deepBreath"){target.breath=mix(target.breath,-.98,strength);target.shrug=.42*strength;target.lean=.21*strength;}
   else if(name==="adjustBothFeet"){
    const beat=Math.sin(actionAge/duration*Math.PI*3)**2;
    target.groundTap=.78*strength*beat;target.toeTap=.88*strength*beat;
    target.legs=.45*strength;target.ankle=.26*strength;target.lean=.18*strength;
   }
   else if(name==="tapGroundedFoot"){target.groundTap=strength*Math.sin(actionAge/duration*Math.PI*3)**2;}
   else if(name==="tapFoot"){target.toeTap=.95*strength*Math.sin(actionAge/duration*Math.PI*6);target.ankle=.20*strength;}
   else if(name==="shakeHead"){target.yaw=1.1*Math.sin(actionAge/duration*Math.PI*4)*strength;target.head=.031*Math.sin(actionAge/duration*Math.PI*4)*strength;}
  }
  // Blinks have a quick closure, a softer reopening, and variable spacing.
  target.blink=livingBlink(time);
  const limits={head:.047,yaw:1.25,gaze:1.1,gazeY:1.,lean:1.24,shoulders:1.24,hands:1.21,legs:1.12,nod:1.20,arm:1.25,ankle:1.10,calf:1.,breath:1.,shrug:1.,toeTap:1.,groundTap:1.};
  for(const [k,limit] of Object.entries(limits))target[k]=clamp(target[k],-limit,limit);
  // Follow-through instead of discontinuous jumps. Feet move slowest, the
  // face/head responds earlier, lips are supplied separately by audio only.
  for(const k of Object.keys(p)){
   if(k==="gesturePhase")continue;
   if(k==="blink"||k==="breath"){p[k]=target[k];continue;}
   if(k==="react"&&energy===0){p[k]=0;continue;}
   const rate=["toeTap","groundTap"].includes(k)?10.0:["ankle","calf","legs"].includes(k)?1.9:["gaze","gazeY"].includes(k)?13.5:["head","yaw","smile","nod"].includes(k)?5.0:["react","textReact","attend","ponder"].includes(k)?4.4:3.0;
   p[k]+=(target[k]-p[k])*(1-Math.exp(-dt*rate));
   if(Math.abs(p[k])<.0001&&target[k]===0)p[k]=0;
  }
  p.gesturePhase=phase;return {...p};
 }
 return {sample,clearText(){p.textReact=0;},reset(){p=zeroPose();phase="idle";phaseAt=0;}};
}
// Frame-rate independent measured mouth energy. Match the approved 30 FPS
// response while preventing a low-power renderer from making speech lag.
// This is acoustic opening/closing only, not phoneme identification.
export function advanceMeasuredSpeech(previous,samples,dt){
 if(!samples||!Number.isFinite(samples.length)||samples.length<1||samples.length>16384)return 0;
 let power=0;
 for(const x of samples){if(!Number.isFinite(x))return 0;power+=x*x;}
 const target=clamp((Math.sqrt(power/samples.length)-.008)*5.4,0,1);
 const old=Number.isFinite(previous)?clamp(previous,0,1):0;
 const step=Number.isFinite(dt)&&dt>0?clamp(dt,0,.18):1/30;
 const tau=target>old?-(1/30)/Math.log(.48):-(1/30)/Math.log(.72);
 return clamp(old+(target-old)*(1-Math.exp(-step/tau)),0,1);
}
export function mountRoyePuppet(host,{profileHost,verifyPremium,motionPreference="device",assetPath="/private/royes.png",audio,getMotionState=()=>"idle",getTextActivity=()=>null,getActionActivity=()=>null,onActionFrame=()=>{},mirrorHosts=[],onFrame=()=>{},onReady=()=>{},onRelease=()=>{}}){
 if(typeof verifyPremium!=="function"||!host||!profileHost)throw Error("Verified host required");
 let speechActive=false,externalAudio=null,externalSource=null,externalAnalyser=null,externalSamples=null;
 let motionTime=0,lastMotionFrame=null,voicePulseAt=-Infinity,voicePulseDuration=.24;
 const motor=createRoyeMotion();
 let mirrorVisible=false,lastMirrorFrame=0;
 let generation=0,authorized=false,controller=null,objectURL="",cropURL="",canvas=null,renderer=null,raf=0,visible=true,checking=false,frameCount=0,audioCtx=null,analyser=null,samples=null,source=null,lastFrame=0,smoothed=0,snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:0};
 let motionMode=["on","off"].includes(motionPreference)?motionPreference:"device",recovering=false;const reduced=matchMedia("(prefers-reduced-motion: reduce)"),desktopBlend=matchMedia("(min-width:1000px)");
 const reduceMotion=()=>motionMode==="off"||motionMode==="device"&&reduced.matches;const still=()=>authorized&&!recovering&&!document.hidden&&(visible||mirrorVisible);
 function release(){
  recovering=false;speechActive=false;setSpeechAudio(null);lastMirrorFrame=0;motor.reset();motionTime=0;voicePulseAt=-Infinity;lastMotionFrame=null;generation++;controller?.abort();controller=null;authorized=false;cancelAnimationFrame(raf);raf=0;renderer?.dispose();renderer=null;host.replaceChildren();profileHost.replaceChildren();canvas=null;audio?.pause();if(cropURL)URL.revokeObjectURL(cropURL);cropURL="";onRelease();if(objectURL)URL.revokeObjectURL(objectURL);objectURL="";snapshot={authorized:false,head:0,blink:0,mouth:0,breath:0,gaze:0,frames:frameCount,rendererMode:renderer?.mode||"none"};
 }
 function draw(t,staticPose=false){
  if(!renderer||!authorized)return;
  const dt=lastMotionFrame===null?0:clamp((t-lastMotionFrame)/1000,0,.18);
  lastMotionFrame=t;if(!staticPose)motionTime+=dt;
  let energy=0,textPhase="idle",textExpression=0,replyTone="neutral";
  const measured=(meter,samples)=>{try{meter.getFloatTimeDomainData(samples);smoothed=advanceMeasuredSpeech(smoothed,samples,dt);}catch{smoothed=0;}return smoothed;};
  // A waveform is evidence of mouth energy, not phoneme/viseme timing.
  // Do not animate muted, zero-volume, paused, seeking, failed or cancelled audio.
  const playing=a=>a&&!a.paused&&!a.ended&&!a.seeking&&!a.muted&&a.volume>0&&a.readyState>=2&&audioCtx?.state==="running";
  if(!staticPose){
   if(analyser&&playing(audio))energy=measured(analyser,samples);
   else if(externalAnalyser&&speechActive&&playing(externalAudio))energy=measured(externalAnalyser,externalSamples);
   else if(!externalAudio&&speechActive){
    // Device TTS does not expose a waveform. Mouth opens briefly only on
    // actual utterance start/boundary callbacks, then settles even if an
    // engine never reports another word. No perpetual synthetic mouth loop.
    const age=motionTime-voicePulseAt;energy=age>=0&&age<voicePulseDuration?.40*Math.sin(Math.PI*age/voicePulseDuration)**.68:0;
    smoothed=0;
   }else smoothed=0;
   const text=getTextActivity();textPhase=text?.phase||"idle";replyTone=["warm","careful","neutral"].includes(text?.tone)?text.tone:"warm";textExpression=textPhase==="text-reply"?clamp(Number(text?.expression)||0,0,.9):0;
  }else smoothed=0;
  const raw=getMotionState(),audibleSpeech=externalAudio?!!externalAnalyser&&speechActive&&playing(externalAudio):speechActive,phase=energy>0||audibleSpeech&&raw==="speaking"?"speaking":textPhase!=="idle"?textPhase:raw==="waiting"||raw==="thinking"||raw==="speaking"?"thinking":raw==="listening"?"listening":"idle";
  const action=staticPose?null:getActionActivity();
  const m=motor.sample({time:motionTime,dt,phase,energy,textExpression,replyTone,action:action?.name,actionAge:action?.age,staticPose});
  // Silent expressions are deliberately separate from mouth opening.
  const render=(ground,toe=m.toeTap)=>renderer.render([m.yaw,m.head,m.breath,m.blink],[m.gaze,m.gazeY,energy],[m.lean,m.shoulders,m.hands,m.legs],[m.nod,m.arm,m.ankle,m.calf],desktopBlend.matches&&host.classList.contains("royes-approved-background")?1:0,m.smile,[m.shrug,toe,ground]);
  let proofPixels=null,crossedProofPixels=null,baseline=null,crossedBaseline=null;
  const both=action?.name==="adjustBothFeet";
  if(action?.needsProof&&m.groundTap>.35&&(!both||Math.abs(m.toeTap)>.35)){try{render(0,both?0:m.toeTap);baseline=renderer.groundedPixels();if(both)crossedBaseline=renderer.crossedPixels();}catch{}}
  render(m.groundTap);
  const countChanged=(a,b)=>{let count=0;for(let i=0;i<a.length;i+=4){let delta=0;for(let c=0;c<4;c++)delta+=Math.abs(a[i+c]-b[i+c]);if(delta>20)count++;}return count;};
  if(baseline){try{proofPixels=countChanged(renderer.groundedPixels(),baseline);if(crossedBaseline)crossedProofPixels=countChanged(renderer.crossedPixels(),crossedBaseline);}catch{proofPixels=0;crossedProofPixels=0;}}

  frameCount++;snapshot={authorized,...m,mouth:energy,audioMouth:energy,visualSpeech:0,textPhase:staticPose?"idle":textPhase,frames:frameCount,rendererMode:renderer?.mode||"none"};
  if(action)onActionFrame({...action,proofPixels,crossedProofPixels});
  if(mirrorVisible&&(staticPose||t-lastMirrorFrame>=85)){lastMirrorFrame=t;try{onFrame(canvas,snapshot)}catch{}}
 }
 function tick(t){raf=0;if(!still())return;if(reduceMotion()){draw(t,true);return;}if(t-lastFrame>=1000/(renderer?.mode==="canvas2d"?(visible?15:9):(visible?30:12))-1){lastFrame=t;draw(t);}raf=requestAnimationFrame(tick);}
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
   const useFallback=()=>{if(epoch!==generation||!authorized)return;const old=canvas;canvas=document.createElement("canvas");canvas.className=old.className;canvas.setAttribute("aria-hidden","true");canvas.width=old.width;canvas.height=old.height;old.replaceWith(canvas);renderer?.dispose();renderer=setupCanvas2D(canvas,img);draw(performance.now(),true);wake();};try{renderer=setup(canvas,img);canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();if(event.currentTarget!==canvas||!authorized||epoch!==generation)return;const failed=canvas;recovering=true;cancelAnimationFrame(raf);raf=0;void Promise.resolve().then(()=>verifyPremium()).then(ok=>{if(failed!==canvas||epoch!==generation||!authorized)return;if(ok!==true){release();return;}recovering=false;useFallback()}).catch(()=>{if(epoch===generation&&authorized)release()})},{once:true});}catch{useFallback()}const crop=document.createElement("canvas");crop.width=crop.height=384;crop.getContext("2d").drawImage(img,337,44,358,358,0,0,384,384);const blob=await new Promise(resolve=>crop.toBlob(resolve,"image/png"));if(epoch!==generation)return;if(!blob)throw Error("Crop failed");cropURL=URL.createObjectURL(blob);const profile=new Image();profile.src=cropURL;profile.alt="";profile.className="royes-profile-crop";profileHost.append(profile);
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
 function clearTextReaction(){motor.clearText();snapshot.textReact=0;}
 function setSpeechActive(value){speechActive=value===true&&authorized;if(speechActive){voicePulseAt=motionTime;voicePulseDuration=.28;}else{smoothed=0;voicePulseAt=-Infinity;}wake()}
 function speechBoundary(length){if(!speechActive||!authorized||document.hidden||reduceMotion())return;voicePulseAt=motionTime;voicePulseDuration=clamp(.16+(Number(length)||3)*.024,.20,.39);wake()}
 const speechNodes=new WeakMap();
 function setSpeechAudio(element){
  if(element===externalAudio)return;
  try{if(externalSource&&externalAnalyser)externalSource.disconnect(externalAnalyser);externalAnalyser?.disconnect()}catch{}
  externalSource=null;externalAnalyser=null;externalSamples=null;externalAudio=null;smoothed=0;voicePulseAt=-Infinity;
  if(!authorized||!element||element.tagName!=="AUDIO")return;
  externalAudio=element;
  try{audioCtx??=new AudioContext();const context=audioCtx;
   // Never reroute a playing element into a suspended context (which could
   // silence audible playback when the browser denies AudioContext resume).
   void context.resume().then(()=>{
    if(!authorized||externalAudio!==element||context.state!=="running")return;
    try{let input=speechNodes.get(element);if(!input){input=context.createMediaElementSource(element);input.connect(context.destination);speechNodes.set(element,input)}const meter=context.createAnalyser();meter.fftSize=1024;input.connect(meter);externalSource=input;externalAnalyser=meter;externalSamples=new Float32Array(meter.fftSize);}catch{}
   }).catch(()=>{});
  }catch{}
 }
 function pause(){audio?.pause();speechActive=false;smoothed=0;voicePulseAt=-Infinity;snapshot.mouth=0;snapshot.audioMouth=0;snapshot.react=0;}
 function reconcileVisibility(){if(!still()){cancelAnimationFrame(raf);raf=0;}else wake()}
 const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);reconcileVisibility()});observer.observe(host);
 const mirrorEntries=new Map();
 const mirrorObserver=new IntersectionObserver(entries=>{for(const e of entries)mirrorEntries.set(e.target,e.isIntersecting);mirrorVisible=[...mirrorEntries.values()].some(Boolean);reconcileVisibility()});
 for(const element of mirrorHosts)if(element)mirrorObserver.observe(element);
 function visibility(){if(document.hidden){cancelAnimationFrame(raf);raf=0;pause();}else{void sync();wake();}}
 function motion(){cancelAnimationFrame(raf);raf=0;if(authorized&&renderer){draw(performance.now(),true);wake();}}
 document.addEventListener("visibilitychange",visibility);reduced.addEventListener("change",motion);
 const timer=setInterval(()=>{if(!document.hidden)void sync();},60000);
 function destroy(){clearInterval(timer);observer.disconnect();mirrorObserver.disconnect();document.removeEventListener("visibilitychange",visibility);reduced.removeEventListener("change",motion);release();audioCtx?.close();}
 void sync();return Object.freeze({sync,playSample,pause,setSpeechActive,speechBoundary,setSpeechAudio,clearTextReaction,setMotionOverride(value){motionMode=value===true?"on":"device";motion()},setMotionPreference(value){if(!["device","on","off"].includes(value)||motionMode===value)return;motionMode=value;motion()},destroy,snapshot:()=>({...snapshot})});
}
