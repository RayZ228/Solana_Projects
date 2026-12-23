/* GLSL for the Spark deck. Everything is linear HDR; tone mapping happens once, in GL.final. */
window.GL = {};

GL.noise = /* glsl */`
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h21(vec2 p){ return h31(vec3(p,7.13)); }
float vn(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

/* ---------- sky: a gradient field, slow nebula and stars ---------- */
GL.skyV = /* glsl */`
varying vec2 vN;
void main(){ vN=position.xy; gl_Position=vec4(position.xy,1.,1.); }`;
GL.skyF = GL.noise + /* glsl */`
varying vec2 vN;
uniform vec3 uLow,uHigh,uGlow; uniform vec2 uGlowP; uniform float uT,uStars,uAspect,uNeb;
uniform mat4 uInv;
void main(){
  vec4 w=uInv*vec4(vN,1.,1.); vec3 d=normalize(w.xyz/w.w-cameraPosition);
  float y=smoothstep(-1.1,1.1,vN.y);
  vec3 c=mix(uLow,uHigh,y);
  float n=fbm(d*2.6+vec3(0,uT*.012,uT*.008));
  float n2=fbm(d*5.2+n*2.4-vec3(uT*.01,0,0));
  c*=1.+uNeb*(n2-.5)*1.7;
  vec2 g=(vN-uGlowP)*vec2(uAspect,1.);
  float gl=exp(-dot(g,g)*.85);
  c+=uGlow*gl*(.45+1.1*n2*uNeb+.3*(1.-uNeb));
  vec3 s=d*210.; vec3 id=floor(s); float r=h31(id);
  float st=smoothstep(.9925,1.,r)*smoothstep(.34,.0,length(fract(s)-.5));
  st*=.55+.45*sin(uT*1.7+r*900.);
  c+=vec3(.8,.85,1.)*st*2.2*uStars;
  gl_FragColor=vec4(max(c,0.),1.);
}`;

/* ---------- the escrow crystal: rays traced through a convex polyhedron ---------- */
GL.gemV = /* glsl */`
varying vec3 vL;
void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
GL.gemF = GL.noise + /* glsl */`
varying vec3 vL;
uniform vec4 uPl[32];
uniform vec3 uCam,uBn,uBx,uTint,uHalo,uCore,eBase,eA,eB,eC,uWordC;
uniform mat3 uRot; uniform mat4 uMod,uVP;
uniform float uT,uIor,uBolt,uFrost,uAlpha,uEdge,uDim;
uniform sampler2D uWord; uniform vec4 uWordR; uniform float uWordY;

float sdBolt(vec2 p){
  vec2 v[7]; v[0]=vec2(.154,1.); v[1]=vec2(-.692,-.154); v[2]=vec2(-.154,-.154); v[3]=vec2(-.308,-1.);
  v[4]=vec2(.692,.231); v[5]=vec2(.154,.231); v[6]=vec2(.308,1.);
  float d=dot(p-v[0],p-v[0]), s=1.;
  for(int i=0,j=6;i<7;j=i,i++){
    vec2 e=v[j]-v[i], w=p-v[i]; vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); d=min(d,dot(b,b));
    bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s=-s;
  }
  return s*sqrt(d);
}
float soft(vec3 d,vec3 n,vec3 u,vec2 s){
  n=normalize(n); float k=dot(d,n); if(k<=.02) return 0.;
  vec3 r=normalize(cross(u,n)); vec3 q=cross(n,r);
  vec2 a=smoothstep(s+.07,s-.07,abs(vec2(dot(d,r),dot(d,q))/k)); return a.x*a.y;
}
vec3 studio(vec3 d){
  vec3 c=eBase*(.25+.75*smoothstep(-1.,1.,d.y));
  c+=eA*3.6*soft(d,vec3(-1.,.25,.5),vec3(0,1,0),vec2(.22,1.3));
  c+=eB*3.6*soft(d,vec3(1.,.05,.35),vec3(0,1,0),vec2(.16,1.5));
  c+=eC*4.5*soft(d,vec3(.15,1.,.25),vec3(0,0,1),vec2(.8,.16));
  c+=eA*2.2*soft(d,vec3(-.55,-.2,-1.),vec3(.3,1,0),vec2(.12,1.1));
  c+=eB*2.4*soft(d,vec3(.7,.35,-1.),vec3(-.25,1,0),vec2(.1,1.2));
  c+=eC*2.6*soft(d,vec3(.05,-.9,-.7),vec3(1,0,0),vec2(.12,1.));
  c+=eA*1.6*soft(d,vec3(.1,.8,-1.),vec3(1,.15,0),vec2(.07,1.3));
  return c*.52;
}
vec3 world(vec3 ro,vec3 rd){
  vec3 c=studio(rd);
  if(uWordR.w>.001 && rd.z<-.03){
    float t=(uWordR.z-ro.z)/rd.z;
    if(t>0.){ vec2 q=(ro+rd*t).xy-vec2(0.,uWordY); vec2 uv=q/uWordR.xy*.5+.5;
      if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) c=mix(c,uWordC*mix(vec3(.62,.36,.95),vec3(.22,.85,.66),uv.x)*.62,textureLod(uWord,uv,0.).a*uWordR.w); }
  }
  return c;
}
float fres(float c,float i){ float f=(1.-i)/(1.+i); f*=f; return f+(1.-f)*pow(clamp(1.-c,0.,1.),5.); }

void main(){
  vec3 ro=uCam, rd=normalize(vL-uCam);
  float tN=-1e9,tN2=-1e9,tF=1e9; vec3 n=vec3(0,1,0); float miss=1.;
  for(int i=0;i<32;i++){
    float k=dot(uPl[i].xyz,rd), q=(uPl[i].w-dot(uPl[i].xyz,ro));
    if(k<-1e-6){ q/=k; if(q>tN){ tN2=tN; tN=q; n=uPl[i].xyz; } else if(q>tN2) tN2=q; }
    else if(k>1e-6) tF=min(tF,q/k);
    else if(q<0.) miss=-1.;
  }
  float th=tF-tN; float cov=clamp(th/max(fwidth(th),1e-4),0.,1.);
  if(th<=0.||miss<0.||tN<0.) discard;
  vec3 p=ro+rd*tN;
  if(uFrost>0.){ vec3 j=vec3(vn(p*9.),vn(p*9.+31.),vn(p*9.+77.))-.5; n=normalize(n+j*.22*uFrost); }
  vec3 V=rd; float F=fres(-dot(n,rd),uIor);
  vec3 wp=(uMod*vec4(p,1.)).xyz;
  vec3 col=F*world(wp,uRot*reflect(rd,n))*1.35;
  col+=uEdge*eC*(1.-smoothstep(0.,.05,tN-tN2))*.38;
  rd=refract(rd,n,1./uIor);
  vec3 thr=vec3(1.-F);
  for(int b=0;b<6;b++){
    float t=1e9; vec3 m=vec3(0,1,0);
    for(int i=0;i<32;i++){ float k=dot(uPl[i].xyz,rd); if(k>1e-5){ float q=(uPl[i].w-dot(uPl[i].xyz,p))/k; if(q<t){ t=q; m=uPl[i].xyz; } } }
    if(t>20.) break;
    t=max(t,0.);
    /* the burning bolt: a plate facing the viewer plus a closed-form volumetric halo */
    float kb=dot(uBn,rd);
    if(abs(kb)>1e-4){
      float tb=-dot(uBn,p)/kb;
      if(tb>0.&&tb<t){
        vec3 q=p+rd*tb; vec2 u=vec2(dot(q,uBx),q.y)/.92;
        float fl=(vn(vec3(u*4.2+vec2(0,-uT*1.6),uT*.7))-.5)*.11*(1.-uFrost);
        float d=sdBolt(u)+fl*smoothstep(-.4,.9,u.y+.6);
        vec3 e=mix(uHalo*1.5,uCore*1.9,smoothstep(.01,-.07,d))*smoothstep(.015,-.02,d)+uHalo*exp(-max(d,0.)*9.)*.55;
        col+=thr*e*uBolt;
      }
    }
    float tc=clamp(-dot(p,rd),0.,t); vec3 q=p+rd*tc; float dd=dot(q*vec3(1.,.55,1.),q*vec3(1.,.55,1.));
    col+=thr*uHalo*uBolt*.030*t/(.10+dd*2.6);
    if(uFrost>0.){ float fg=(1.-exp(-t*1.15*uFrost)); col+=thr*fg*(eBase*.55+vec3(.02,.05,.12))*(.7+.6*vn((p+rd*t*.5)*5.)); thr*=1.-fg*.7; }
    thr*=exp(-t*uTint);
    p+=rd*t;
    float ci=dot(rd,m);
    vec3 r1=refract(rd,-m,uIor*.985), r2=refract(rd,-m,uIor), r3=refract(rd,-m,uIor*1.018);
    if(dot(r2,r2)>0.){
      float f=fres(sqrt(max(0.,1.-uIor*uIor*(1.-ci*ci))),uIor);
      vec3 o=(uMod*vec4(p,1.)).xyz;
      if(dot(r1,r1)<=0.) r1=r2; if(dot(r3,r3)<=0.) r3=r2;
      col+=thr*(1.-f)*vec3(world(o,uRot*r1).r,world(o,uRot*r2).g,world(o,uRot*r3).b);
      thr*=f;
    }
    if(max(thr.x,max(thr.y,thr.z))<.015) break;
    rd=reflect(rd,m);
  }
  col+=thr*eBase*.4;
  col=mix(col,vec3(dot(col,vec3(.3,.5,.2)))*.45,uDim);
  vec4 c=uVP*vec4(wp,1.); gl_FragDepth=clamp(c.z/max(abs(c.w),1e-4)*.5+.5,0.,1.);
  gl_FragColor=vec4(clamp(col,vec3(0.),vec3(14.)),clamp(cov*uAlpha,0.,1.));
}`;

/* ---------- black hole: photon paths bent step by step ---------- */
GL.holeV = /* glsl */`
varying vec3 vW;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
GL.holeF = GL.noise + /* glsl */`
varying vec3 vW; uniform vec3 uC; uniform float uS,uT,uA; uniform mat3 uTilt;
vec4 disc(vec3 q,vec3 v){
  float r=length(q.xz); float a=atan(q.z,q.x)+2.6*log(r)-uT*.55;
  vec2 cs=vec2(cos(a),sin(a));
  float n=fbm(vec3(cs*(1.6+r*.35),r*1.9)); float s=fbm(vec3(cs*4.2,r*7.));
  float d=smoothstep(2.35,2.9,r)*smoothstep(7.4,4.2,r);
  float den=d*(.25+1.5*n*n*2.2)*(.55+.9*s);
  float heat=clamp((6.6-r)/4.,0.,1.);
  vec3 c=mix(vec3(.9,.06,.03),vec3(1.,.36,.06),smoothstep(0.,.5,heat)); c=mix(c,vec3(1.,.86,.62),smoothstep(.45,1.,heat));
  vec3 vel=normalize(cross(vec3(0,1,0),vec3(q.x,0,q.z)));
  float dop=pow(clamp(1.-.55*dot(vel,-normalize(v)),.25,1.6),2.1);
  return vec4(c*den*dop*(.34+1.25*heat*heat),clamp(den*1.15,0.,1.));
}
void main(){
  vec3 ro=uTilt*((cameraPosition-uC)/uS), rd=uTilt*normalize(vW-cameraPosition);
  const float R=10.; float b=dot(ro,rd), c=dot(ro,ro)-R*R, h=b*b-c; if(h<0.) discard;
  vec3 p=ro+rd*max(0.,-b-sqrt(h)), v=rd; vec3 L=cross(p,v); float h2=dot(L,L);
  p+=v*h31(vec3(gl_FragCoord.xy,1.))*.12;
  vec3 col=vec3(0); float T=1., rmin=1e3, cap=0.;
  for(int i=0;i<STEPS;i++){
    float r=length(p); rmin=min(rmin,r);
    if(r<1.02){ cap=1.; break; } if(r>R+.2&&dot(p,v)>0.) break;
    float dt=clamp(r*.115,.05,.7);
    v+=-1.5*h2*p/pow(r,5.)*dt; vec3 q=p+v*dt;
    if(p.y*q.y<0.){ vec3 m=mix(p,q,p.y/(p.y-q.y)); float rr=length(m.xz); if(rr>2.3&&rr<7.5){ vec4 e=disc(m,v); col+=T*e.rgb; T*=1.-e.a*.85; } }
    p=q; if(T<.02) break;
  }
  col+=T*vec3(1.,.72,.45)*exp(-pow((rmin-1.52)*9.,2.))*.9*(1.-cap);
  float al=1.-T*(1.-cap);
  gl_FragColor=vec4(col*uA,al*uA);
}`;

/* ---------- the swarm: one set of points that becomes every scene ---------- */
GL.swarmV = GL.noise + /* glsl */`
uniform highp sampler2DArray uPos; uniform int uA,uB; uniform float uM,uT,uPx,uBorn,uWave,uFlash; uniform vec2 uMouse; uniform float uSide;
uniform vec3 cV,cM,cR,cG,cI; uniform vec4 uOrb[24]; uniform vec3 uTy; uniform vec3 uPc[3]; uniform vec3 uHub[3]; uniform vec3 uLit;
attribute vec4 aR; varying vec4 vC; varying float vSolid;
struct P{ vec3 p; vec3 c; float s; float a; float solid; };
vec3 fib(float i,float n){ float y=1.-2.*(i+.5)/n, r=sqrt(max(0.,1.-y*y)), a=i*2.39996323; return vec3(cos(a)*r,y,sin(a)*r); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
P shape(int m,vec4 T,vec4 r){
  P o; o.p=T.xyz; o.c=cV; o.s=1.; o.a=1.; o.solid=0.;
  if(m==0){
    if(r.w<.14){
      float y=mod(T.z*3.+uT*(.25+.5*r.y),9.)-4.5; float rad=.5+r.x*2.6+.25*sin(y*1.6+r.z*20.);
      float a=T.y+y*.6+uT*.2; o.p=vec3(cos(a)*rad,y,sin(a)*rad); o.c=mix(cM,vec3(1),.35); o.s=1.5; o.a=.9*smoothstep(4.5,3.,abs(y));
    } else {
      float a=T.y+uT*.42/pow(max(T.x,.05),.8); o.p=vec3(cos(a)*T.x,T.z+.05*sin(a*5.+uT),sin(a)*T.x);
      o.p.yz=rot(.36)*o.p.yz; o.p.xy=rot(.22)*o.p.xy;
      o.c=mix(cV,cM,T.w); if(r.z>.965){ o.c=vec3(1.6); o.s=1.9; } o.a=.62;
    }
  } else if(m==1){
    float f=fract(r.x+uT*.045*(.6+r.y)); float R=mix(11.,1.6,pow(max(f,0.),1.35)); float a=T.y+9./R+uT*.12;
    o.p=vec3(cos(a)*R,(r.z-.5)*(.12+.05*R)*1.4,sin(a)*R); o.p.xy=rot(-.2)*o.p.xy;
    o.c=mix(vec3(1.,.22,.05),cG,smoothstep(9.,4.,R)); if(r.w>.9) o.c=vec3(1.7,1.4,1.);
    o.a=.75*smoothstep(0.,.12,f)*smoothstep(1.,.93,f); o.s=.95+r.w*.6;
    vec3 d=normalize(o.p-cameraPosition); float tc=dot(-cameraPosition,d); vec3 cp=cameraPosition+d*tc;
    if(length(o.p-cameraPosition)>tc && length(cp)<2.5) o.a=0.;
  } else if(m==2){
    float a=uT*.09; o.p.xz=rot(a)*o.p.xz; float sc=fract(T.y*.18+uT*.16);
    float hit=smoothstep(.09,.0,abs(sc-.5)); o.c=mix(cV,vec3(1.3),hit); o.a=.22+.95*hit; o.s=.85+.9*hit;
    if(r.w>.9){ o.p*=1.+.5*r.x; o.a=.5; }
  } else if(m==3){
    int k=int(T.w+.5); float y=k==0?uTy.x:(k==1?uTy.y:uTy.z); float a=T.y+uT*(.16+.05*T.w)*(k==1?-1.:1.);
    o.p=vec3(cos(a)*T.x,y+T.z,sin(a)*T.x); o.c=k==0?cM:mix(cV,vec3(.5,.55,1.),T.w*.3); o.a=k==0?.85:.5; if(r.z>.97){o.c=vec3(1.5);o.s=1.8;}
  } else if(m==4){
    float z=mod(T.z+uT*(.9+r.x*1.4),34.)-25.; o.p=vec3(T.x+z*.13,T.y,z); o.c=mix(cM,vec3(.22,.92,.85),r.y); if(r.z>.94){o.c=vec3(1.5,1.6,1.5);o.s=1.6;}
    o.a=.65*smoothstep(-25.,-16.,z)*smoothstep(8.5,4.,z);
  } else if(m==5){
    int k=int(T.x+.5); vec4 O=uOrb[k]; float f=fract(r.x+uT*.16*(.6+.8*r.y));
    vec3 q=mix(O.xyz,vec3(0),f); float w=sin(f*3.14159); q+=(r.yzw-.5)*.34*w; q.y+=w*.5*(r.y-.2); q.xz=rot(w*.35)*q.xz;
    o.p=q; float v=O.w; o.c=v>0.?mix(cV,cM,v):mix(cV,cR,-v); o.a=mix(.2,.95,abs(v))*smoothstep(0.,.1,f)*smoothstep(1.,.8,f); o.s=.8+.5*abs(v);
    if(r.w>.86){ o.p=normalize(T.yzw+.001)*(4.8+3.5*r.x); o.c=cV; o.a=.3; }
  } else if(m==6){
    vec3 q=T.xyz; q.y=mod(q.y-uT*(.12+.25*r.x),12.)-6.; q.x+=sin(uT*.4+r.y*30.)*.25; o.p=q; o.c=mix(vec3(.12,.3,.62),vec3(.5,.7,.95),r.z); o.a=.5*smoothstep(6.,4.,abs(q.y)); o.s=1.1+r.w*1.4; o.solid=1.;
  } else if(m==7){
    /* Cracked-crystal embers drifting outward along the diagonal fracture & fading amber -> crimson */
    float f=fract(r.x+uT*.11*(.55+.7*r.y));
    vec3 dir=normalize(vec3(r.y-.5,r.z-.5,r.w-.5)+vec3(1e-4));
    vec3 crack=vec3((r.z-.5)*1.4,(r.y-.5)*.7,(r.w-.5)*1.1);
    o.p=crack+dir*(.25+f*3.8)+vec3(0.,-f*f*.9,0.);
    o.c=mix(cG*1.15,cR,smoothstep(.1,.85,f));
    if(r.w>.92){ o.c=vec3(1.5,.95,.55); o.s=1.5; }
    o.a=.72*smoothstep(0.,.12,f)*smoothstep(1.,.72,f);
    if(r.w>.82){ o.p=T.yzw*vec3(1.1,.9,1.1); o.c=mix(cG,cR,r.y); o.a=.24; }
  } else if(m==8){
    o.p.y=mod(T.y+uT*(.1+.2*r.x),10.)-5.; o.c=r.w<.12?cM:vec3(.75,.65,1.); o.a=.4*smoothstep(5.,3.5,abs(o.p.y));
    if(r.w<.12){ float y=mod(T.y+uT*(.8+r.x),9.)-3.; o.p=vec3(uLit.x+(r.y-.5)*.5,y,uLit.z+(r.z-.5)*.5); o.a=.9*smoothstep(-3.,-2.,y)*smoothstep(6.,3.,y); }
  } else if(m==9){
    o.p.xz=rot(uT*.06)*o.p.xz; o.c=T.w<.5?mix(cM,cV,r.x):cR; o.a=T.w<.5?.42:.55; if(T.w>.5){ float k=fract(r.x+uT*.07*(.5+r.y)); o.p=normalize(T.xyz)*mix(9.5,3.05,k); o.a=.7*smoothstep(0.,.3,k)*smoothstep(1.,.92,k); }
  } else if(m==10){
    if(T.w<.5){ o.p.xz=rot(uT*.07)*o.p.xz; float g=vn(normalize(T.xyz)*3.1+4.); o.c=mix(cI,cV,r.x*.7); o.a=smoothstep(.42,.56,g)*.95+.09; o.s=.95; }
    else if(T.w<1.5){ float n=floor(r.y*56.), j=mod(n*17.+5.,56.); vec3 A=fib(n,56.),B=fib(j,56.); float f=fract(r.x+uT*.11*(.6+r.z)); vec3 q=normalize(mix(A,B,f)+1e-3); float dA=length(A-B);
      q*=2.5*(1.+.24*dA*sin(f*3.14159)); q.xz=rot(uT*.07)*q.xz; o.p=q; o.c=mix(cM,vec3(1.2),r.w); o.a=.75*sin(f*3.14159); o.s=.9; }
    else { int k=int(r.y*2.999); float f=fract(r.x+uT*.2*(.6+r.z)); vec3 H=k==0?uHub[0]:(k==1?uHub[1]:uHub[2]); vec3 S=normalize(H)*2.5; vec3 q=mix(S,H,f); q+=(vec3(r.z,r.w,fract(r.x*7.))-.5)*.16; o.p=q; o.c=k==0?cV:(k==1?cM:cG); o.a=.9*sin(f*3.14159); }
  } else if(m==11){
    float a=T.y+uT*.02; o.p=vec3(cos(a)*T.x,T.z,sin(a)*T.x-3.); o.p.yz=rot(.16)*o.p.yz; o.c=mix(cV,cM,T.w); o.a=.42; if(r.z>.95){o.c=vec3(1.4);o.s=1.7;}
  } else {
    float f=fract(r.x+uT*.22*(.5+r.y)); float up=r.w<.34?1.:0.;
    o.p.xy+=up*vec2(.35*sin(f*5.+r.z*12.+uT)*f,f*f*2.4); o.p.z+=.05*sin(uT*2.+r.y*30.); o.p.xz=rot(.42*sin(uT*.35))*o.p.xz;
    float g=clamp(.5+T.x*.22-T.y*.17,0.,1.); o.c=mix(cV*1.25,cM*1.1,smoothstep(.15,.85,g)); o.c=mix(o.c,vec3(1.25),T.w*.34); o.a=mix(.62,.62*(1.-f),up); o.s=.95+.7*T.w;
    if(r.z>.88){ float A=T.x*9.+r.y*6.283; float R=2.6+r.x*4.; o.p=vec3(cos(A+uT*.12)*R,(r.y-.5)*.3,sin(A+uT*.12)*R); o.p.yz=rot(.3)*o.p.yz; o.a=.5; }
  }
  return o;
}
vec3 curl(vec3 p){ vec3 a=vec3(vn(p),vn(p+31.4),vn(p+71.7)),b=vec3(vn(p+vec3(3.1,0,1.7)),vn(p.yzx+13.),vn(p.zxy+57.)); return normalize(cross(a-.5,b-.5)+1e-4); }
void main(){
  int id=gl_VertexID; ivec2 sz=textureSize(uPos,0).xy; ivec2 u=ivec2(id%sz.x,id/sz.x);
  P A=shape(uA,texelFetch(uPos,ivec3(u,uA),0),aR); vec3 p=A.p,c=A.c; float s=A.s,a=A.a; vSolid=A.solid;
  if(uA!=uB){
    P B=shape(uB,texelFetch(uPos,ivec3(u,uB),0),aR);
    float d=aR.x*.45; float m=smoothstep(d,d+.55,uM); float w=sin(m*3.14159);
    p=mix(A.p,B.p,m); p+=curl(p*.32+uT*.05)*w*(1.1+1.5*aR.y); p.xz=rot(w*.5)*p.xz;
    c=mix(A.c,B.c,m)+w*.35; s=mix(A.s,B.s,m); a=mix(A.a,B.a,m); vSolid=mix(A.solid,B.solid,m);
  }
  if(uBorn<1.){ float k=1.-smoothstep(aR.x*.35,.65+aR.x*.35,uBorn); vec3 d=normalize(aR.yzw-.5+vec3(1e-4,2e-4,3e-4)); p=mix(p,d*(.2+aR.x*.4),k*step(uBorn,.18+aR.x*.2)); p+=d*14.*k*k*(1.-k)*4.*aR.y; a*=smoothstep(0.,.25,uBorn); c+=k*1.2; }
  vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
  vec2 nd=gl_Position.xy/gl_Position.w-uMouse; nd.x*=uSide; float f=exp(-dot(nd,nd)*26.); gl_Position.xy+=normalize(nd+1e-4)*f*.055*gl_Position.w;
  float px=uPx*s*(.55+.9*aR.w)/max(.1,-mv.z); a*=min(1.,px/1.15); gl_PointSize=max(1.15,min(px,26.));
  a*=smoothstep(.4,1.6,-mv.z);
  vC=vec4(c*(1.+f*1.5),a);
}`;
GL.swarmF = /* glsl */`
varying vec4 vC; varying float vSolid; uniform float uGain;
void main(){ vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.; if(d>1.) discard; float k=(1.-d); k*=k; float a=vC.a*k*uGain; gl_FragColor=vec4(vC.rgb*a,a*vSolid); }`;

/* ---------- text rings, word plane ---------- */
GL.textV = /* glsl */`varying vec2 vU; varying vec3 vNn,vV; void main(){ vU=uv; vec4 m=modelViewMatrix*vec4(position,1.); vNn=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`;
GL.ringF = /* glsl */`
varying vec2 vU; varying vec3 vNn,vV; uniform sampler2D uTex; uniform float uA,uOff; uniform vec3 uCol;
void main(){ float f=dot(normalize(vNn),normalize(vV)); vec2 u=vec2(fract(vU.x+uOff),vU.y); float a=texture2D(uTex,u).a; float k=f>0.?1.:.16; float e=smoothstep(.0,.35,abs(f));
  float l=smoothstep(.06,.0,abs(vU.y-.03))+smoothstep(.06,.0,abs(vU.y-.97)); gl_FragColor=vec4(uCol*(a*1.9+l*.35)*k*e*uA,0.); }`;
GL.wordF = /* glsl */`
varying vec2 vU; varying vec3 vNn,vV; uniform sampler2D uTex; uniform float uA,uT; uniform vec3 uC1,uC2;
void main(){ float a=texture2D(uTex,vU).a; float sw=smoothstep(.16,.0,abs(vU.x+vU.y*.12-fract(uT*.07)*1.6+.3)); vec3 c=mix(uC1,uC2,smoothstep(.05,.95,vU.x))*(.72+.5*vU.y)+sw*.55; gl_FragColor=vec4(c,1.)*a*uA; }`;

/* ---------- gates ---------- */
GL.gateF = GL.noise + /* glsl */`
varying vec2 vU; varying vec3 vNn,vV; uniform float uA,uT,uLock,uScan; uniform vec3 uCol;
float hex(vec2 p,out vec2 id){ vec2 s=vec2(1.,1.7320508); vec4 h=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5; vec4 q=vec4(p-h.xy*s,p-(h.zw+.5)*s); vec2 g=dot(q.xy,q.xy)<dot(q.zw,q.zw)?q.xy:q.zw; id=dot(q.xy,q.xy)<dot(q.zw,q.zw)?h.xy:h.zw+.5; g=abs(g); return max(dot(g,s*.5),g.x); }
void main(){ vec2 q=(vU-.5)*2.; float r=length(q); vec2 id; float h=hex(q*6.5,id); float line=smoothstep(.40,.49,h); float rn=h21(id);
  float open=smoothstep(uLock*1.5-.35,uLock*1.5,r+rn*.22); float body=(1.-open);
  float tw=.5+.5*sin(uT*1.3+rn*40.);
  float sc=smoothstep(.13,.0,abs(q.y-sin(uT*1.1)*.95))*uScan;
  vec3 c=uCol*(line*.75+.10+.22*tw*rn)*body+uCol*sc*(1.2+2.*line)+vec3(1.)*sc*.35; float a=body*.55+sc*.3;
  float ed=smoothstep(1.,.93,r); gl_FragColor=vec4(c*uA*ed,a*uA*ed); }`;

/* ---------- instanced glass orbs (votes) ---------- */
GL.orbV = /* glsl */`
attribute float aV; attribute float aH; varying vec3 vNn,vV,vO; varying float vT,vHv;
void main(){ vT=aV; vHv=aH; vO=normal; vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.); vNn=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal+vec3(1e-6)); vV=-m.xyz; gl_Position=projectionMatrix*m; }`;
GL.orbF = GL.noise + /* glsl */`
varying vec3 vNn,vV,vO; varying float vT,vHv; uniform float uA,uT; uniform vec3 cV,cM,cR;
void main(){ vec3 n=normalize(vNn+vec3(1e-6)),v=normalize(vV+vec3(1e-6)); float nv=clamp(dot(n,v),0.,1.); float f=pow(max(0.,1.-nv),2.6);
  vec3 c=vT>0.?mix(cV,cM,vT):mix(cV,cR,-vT); float k=abs(vT);
  vec3 r=reflect(-v,n); float key=pow(max(dot(r,normalize(vec3(-.5,.75,.55))),0.),26.); float strip=pow(max(dot(r,normalize(vec3(.8,-.45,.35))),0.),14.)*.35;
  float in1=fbm(vO*2.4+vec3(0,uT*.3,vT)); float irid=.5+.5*sin(nv*7.+vO.y*3.+uT*.5); vec3 rim=mix(c,mix(c.brg,c,k),irid*.6); vec3 col=c*(.05+.62*k)*(.2+1.5*in1*in1*2.)*(.25+nv); col+=rim*f*(1.5+1.3*k)+vec3(1.)*(key*.85)+c*strip+c*vHv*.8;
  float al=mix(.16+.5*k,.9,f); gl_FragColor=vec4(max(col,0.)*uA,clamp(al*uA,0.,1.)); }`;

/* ---------- ice crystals ---------- */
GL.iceV = /* glsl */`
attribute vec2 aD; uniform float uG; varying vec3 vW; varying float vH,vR;
void main(){ float g=smoothstep(aD.x*.55,aD.x*.55+.45,uG); g=g*(1.+.12*sin(g*3.14159)); vec3 q=position*vec3(mix(.35,1.,g),g,mix(.35,1.,g)); vH=position.y; vR=aD.y; vec4 w=modelMatrix*instanceMatrix*vec4(q,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; if(g<.002) gl_Position=vec4(2.,2.,2.,1.); }`;
GL.iceF = GL.noise + /* glsl */`
varying vec3 vW; varying float vH,vR; uniform float uA;
vec3 sky(vec3 d){ vec3 c=mix(vec3(.05,.24,.80),vec3(1.05,1.18,1.32),smoothstep(-.75,.65,d.y)); c+=vec3(1.5)*smoothstep(.93,.99,dot(d,normalize(vec3(-.5,.75,.45)))); c-=vec3(.35,.22,.08)*smoothstep(.16,.0,abs(d.x-.35)); return max(c,0.); }
void main(){ vec3 cn=cross(dFdx(vW),dFdy(vW)); vec3 n=length(cn)>1e-6?normalize(cn):vec3(0.,1.,0.); vec3 v=normalize(cameraPosition-vW+vec3(1e-6)); if(dot(n,v)<0.) n=-n; float nv=clamp(dot(n,v),0.,1.);
  float f=.05+.95*pow(max(0.,1.-nv),4.); vec3 R=sky(reflect(-v,n)); vec3 q1=refract(-v,n,.77),q2=refract(-v,normalize(n+.35*vec3(vR-.5,.2,vR*.7-.3)),.70);
  if(dot(q1,q1)<1e-4) q1=reflect(-v,n); if(dot(q2,q2)<1e-4) q2=q1;
  vec3 body=mix(sky(q1),sky(q2),.5)*vec3(.50,.74,1.); body=mix(body*vec3(.35,.6,.95),body,smoothstep(0.,.9,vH));
  vec3 cd=normalize(vec3(vR-.5,.55,.45-vR*vR)+vec3(1e-5)); float vein=smoothstep(.022,.0,abs(fract(dot(vW,cd)*.62+vR*9.)-.5))*.22*smoothstep(.45,.62,fbm(vW*.9+vR*5.)); vec3 c=mix(body+vein,R,f); c*=.92+.25*vR; gl_FragColor=vec4(clamp(c,0.,12.)*uA,uA); }`;

/* ---------- shield ---------- */
GL.shieldV = /* glsl */`
attribute vec3 aB; attribute vec3 aC; varying vec3 vB,vC,vNn,vV; uniform vec4 uHit[7]; varying float vW2;
void main(){ vB=aB; vC=normalize(aC+vec3(1e-6)); vec3 d=normalize(position+vec3(1e-6)); float w=0.; for(int i=0;i<7;i++){ float a=uHit[i].w; if(a>=0.&&a<2.5){ float an=acos(clamp(dot(vC,uHit[i].xyz),-.9999,.9999)); w+=exp(-pow((an-a*1.5)*5.5,2.))*exp(-a*1.5)*1.4+exp(-an*an*26.)*exp(-a*2.6)*2.; } } vW2=w;
  vec3 p=position*(1.-w*.045); vec4 m=modelViewMatrix*vec4(p,1.); vNn=normalMatrix*d; vV=-m.xyz; gl_Position=projectionMatrix*m; }`;
GL.shieldF = GL.noise + /* glsl */`
varying vec3 vB,vC,vNn,vV; varying float vW2; uniform float uA,uT; uniform vec3 cV,cM,cR;
void main(){ vec3 d=max(fwidth(vB),vec3(1e-5)); vec3 g=smoothstep(vec3(0.),d*1.4,vB); float e=1.-min(min(g.x,g.y),g.z); vec3 n=normalize(vNn+vec3(1e-6)),v=normalize(vV+vec3(1e-6)); float nv=clamp(abs(dot(n,v)),0.,1.); float f=pow(max(0.,1.-nv),2.4); float r=h31(floor(vC*40.));
  float tw=smoothstep(.93,1.,sin(uT*.8+r*50.)); vec3 b=mix(cV,cM,smoothstep(-.8,.8,vC.y+.3*sin(uT*.3)));
  float back=gl_FrontFacing?1.:.35; vec3 c=b*(e*(.16+.8*f)+f*.5+tw*.12); c+=mix(cR,vec3(1.3),clamp(vW2-.9,0.,1.))*vW2*(.35+1.2*e); gl_FragColor=vec4(clamp(c,0.,10.)*uA*back,0.); }`;
GL.boltF = /* glsl */`
varying vec2 vU; varying vec3 vNn,vV; uniform float uA; uniform vec3 uCol; void main(){ float t=clamp(vU.y,0.,1.); float x=abs(vU.x-.5)*2.; float a=pow(t,2.2)*exp(-x*x*9.); gl_FragColor=vec4((uCol*3.+vec3(1.4)*exp(-x*x*60.)*t)*a*uA,0.); }`;

/* ---------- campaign planets ---------- */
GL.planetF = GL.noise + /* glsl */`
varying vec3 vO,vNn,vV; uniform float uA,uT,uKind; uniform vec3 uC1,uC2;
void main(){ vec3 n=normalize(vNn+vec3(1e-6)),v=normalize(vV+vec3(1e-6)); float nv=clamp(dot(n,v),0.,1.); vec3 q=vO; float a=uT*.12; q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz;
  float w=fbm(q*2.2+uKind*7.); float h=fbm(q*(uKind<.5?vec3(1.6,5.,1.6):vec3(3.4))+w*2.2+uKind*3.); vec3 c=mix(uC1,uC2,smoothstep(.32,.68,h));
  float cr=0.; if(uKind>1.5&&uKind<2.5){ float k=abs(fbm(q*4.5)-.48); cr=smoothstep(.035,.0,k); c=mix(vec3(.035,.028,.04),vec3(.10,.08,.10),h); }
  if(uKind>.5&&uKind<1.5){ float k=abs(fbm(q*5.)-.5); c=mix(c,vec3(1.1,1.25,1.4),smoothstep(.04,.0,k)*.8); }
  float l=max(dot(n,normalize(vec3(-.55,.6,.65))),0.); vec3 col=c*(.06+1.25*l)+uC2*cr*1.5; vec3 r=reflect(-v,n); col+=vec3(1.)*pow(max(dot(r,normalize(vec3(-.55,.6,.65))),0.),40.)*.5*(uKind<1.5?1.:.15);
  float night=(1.-smoothstep(.0,.35,l)); if(uKind>3.5) col+=uC2*night*smoothstep(.55,.75,h)*1.4; col+=uC2*pow(max(0.,1.-nv),3.2)*1.5; gl_FragColor=vec4(clamp(col,0.,12.)*uA,uA); }`;
GL.planetV = /* glsl */`varying vec3 vO,vNn,vV; void main(){ vO=normal; vec4 m=modelViewMatrix*vec4(position,1.); vNn=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`;

/* ---------- last pass: frost, spectral smear, grade, tone map, dither ---------- */
GL.finalV = /* glsl */`varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`;
GL.finalF = GL.noise + /* glsl */`
varying vec2 vU; uniform sampler2D tDiffuse; uniform float uT,uWarp,uFreeze,uVig,uAspect,uFlash,uFade,uTop; uniform vec3 uFlashC,uSh; uniform vec4 uSd;
vec3 aces(vec3 x){ x=max(x,vec3(0.)); return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 c=vU-.5, uv=vU; float fr=0.;
  if(uFreeze>.001){ vec2 q=c*vec2(uAspect,1.)*3.; float n=fbm(vec3(q*2.2,3.)), k=abs(fbm(vec3(q*4.+n*3.,9.))-.5); float e=length(c*vec2(1.05,1.2))*1.55+(n-.5)*.55;
    fr=smoothstep(1.12-.42*uFreeze,1.45-.42*uFreeze,e)*uFreeze; float nd=smoothstep(.09,.0,k); uv+=(vec2(vn(vec3(q*7.,1.)),vn(vec3(q*7.,5.)))-.5)*.012*fr; fr*=.55+.45*nd; }
  float r2=dot(c,c); vec3 col=vec3(0.),wt=vec3(0.); float j=h21(gl_FragCoord.xy+fract(uT)*61.);
  for(int i=0;i<8;i++){ float s=(float(i)+j)/8.; vec3 w=vec3(smoothstep(.0,.55,s),1.-abs(s-.5)*1.7,smoothstep(1.,.45,s)); w=max(w,0.); vec3 t=clamp(texture2D(tDiffuse,uv-c*((s-.5)*r2*.014+(s)*uWarp*.10)).rgb,vec3(0.),vec3(20.)); col+=t*w; wt+=w; }
  col/=max(wt,vec3(1e-4)); col+=uFlashC*uFlash*exp(-r2*3.);
  col*=mix(1.,smoothstep(1.15,.25,length(c*vec2(1.05,1.))*1.25),uVig);
  col=mix(col,vec3(.93,1.02,1.14),fr*.85);
  col=aces(col*.92); col=pow(max(col,vec3(0.)),vec3(1./2.2));
  /* quiet zone under the words: left, right, bottom, top; on phones it follows the text block */
  float a=uTop>0.?.95*smoothstep(uTop+.07,uTop-.11,vU.y):max(max(uSd.x*(.72*smoothstep(.58,.24,vU.x)+.28*smoothstep(.36,0.,vU.x)),uSd.y*(.72*smoothstep(.42,.76,vU.x)+.28*smoothstep(.64,1.,vU.x))),max(uSd.z*smoothstep(.52,.12,vU.y),uSd.w*smoothstep(.58,1.,vU.y)));
  col=mix(col,uSh,a); col+=(j-.5)*.022; gl_FragColor=vec4(clamp(col*uFade,0.,1.),1.);
}`;
