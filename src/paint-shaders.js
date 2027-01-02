// The painted panorama's shaders (?paint, a test version; loaded only with it, by src/pano-paint.js). They hold the rules of the brush:
// the land is painted once in the sun and once in the shade (PAINT, DAB), and the light (TILE, AIR) chooses between the two every frame.
// The numbers of a place (PLACE in src/pano-paint.js) are uniforms, so the programs are built once, before any place is chosen.
// NB, FB: dots across the near and the far sheet of heights.
window.GLSL.paint = ({ PX0, NB, FB }) => {
const N13 = 256 * 2 ** 13, K_ = 111320;
const hx = (c) => `vec3(${[1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4)).join()})`;
const FULL = `#version 300 es
void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}`, HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp usampler2D;
`;
const MESHV = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D mesh,rings;
uniform int c0;uniform vec3 lean;uniform vec4 cam;uniform vec2 box;uniform float eye;
out vec2 g;const float PI=3.14159265;const int COLS=3072;
void main(){
  int k=c0+gl_VertexID/2,j=gl_InstanceID+(gl_VertexID&1),i=((k%COLS)+COLS)%COLS;
  vec4 R=texelFetch(rings,ivec2(j,0),0);vec2 b=floor(texelFetch(mesh,ivec2(i,j),0).rg*255.+.5);
  float az=float(k)/float(COLS)*2.*PI,h=R.g+(b.x*256.+b.y)*R.b,d=R.r*(lean.x+lean.y*cos(2.*az)+lean.z*cos(az));
  g=d*vec2(sin(az),cos(az));
  float al=atan(h-d*d*6.828e-8-eye,max(d,1.));gl_Position=vec4((az-cam.x)*cam.z/box.x*2.,(al-cam.y)*cam.z/box.y*2.,d/155000.*2.-1.,1.);
}
`;
const SPOT = HEAD + 'in vec2 g;layout(location=0) out uvec2 o;void main(){o=floatBitsToUint(g);}';
// for every dot: how many dots above the last ridge below it, and how far the ground jumped back there (doubling steps)
const GAP0 = HEAD + `uniform usampler2D spot;uniform float s;out vec4 o;float D(ivec2 c){
  vec2 p=uintBitsToFloat(texelFetch(spot,c,0).rg);return dot(p,p)==0.?0.:length(p);
}
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy);float d=D(c),b=c.y>0?D(c-ivec2(0,1)):d;
  float j=d>0.&&b>0.?log(d/b):0.;o=vec4(j>.07?0.:9999.,j>.07?j:0.,0,1);
}
`;
const GAP = HEAD + `uniform sampler2D gap;uniform int st;uniform float s;out vec4 o;void main(){
  ivec2 c=ivec2(gl_FragCoord.xy);vec2 a=texelFetch(gap,c,0).rg;if(c.y>=st){
    vec2 b=texelFetch(gap,c-ivec2(0,st),0).rg;b.x+=float(st);if(b.y*exp(-b.x*s/140.)>a.y*exp(-a.x*s/140.))a=b;
  }
  o=vec4(a,0,1);
}
`;
const HAZE = HEAD + `uniform sampler2D gap;uniform usampler2D spot;uniform float s;uniform int st,first;
out vec4 o;
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy);vec2 p=uintBitsToFloat(texelFetch(spot,c,0).rg);
  float d=length(p);if(d==0.){
    o=vec4(0);return;
  }
  vec3 a=vec3(0);int W=textureSize(gap,0).x;
  for(int i=-16;i<=16;i++){
    ivec2 q=c+ivec2(i*st,0);if(q.x<0||q.x>=W)continue;vec2 e=uintBitsToFloat(texelFetch(spot,q,0).rg);
    float r=length(e);if(r==0.)continue;float k=exp(-abs(log(r/d))*9.)*(1.-abs(float(i))/17.);
    vec2 g=texelFetch(gap,q,0).rg;if(first==1){
      float u=g.x*s*2.;g=vec2(exp(-u/max(160.*smoothstep(1.5,9.,d/1000.)+34.,20.))*clamp(g.y*1.9,0.,1.)*clamp(.55+g.y*.8,.6,1.5)*.9,0.);
    }
    a+=vec3(g.x,0.,1.)*k;
  }
  o=vec4(a.x/a.z,0,0,1);
}
`;
const LEAN = HEAD + `uniform sampler2D hs;uniform float unit,cell,s1,s2,s3,reach;uniform int big;
layout(location=0) out vec4 A;layout(location=1) out vec4 B;
float H(ivec2 c){
  vec2 b=floor(texelFetch(hs,clamp(c,ivec2(0),textureSize(hs,0)-1),0).rg*255.+.5);
  return (b.x*256.+b.y)*unit;
}
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy);float h0=H(c);vec2 a=vec2(0),e=vec2(0);
  float wa=0.,we=0.,b1=0.,v1=0.,b2=0.,v2=0.,b3=0.,v3=0.;
  for(int y=-4;y<=4;y++)for(int x=-4;x<=4;x++){
    vec2 q=vec2(x,y);float d=dot(q,q),h=H(c+ivec2(x,y))-h0,w=exp(-d/(2.*s1*s1));
    a+=q*h*w;wa+=q.x*q.x*w;b1+=h*w;v1+=w;
  }
  for(int y=-6;y<=6;y++)for(int x=-6;x<=6;x++){
    vec2 q=vec2(x,y)*float(big);float d=dot(q,q),h=H(c+ivec2(x,y)*big)-h0,w=exp(-d/(2.*s2*s2));
    e+=q*h*w;we+=q.x*q.x*w;b2+=h*w;v2+=w;
  }
  for(int y=-5;y<=5;y++)for(int x=-5;x<=5;x++){
    vec2 q=vec2(x,y)*float(big)*2.5;float d=dot(q,q),h=H(c+ivec2(q))-h0,w=exp(-d/(2.*s3*s3));
    b3+=h*w;v3+=w;
  }
  /* how much of the sky each spot sees: the highest land in eight directions. Gullies and hollows see less, so less light reaches them */
  float open=0.;for(int k=0;k<8;k++){
    float t=float(k)*.7853982+.3,up=0.;vec2 q=vec2(cos(t),sin(t));
    for(float r=1.5;r<reach;r*=1.7)up=max(up,(H(c+ivec2(round(q*r)))-h0)/(r*cell));
    open+=1.-up/sqrt(1.+up*up);
  }
  a/=wa*cell;e/=we*cell;vec4 s=vec4(a,e);A=s/sqrt(1.+s*s)*.5+.5;B=vec4(clamp(vec2(b1/v1-b2/v2,b2/v2-b3/v3)/120.+.5,0.,1.),0.,open/8.);
}
`;
/* One piece of the painting. No hour in here: a = in the sun (.a: pale air behind the ridge), b = in the shade (.a: mist on the ice),
   c = which way the ground leans (.xy), how early this dot catches the light (.z), soft light close by / far away (.w),
     d = when the sun comes and goes (.xy), ink (.z), land (.w), e = the brush's way (.xy), how much brush (.z) */
const LIB = `const float PX=${PX0.toFixed(3)},SEAM=.72;uniform vec2 uv0,fo;uniform vec3 globe;uniform float cellN,snowAt,treeAt,green,groundAt;
float st(float a,float b,float x){
  float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);
}
vec3 glaze(vec3 c,vec3 k,float a){
  return c*(1.-a*(1.-k));
}
vec3 glow(vec3 c,vec3 k,float a){
  return 1.-(1.-c)*(1.-clamp(a,0.,1.)*k);
}
vec2 unit(vec2 p){
  float y=p.y/6378137.,cl=globe.x,sl=globe.y,q=p.y/${K_}.*.0174532925;
  return uv0+vec2(p.x*${(N13 / 360 / K_).toFixed(9)}/(cl-sl*q),-q*${(N13 / 2 / Math.PI).toFixed(3)}/cl*(1.+.5*q*sl/cl));
}
float T1(sampler2D t,ivec2 i,float k){
  vec2 b=floor(texelFetch(t,i,0).rg*255.+.5);return (b.x*256.+b.y)*k;
}
float bi(sampler2D t,vec2 u,float k){
  u-=.5;ivec2 i=ivec2(floor(u));vec2 f=fract(u);return mix(mix(T1(t,i,k),T1(t,i+ivec2(1,0),k),f.x),mix(T1(t,i+ivec2(0,1),k),T1(t,i+1,k),
      f.x),f.y);
}
vec4 cub(sampler2D t,vec2 uv,float l){
  float sz=float(textureSize(t,0).x)/exp2(floor(l));vec2 u=uv*sz-.5,i=floor(u),f=u-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,a=w0+w1,b=w2+w3,p=(i-.5+w1/a)/sz+0./sz,q=(i+1.5+
      w3/b)/sz;
  p+=0.;vec2 P=p+.0/sz,Q=q;float L=floor(l);
  return (textureLod(t,vec2(P.x,P.y)+.0,L)*a.x+textureLod(t,vec2(Q.x,P.y),L)*b.x)*a.y+(textureLod(t,vec2(P.x,Q.y),L)*a.x+textureLod(t,Q,L)*
      b.x)*b.y;
}
vec4 cu2(sampler2D t,vec2 uv,float l){
  l=max(l,0.);float f=fract(l);vec4 a=cub(t,uv,l);return f<.02?a:mix(a,cub(t,uv,floor(l)+1.),f);
}
vec3 nor(vec2 g){
  return vec3(-g.x,g.y,1.)/sqrt(dot(g,g)+1.);
}
/* rows of the sheet run south */
float n(sampler2D t,int c,vec2 v,float k){
  v=mat2(.82,.57,-.57,.82)*v;return (textureLod(t,v/(k*8.),0.)[c]-.5)*8.;
}
vec2 comb(vec2 v,vec2 dir,float z,float len){
  vec2 a=vec2(0);float w=0.;for(int i=-20;i<=20;i++){
    float q=1.-abs(float(i))/21.;a+=(textureLod(hair,(v+dir*float(i)*len*z/20.)/(z*512.),0.).rg-.5)*q;
    w+=q;
  }
  return a/w*40.;
}
/* a backrun: water pushed into a drying wash leaves a pale heart and a dark feathery rim */
float bloom(vec2 v,float c,float rough){
  float f=1.;vec2 i0=floor(v/c);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 i=i0+vec2(x,y);vec4 r=textureLod(hair,(i*vec2(7.,13.)+3.5)/512.,0.);
    vec2 h=fract(r.rg*57.31);float R=c*(.10+.17*fract(r.g*91.7));float d=length((v-(i+h)*c)*vec2(1.,1.2+.5*h.x))+rough*(R/150.)-R;
    f*=1.-.24*st(6.,-R*.55,d);f*=1.+.30*exp(-max(d+5.,0.)/5.)*exp(-max(-d-5.,0.)/14.);
  }
  return f;
}
vec3 K(vec3 c){
  return -log(c);
}
float band(float y,float a,float b){
  float m=clamp(1.25-abs(y-(a+b)*.5)/((b-a)*.5),0.,1.);return m*m*(3.-2.*m);
}
`;
const PAINT = HEAD + `uniform usampler2D spot;uniform sampler2D nH,fH,nA,nB,fA,fB,nW,fW,hair,wash,gap,mS;
uniform vec4 cam;uniform vec2 box,off;uniform float eye,z0,mode,busy,inkK,aoK,relief;
uniform vec3 Sa;layout(location=0) out vec4 oa;layout(location=1) out vec4 ob;
layout(location=2) out vec4 oc;layout(location=3) out vec4 od;layout(location=4) out vec4 oe;
${LIB}
/* where the circle closes, the washes of both ends melt into each other, or an upright seam would show */
/* slopes and bends are stored in 8 bits a value (LEAN packs them) */
vec4 un4(vec4 a){a=clamp(a*2.-1.,-.995,.995);return a/sqrt(1.-a*a);}vec4 slo(sampler2D t,vec2 u,float l){return un4(cu2(t,u,l));}
vec4 ben(sampler2D t,vec2 u,float l){vec4 b=cu2(t,u,l);return vec4((b.xy-.5)*120.,0.,b.w);}
float tS=0.;const vec2 ROUND=vec2(6.2831853*PX,0);float nv(sampler2D t,int c,vec2 v,float k){
  float a=n(t,c,v,k);return tS>0.?mix(a,n(t,c,v-ROUND,k),tS):a;
}
vec2 cv2(vec2 v,vec2 d,float z,float l){
  vec2 a=comb(v,d,z,l);return tS>0.?mix(a,comb(v-ROUND,d,z,l),tS):a;
}
void main(){
  vec2 fc=gl_FragCoord.xy+off;ivec2 c=ivec2(fc);vec2 p=uintBitsToFloat(texelFetch(spot,c,0).rg);
  oa=ob=oc=od=vec4(0);oe=vec4(.5,.5,0.,0.);if(dot(p,p)==0.)return;
  vec2 ang=cam.xy+(fc-box*.5)/cam.z;ang.x=mod(ang.x+SEAM,6.2831853)-SEAM;
  tS=st(6.2831853-SEAM-.30,6.2831853-SEAM,ang.x);vec2 v=vec2(ang.x,-ang.y)*PX;
  float z=PX/cam.z;
  float n1=nv(wash,0,v,700.)*.9,n2=nv(wash,1,v,200.),n3=nv(wash,2,v+77.,48.),f2=nv(wash,0,v+vec2(310,55),90.),flat_=nv(wash,1,v*vec2(.25,
      1.)+vec2(99,410),230.);
  float d=length(p),km=d/1000.;vec2 u=unit(p),un=u/${NB}.,uf=(u+fo)/8./${FB}.,q=min(un,1.-un);
  float w=st(.0,.03,min(q.x,q.y)),mpd=d/PX;
  float l=log2(max(d/cam.z/cellN*1.1,1.));vec4 A=w>0.?slo(nA,un,l):vec4(0),B=w>0.?ben(nB,un,l):vec4(0);
  if(w<1.){
    A=mix(slo(fA,uf,l-3.),A,w);B=mix(ben(fB,uf,l-3.),B,w);
  }
  float h=w>=1.?bi(nH,u,.5):mix(bi(fH,(u+fo)/8.,1.),w>0.?bi(nH,u,.5):0.,w);
  /* beyond the far sheet (some 65 km) only the outlines are known: the brush makes up snow and rock there */
  vec2 qf=min(uf,1.-uf);float known=w>0.?1.:st(.0,.04,min(qf.x,qf.y));A*=known;B.xyz*=known;h=mix(snowAt+350.,h,known);
#define BR(s) (w>.5?slo(nA,un,log2(max(mpd*(s)/cellN*1.1,1.))):slo(fA,uf,log2(max(mpd*(s)/cellN*1.1,1.))-3.))
  vec4 g13=BR(13.);vec3 N1=nor(A.xy),N3=nor(A.zw);float steep=length(A.xy);
  vec2 gb=vec2(g13.z,-g13.w),rt=vec2(cos(ang.x),-sin(ang.x)),tw=-vec2(sin(ang.x),cos(ang.x));
  float mg=length(gb)+1e-4;vec2 dn=normalize(vec2(-dot(gb,rt)/mg,mg+.12*dot(-gb,tw)/mg));
  float zc=max(z0,.12);vec2 h1=cv2(v,dn,zc*1.6,34.),h2=cv2(v+37.,dn,zc*3.4,16.);
  /* hs: how this height would look at Kala Patthar in September, where the rules were painted: what counts is the distance to the snow line */
  float hs=h+5960.-snowAt,veg=st(5750.,5450.,hs),cb=clamp(h1.g*.9,-2.4,2.4)*(1.-.62*veg),fine_=clamp(h2.r*.55+h2.g*.75,-2.4,2.4),rg=nv(wash,1,v+vec2(13,900),
      26.)*.7+nv(wash,2,v+400.,15.)*.6;
  cb*=busy;fine_*=busy;
  vec2 W=w>.5?textureLod(nW,un,0.).rg:textureLod(fW,uf,0.).rg;
  float al=hs<5300.?mix(1500.,2900.,clamp((hs-4900.)/400.,0.,1.)):hs<5650.?mix(2900.,3750.,(hs-5300.)/350.):hs<5950.?mix(3750.,4500.,
      (hs-5650.)/300.):hs<6600.?mix(4500.,5000.,(hs-5950.)/650.):mix(5000.,8000.,min(1.,(hs-6600.)/2250.));
  /* the valley bottoms of this land, for the mist */
  float floor_=bi(mS,(u+fo)/8./4.,1.);
  /* woods below the tree line: a soft green wash, thicker on slopes than on flat valley ground, thinning out upwards; no single trees */
  float wood=st(treeAt+120.,treeAt-260.,h+150.*n1+70.*n2)*st(-.55,.75,n2*.8+n3*.25+.6*n1+.7*st(.12,.45,steep))*st(1.9,1.2,steep)*(.55+.45*st(.06,.25,steep));
  float cu=B.x,cv=B.y,near=st(8.4,5.2,km+.35*n2),clus=mix(1.,.12+.88*st(-.25,.75,n2*.8+n3*.45),near),hz_=textureLod(gap,fc/box,0.).r*
      clamp(1.+.30*f2+.16*flat_,.45,1.35),wet,sA=1.,early,snow_[2];
  vec3 X[2],lean;
  if(mode>1.){
    vec4 P1=BR(2.2),P2=BR(6.);vec3 M1=nor(P1.xy),M3=nor(P2.zw);lean=M1+M3+(N1-nor(BR(9.).xy))*1.6*relief;
    float s1=length(P1.xy);early=cb*.13+fine_*.05+.10*n3;float s2=0.;
    for(int i=0;i<2;i++){
      float li=float(1-i),p_=(al+170.*n2-5.*clamp(cv,-60.,60.)+140.*(1.-li)-420.*clamp(s1-.8,-.4,.8)-3950.)/1150.+.16*fine_+.15*cb+.05*rg,
          sno=st(.47,.53,p_),roc=st(-.04,.04,s1+cb*.20+fine_*.07+rg*.06-cu*.0045-1.16)*sno;
      s2=max(s2,sno);snow_[i]=sno;
      vec3 x=i==0?mix(${hx('#f6e4d6')},${hx('#ecc4b0')},st(.25,1.25,n2+.4*n1)*.75):mix(${hx('#86a0ae')},${hx('#a3b3b6')},st(0.,.5,dot(M3,Sa)+.1*
          n2));
      x=mix(x,i==0?mix(${hx('#8d7f8c')},${hx('#9b8a90')},st(-.6,.8,n2)):mix(${hx('#5f6c86')},${hx('#6d7b92')},st(-.6,.8,n2)),roc);
      float hz=al+90.*n1+60.*n2+90.*cb+40.*fine_;vec3 lo=mix(${hx('#566581')},${hx('#8f8289')},li);
      lo=mix(lo,mix(${hx('#647889')},${hx('#94948a')},li),st(3900.,3300.,hz));
      lo=mix(lo,mix(${hx('#74909a')},${hx('#a9a99c')},li),st(2900.,2300.,hz));
      lo=mix(lo,mix(${hx('#66839a')},${hx('#a3b3ab')},li),st(3900.,2700.,hz)*.75);
      lo*=1.-.10*st(.7,.9,cb*.5+fine_*.4)+.02*n2;
      /* lower ground: dry and ochre in winter, green after the rains */
      float lowl=st(treeAt+500.,treeAt-400.,h);lo=mix(lo,mix(mix(${hx('#7b858c')},${hx('#b3aa92')},li),mix(${hx('#7f9184')},${hx('#a9b591')},li),clamp(.10+.85*green+.25*n2,0.,1.)),lowl*.7);
      vec3 tr=mix(mix(${hx('#6b7f79')},${hx('#87977f')},li),mix(${hx('#7c9086')},${hx('#9dab8d')},li),st(-.9,.9,n3*.28+n2*.7+cb*.15));
      tr*=1.+.03*n3;X[i]=mix(mix(lo,tr,wood*.9),mix(x,mix(tr,x,.22),wood*.82),sno);
    }
    sA=1.-.85*s2;wet=clamp(st(330.,-140.,h-floor_+60.*n1+26.*n2+30.*cb)*st(.5,2.2,km)*.92,0.,.92);
  }
  else{
    vec3 N9=nor(BR(170.).xy);lean=N1+(N1-N9)*1.3;early=mix(.10*cb+.05*rg+.06*n3,.05*n3+.03*cb*(1.-veg)+.02*n2,near);
    float rib=clamp(cb*.55+n3*.35-cv*.010,-1.6,1.6);
    for(int i=0;i<2;i++){
      float m=float(1-i),s0=(al+170.*n2-5.*clamp(cv,-60.,60.)+140.*(1.-m)-420.*clamp(steep-.8,-.4,.8)-4060.)/1150.+clus*(.17*fine_+.12*cb)+.05*
          rg-.5,snow=st(-.035,.035,s0),rock=st(-.05,.05,steep+clus*(cb*.17+fine_*.10)+rg*.07+(1.-clus)*.10-cu*.0045-1.16)*snow;
      vec3 sn=mix(mix(${hx('#8296b2')},${hx('#a3aebf')},st(.05,.55,dot(N3,Sa))),mix(${hx('#f8e8d8')},${hx('#ecc9b2')},st(.75,.30,dot(N3,Sa)+.05*
          n2)),m);
      sn=mix(sn,mix(${hx('#5f6580')},${hx('#a48f90')},m),rock);
      float hz=al+90.*n1+60.*n2+40.*cb;vec3 G=mix(mix(${hx('#666f8c')},${hx('#8f8896')},m),mix(${hx('#7d92a3')},${hx('#93a5a8')},m),st(4500.,
          3500.,hz));
      G=mix(G,${hx('#b4c1b8')},st(3700.,2000.,hz)*.92);G=mix(G,${hx('#93a9ab')},st(1900.,900.,hz)*.5);
      vec3 x=mix(G,sn,snow);
      x=mix(x,${hx('#d3bdb1')},.20*st(7.,11.,km)+.10*st(5.,7.,km));x*=1.+near*rib*.05;
      x*=1.+.022*fine_;X[i]=mix(x,${hx('#a3b5cb')},near*clus*(1.-m)*st(.05,.2,fine_*.55+cb*.75+.5*n2-steep*.5-1.05)*st(5300.,5550.,h)*.8);
    }
    wet=clamp(st(5600.,5110.,h+80.*n1+45.*n2+12.*n3)*st(.5,2.2,km)*.95,0.,.92);
  }
  float e1=0.;for(int i=1;i<=2;i++){
    vec2 a=uintBitsToFloat(texelFetch(spot,min(c+ivec2(0,i),ivec2(box)-1),0).rg);
    float da=dot(a,a)==0.?1e6:length(a);e1=max(e1,st(.02,.12,log(da/d))*(i==1?1.:.6));
  }
  float ik=e1*inkK*clamp(mode>1.?1.+.35*f2+.2*n3:.72+.5*f2+.3*n3,.08,1.4);
  {
    float fg=st(1.5,.32,km+.10*n2);if(fg>0.){
      float lv=log2(max(d*.012,.5)),l0=floor(lv),fr=st(.3,.7,lv-l0);vec2 q1=p/exp2(l0),q2=p/exp2(l0+1.);
      float g1=mix(n(wash,2,q1,2.4),n(wash,2,q2,2.4),fr),g2=mix(n(wash,1,q1+9.,.8),n(wash,1,q2+9.,.8),fr);
      for(int i=0;i<2;i++){
        float m=float(1-i);vec3 G1=mix(${hx('#5b5a6c')},${hx('#726a78')},st(-.8,1.2,n2+.35*g1));
        G1=mix(G1,${hx('#85806f')},st(.1,1.5,n1+.7*n2+.25*g1)*.42);G1=mix(G1,mix(${hx('#8a8694')},${hx('#b9a698')},m),st(.85,1.35,g2+.35*g1)*.6*(.14+
            .20*m));
        G1*=1.-.07*st(.7,1.4,-g2+.2*g1);
        float turf=st(5480.,5050.,hs+40.*n2),hold=max(turf,wood);vec3 own=X[i]*(1.+.02*n2);
        /* in the snow: soft wind waves, and here and there a stone or a bush that looks out */
        vec3 sw=mix(mix(${hx('#8fa3b8')},${hx('#a7b5c6')},st(-1.2,1.3,g1*.7+g2*.25+n2*.45+n1*.2)),mix(${hx('#ead6c8')},${hx('#f6e8da')},st(-1.2,1.3,g1*.7+g2*.25+n2*.45+n1*.2)),m);
        sw=mix(sw,mix(${hx('#6a7188')},${hx('#9a8b8c')},m),st(1.0,1.22,n2*.5+.42*g1+.34*g2+steep*1.15)*.66);sw=mix(sw,X[i],wood*.9);
        X[i]=mix(X[i],mix(mix(G1,own,max(hold,.25*st(5600.,5300.,hs))),sw,snow_[i]),fg*.94);
      }
      sA=max(sA,fg);hz_*=1.-fg;early*=1.-.7*fg;
    }
  }
  float soft=st(4.2,1.8,km)*(mode>1.?veg:1.);lean=normalize(lean);float di=(textureLod(hair,v/(z0*512.)+.37,0.).g-.5)*3.;
  /* hollows and gullies see less sky than the land around them: a second, violet wash there, and the ribs between them a touch paler.
     Twice as strong in the shade, where the sky is the only light. Compared with its surroundings, so a steep wall is not simply dark */
  if(aoK>0.){
    float wide=w>.5?cu2(nB,un,max(l+2.5,5.)).w:cu2(fB,uf,max(l-.5,2.5)).w,low=(wide-B.w)*7.+.22*cb,hollow=st(.12,1.,low)*aoK,rib=st(.12,.9,-low)*aoK;
    X[0]=glaze(X[0],vec3(.60,.57,.70),hollow*.50)*(1.+.05*rib);X[1]=glaze(X[1],vec3(.55,.58,.74),hollow*.55)*(1.+.10*rib);
  }
  /* far mountains keep their snow and rock under the veil (owner, 2 Jan: "as if they're not painted at all") */
  float fk=.9*st(8.,22.,km);hz_*=1.-.6*st(15.,50.,km);
  for(int i=0;i<2;i++){vec3 m=i==0?vec3(.80,.72,.69):vec3(.53,.59,.67);X[i]=mix(m,X[i],1.+fk);}
  /* the thin veil (owner's pick, 27 Dec): a little mist in the hollows and at the foot of the next ridge, and air that hides 8 % of a slope at 5 km, 30 % at 15 km, never more than half */
  {
    float wd=w>.5?cu2(nB,un,max(l+4.,6.)).w:cu2(fB,uf,max(l+1.,3.)).w,pit=st(.6,.1,wd);
    wet*=clamp(.75*(.45+.7*pit+.22*n1+.12*n2)+.34*st(.15,.9,hz_),0.,1.);
    float air=.5*(1.-exp(-max(km-2.,0.)/14.))*mix(1.,.62,st(groundAt-1000.,groundAt+1400.,h))*(1.+.10*n2);wet=1.-(1.-wet)*(1.-clamp(air,0.,.9));
  }
  oa=vec4(clamp(X[0],0.,1.),clamp(hz_/1.4,0.,1.));ob=vec4(clamp(X[1],0.,1.),wet);
  oc=vec4(lean.xy*.5+.5,clamp(early/1.4+.5,0.,1.),km<4.6?.5-.5*soft:.5+.5*st(5.,11.,km));
  od=vec4(W+di/255.,ik/1.6,1.);oe=vec4(dn*.5+.5,sA,1.);
}
`;

/* the brush: every stroke is one flat colour laid down the slope, big ones first. It carries its own light too, so a stroke lights up as a whole. A stroke never crosses a ridge */
const DAB = HEAD + `uniform usampler2D spot;uniform sampler2D a,b,c,d,e,hair;uniform vec4 cam;
uniform vec2 box,off,at,pb;uniform float size,z0,front,grainK;uniform sampler2D fa,fb,fc,fd;uniform vec3 S1,S2;layout(location=0) out vec4 oa;
layout(location=1) out vec4 ob;layout(location=2) out vec4 oc;layout(location=3) out vec4 od;
const float PX=${PX0.toFixed(3)},SEAM=.72;
float D(vec2 s){
  vec2 p=uintBitsToFloat(texelFetch(spot,ivec2(clamp(s,vec2(0),box-1.)),0).rg);
  return dot(p,p)==0.?1e6:length(p);
}
vec4 H(vec2 i){
  return textureLod(hair,(i*vec2(7.,13.)+.5)/512.,0.);
}
/* what the eye would see here, morning and afternoon together: only used to judge where small strokes have something to say */
vec3 see(vec2 u,float l){
  vec4 C=textureLod(c,u,l),A=textureLod(a,u,l),B=textureLod(b,u,l);float k=textureLod(d,u,l).a;
  if(k<.01)return vec3(.8);C/=k;vec3 N=vec3(C.xy*2.-1.,0.);N.z=sqrt(max(0.,1.-dot(N.xy,N.xy)));
  float t=(C.z-.5)*1.4,s=.05+.55*max(0.,1.-2.*C.w);return mix(B.rgb,A.rgb,.5*smoothstep(-s,s,(dot(N,S1)-.27)*6.+t)+.5*smoothstep(-s,s,
      (dot(N,S2)-.27)*6.+t))/k;
}
void strokes(){
  vec2 pc=gl_FragCoord.xy-at,fc=pc+off,ang=vec2(mod(cam.x+(fc.x-box.x*.5)/cam.z+SEAM,6.2831853)-SEAM,cam.y+(fc.y-box.y*.5)/cam.z),
      v=vec2(ang.x,-ang.y)*PX;
  float z=PX/cam.z;ivec2 ip=ivec2(pc);
  oa=texelFetch(a,ip,0);ob=texelFetch(b,ip,0);oc=texelFetch(c,ip,0);od=texelFetch(d,ip,0);
  float am=texelFetch(e,ip,0).z;if(od.a<.5){
    oa=ob=oc=od=vec4(0);return;
  }
  float d0=D(fc),rl=0.,bl=1.2;vec2 bu=pc/pb;/* close up there is less to tell strokes apart by, so each gets more of a tone of its own */
    float close=grainK*smoothstep(1.2,.25,z0)*(.12+.88*smoothstep(900.,2600.,d0)),even=.35+.65*smoothstep(500.,2000.,d0);vec3 bk=vec3(1);bool hit=false;
  for(int L=0;L<4;L++){
    float sz=size*z0*(L==0?30.:L==1?17.:L==2?9.:5.),ce=sz*.95,best=-1.;vec2 i0=floor(v/ce),tu=bu;
    float tl=bl,br=0.;vec3 tk=bk;
    for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
      vec2 i=i0+vec2(x,y);vec2 g=fract(H(i+float(L)*37.).rg*61.7),h=fract(H(i+float(L)*37.+211.).rg*47.3);
      if(h.x<=best)continue;vec2 m=(i+.5+(g-.5)*.9)*ce,sh=(m-v)*vec2(1.,-1.)/z,s=pc+sh,u=clamp(s/pb,vec2(.001),vec2(.999));
      if(abs(log(D(fc+sh)/d0))>.16)continue;vec2 dn=normalize(textureLod(e,u,0.).xy*2.-1.+1e-4);
      float t=(h.y-.5)*.5;dn=mat2(cos(t),sin(t),-sin(t),cos(t))*dn;vec2 q=v-m;
      float al=dot(q,dn)/(sz*1.55*(.7+.6*g.x)),ac=dot(q,vec2(-dn.y,dn.x))/(sz*.52)+al*al*(g.y-.5)*.7;
      if(abs(al)>1.3||abs(ac)>1.3)continue;
      float h1=textureLod(hair,vec2(ac*.045+g.x,al*.010+g.y),0.).g-.5,h2=textureLod(hair,vec2(al*.05+g.y,h.y),0.).r-.5;
      if(max(abs(al)+h1*1.5,abs(ac)+h2*.7)>.95)continue;
      if(L>0){
        vec3 k=see(u,L==1?1.4:.6),w=see(u,L==1?5.:L==2?4.:3.);if(length(k-w)<(L==1?.035:L==2?.075:.115)+.03*(g.x-.5))continue;
      }
      best=h.x;tu=u;tl=L==0?2.:L==1?1.4:.6;tk=1.+(g.y-.5)*(.075*even+.36*close)+(vec3(g.x,.5,h.y)-.5)*.03;
      br=h1;
    }
    if(best>=0.){
      hit=true;bu=tu;bl=tl;bk=tk;rl=br;
    }
  }
  vec4 D4=textureLod(d,bu,bl);if(D4.a<.05)return;vec4 A=textureLod(a,bu,bl)/D4.a,B=textureLod(b,bu,bl)/D4.a,C=textureLod(c,bu,bl)/D4.a;
  D4/=D4.a;bk*=1.+clamp(rl,-.3,.3)*.16;
  oa.rgb=mix(oa.rgb,min(A.rgb*bk,1.),am);ob.rgb=mix(ob.rgb,min(B.rgb*bk,1.),am);
  oc=mix(oc,C,am);od.xy=mix(od.xy,D4.xy,am);if(size>.9){
    oa.a=mix(oa.a,A.a,am);ob.a=mix(ob.a,B.a,am);
  }
}
/* our own ground in front (FORE), drawn twice as fine and averaged here, so its edges are smooth */
void main(){
  strokes();if(front<.5)return;vec2 u=gl_FragCoord.xy/516.;
  vec4 F=texture(fd,u);if(F.a<.01)return;float k=F.a;
  oa=mix(oa,vec4(texture(fa,u).rgb/k,0.),k);ob=mix(ob,vec4(texture(fb,u).rgb/k,0.),k);
  oc=mix(oc,vec4(texture(fc,u).rgb/k,.36),k);od=mix(od,vec4(F.rgb/k,1.),k);
}
`;

/* the sky, once: how thick each wash lies. The hour colours them later */
const SKY = HEAD + `uniform sampler2D hair,wash;uniform vec4 b0;uniform vec2 box;layout(location=0) out vec4 o;
layout(location=1) out vec4 o1;
${LIB}
void lay(vec2 v,out vec4 a,out vec4 b){
  float n1=n(wash,0,v,700.)*.9,n2=n(wash,1,v,200.),n3=n(wash,2,v+77.,48.),flat_=n(wash,1,v*vec2(.25,1.)+vec2(99,410),230.),fe=n(wash,1,v,
      90.)*.10;
  for(int i=0;i<3;i++){
    float f=float(i),q=n(wash,1,v*vec2(.36,1.)+vec2(371.*f+90.,157.*f),i==0?620.:i==1?460.:330.)*.62+n(wash,0,v*vec2(.45,1.)+vec2(f*77.,31.),
        210.)*.14+fe,ty=(v.y+1750.)/900.;
    a[i]=i==1?q+.42-abs((v.y+1130.)/520.)*.9:q+.18-ty*.75;
  }
  a.w=.06*n1;
  b=vec4(bloom(v+vec2(400,0),900.,n3*10.+n(wash,2,v,14.)*4.)*(.85+.2*n2),.13*flat_+.05*n2,46.*n2+60.*n1,.08*n2);
}
void main(){
  vec2 u=gl_FragCoord.xy/box,ang=vec2(mod(u.x*6.2831853+SEAM,6.2831853)-SEAM,mix(b0.x,b0.y,u.y)),v=vec2(ang.x,-ang.y)*PX;
  lay(v,o,o1);float t=st(6.2831853-SEAM-.42,6.2831853-SEAM,ang.x);if(t>0.){
    vec4 a,b;lay(v-vec2(6.2831853*PX,0),a,b);o=mix(o,a,t);o1=mix(o1,b,t);
  }
}
`;

/* THE LIGHT. Runs every frame on the finished painting: is the sun up for this dot, does the ground lean towards it, then the colour of the hour, air, mist and ink */
const LIGHTV = `#version 300 es
precision highp float;uniform vec4 cam,r,q;uniform vec2 box;uniform float sk[5];
out vec2 ang,uv;flat out vec3 top,bot,w1,w2;
#define MIX5(a,b,c,d,e) (a*sk[0]+b*sk[1]+c*sk[2]+d*sk[3]+e*sk[4])
void main(){
  vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);ang=mix(r.xy,r.zw,k);uv=mix(q.xy,q.zw,k);
  gl_Position=vec4((ang-cam.xy)*cam.z/box*2.,0,1);
  top=MIX5(${hx('#aeb0c4')},${hx('#b9c0bf')},${hx('#a9bcc2')},${hx('#c6bcab')},${hx('#b4b4bf')});
  bot=MIX5(${hx('#f0c9a4')},${hx('#eed5bb')},${hx('#dcd9c6')},${hx('#ecd0b6')},${hx('#ecc3a4')});
  w1=MIX5(${hx('#98a3c0')},${hx('#9db4c4')},${hx('#8fabc0')},${hx('#a3adc2')},${hx('#9ba8c2')});
  w2=MIX5(${hx('#f1c39b')},${hx('#f0cda9')},${hx('#bccbd0')},${hx('#efcfa9')},${hx('#eebb93')});
}
`;
const LIGHT = `uniform sampler2D hair,wash,ring;uniform vec4 cam,sunp;uniform float hour,mode,grain,fade,layer,th,noon,castK,castFar,formK,keyK,add,far,
    hazeK,mistK,warm,up,gr,ray,rim,softK,relief;
uniform float sk[5];uniform vec3 S,tint,cool,form,key,haze,mist;in vec2 ang,uv;
flat in vec3 top,bot,w1,w2;out vec4 o;const float PX=${PX0.toFixed(3)};
float st(float a,float b,float x){
  float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);
}
vec3 K(vec3 c){
  return -log(c);
}
vec3 glow(vec3 c,vec3 k,float a){
  return 1.-(1.-c)*(1.-clamp(a,0.,1.)*k);
}
vec3 glaze(vec3 c,vec3 k,float a){
  return c*(1.-a*(1.-k));
}
float n(sampler2D t,int c,vec2 v,float k){
  v=mat2(.82,.57,-.57,.82)*v;return (textureLod(t,v/(k*8.),max(0.,log2(64.*PX/(cam.z*k))))[c]-.5)*8.;
}
float dots(vec2 v,float z0){
  return (textureLod(hair,v/(z0*512.),0.).r-.5)*1.1+(textureLod(wash,mat2(.82,.57,-.57,.82)*v/(z0*80.),2.)[2]-.5)*.8;
}
/* beams: one ring of random spokes round the sun */
float beam(vec2 dv,float d,float n2){
  return textureLod(ring,vec2(fract(atan(dv.x,dv.y)/6.2831853+1.+n2*.0022),.5),0.).r*st(1750.,300.,d)*st(20.,190.,d)*clamp(.86+.20*n2,.3,1.2);
}
/* paper tooth, glued to the land; between two zooms the two sizes melt into each other */
vec3 paper(vec3 C,vec2 v,float n3){
  float f=fract(gr),z=exp2(floor(gr));return C*(1.+mix(dots(v,z),dots(v,z*2.),st(.25,.75,f))*.085*grain)*(1.+.012*n3);
}
`;
/* The filed layers of a piece: a = colour in the sun, .a ink; b = colour in the shade, .a how much of the dot is land; c, d half as fine: c = lean of the
   stroke, pale air, mist; d = sun reaches it, sun leaves it, distance, the stroke's own light. Colours run on past the edge of the land, so nothing shows a fringe */
const SCENE = `precision highp sampler2DArray;uniform sampler2DArray a,b,c,d;uniform float above,rimK;
const float RIM=21./${PX0.toFixed(3)},TOPQ=514./516.;
` + LIGHT + `
/* film: bright snow bends gently towards paper white and keeps its brushwork; darker paint stays as it is */
vec3 film(vec3 c){
  float l=dot(c,vec3(.3,.59,.11)),k=l<.70?l:.70+.25*(1.-exp((.70-l)/.25));return c*(k/max(l,1e-4));
}
/* q: the spot in the pieces; at: where it stood when it was painted, for the paper; eye: where it stands now, for the sun; open_: sky just above it, 0 to 1 */
vec3 scene(vec3 q,vec2 at,vec2 eye,float open_,float ink){
  vec4 A=textureLod(a,q,0.),B=textureLod(b,q,0.),C2=textureLod(c,q,0.),D2=textureLod(d,q,0.),C=vec4(C2.xy,D2.a,D2.b),D=vec4(D2.xy,A.a,1.);A.a=C2.b;B.a=C2.a;
  vec2 v=vec2(mod(at.x+.72,6.2831853)-.72,-at.y)*PX,g=vec2(mod(eye.x+.72,6.2831853)-.72,-eye.y)*PX;float dx=g.x-sunp.x;
  dx-=6.2831853*PX*round(dx/(6.2831853*PX));float ds=length(vec2(dx,g.y-sunp.y)),n3=n(wash,2,v+77.,48.);
  vec3 N=vec3(C.xy*2.-1.,0.);N.z=sqrt(max(0.,1.-dot(N.xy,N.xy)));float soft=max(0.,1.-2.*C.w),away=max(0.,2.*C.w-1.),e=(C.z-.5)*1.4,on=D.r*6.8+5.8,left=D.g*6.8+11.4;
  float sun=min(hour-on,(left-hour)*2.)*3.,turn=(dot(N,S)-th)*6.,sf=(mode>1.?.05:.30)+.55*soft,li=st(-sf,sf,min(sun,turn)+e);
  /* soft edges: a shadow thrown from far away has a wider edge than the shade on a slope that only turns away */
  if(softK>0.)li=mix(li,st(-.42-sf,.42+sf,sun+e)*st(-.55-sf,.55+sf,turn+e*1.4),softK);
  vec3 L=A.rgb,Z=B.rgb,X;Z*=mix(vec3(1),mix(vec3(.93,.96,.98),vec3(1.07,1.04,1.02),st(.05,.6,dot(N,S))),st(.44,.58,dot(Z,vec3(.3,.59,.11))));
  if(mode>1.){
    /* how squarely each spot faces the sun, and in the shade how much of it faces the sky */
    float square=clamp((dot(N,S)-th)*1.25,-.2,1.),side=dot(N.xy,S.xy)/max(length(S.xy),.2);
    L*=mix(1.,.92+.24*square,relief);Z*=mix(1.,1.12+.28*side,relief);
    X=mix(Z*mix(vec3(1),cool*1.22,noon),L*mix(vec3(1),key*1.05,keyK*.85),li);
    X=mix(X,vec3(.725,.706,.776),far*.20*away);X=mix(X,vec3(.80,.79,.78),.05*away);
    X=mix(X,haze,clamp(A.a*1.4*hazeK*1.1*mix(1.,.5,away),0.,.6));
  }
  else{
    float vis=st(-.2,.2,sun+e);X=mix(L,Z,(1.-li)*.8);X=mix(X,vec3(.725,.706,.776),far*mix(.24,.64,away));
    X=glaze(X,cool,(1.-vis)*castK*mix(1.,castFar,away));X=glaze(X,form,vis*(1.-li)*formK*.8);
    X=glaze(X,key,li*keyK);X=glow(X,mix(vec3(1.,.894,.753),key,.35),li*add);
    X=mix(X,haze,clamp(A.a*1.4*hazeK*1.5,0.,.8));X=mix(X,mist,clamp(B.a*max(mistK,.72)/.95,0.,.92));
  }
  X=glow(X,vec3(1.,.863,.682),pow(clamp((1500.-ds)/1440.,0.,1.),2.2)*.42*warm*up);
  float halo=pow(max(0.,1.-ds/330.),2.)*.62+pow(max(0.,1.-ds/980.),3.)*.30;
  X=glow(X,vec3(1.,.90,.68),halo*.30*warm*up);
  /* a ridge close to the sun gets a bright edge: is there sky just above this dot? The piece above this one is asked where this one ends */
  X=glow(X,vec3(1.,.90,.75),open_*st(1000.,120.,ds)*.5*rim*up);
  if(mode>1.){
    X=mix(X,mist,B.a);X*=1.-.10*B.a*(1.-B.a)*4.*(.6+.4*n3);
  }
  X*=exp(-ink*2.56*(mode>1.?K(${hx('#6a4a44')}):K(${hx('#7a5648')})));if(mode<1.)X=mix(vec3(dot(X,vec3(.3,.59,.11))),X,1.+.30*st(10.5,12.,
      hour)*st(.3,.55,S.z));
  X=glow(X,vec3(1.,.87,.68),beam(vec2(dx,g.y-sunp.y),ds,n(wash,1,v,200.))*ray*up*.30);
  return paper(film(clamp(X,0.,1.)),v,n3);
}
`;
const TILE = HEAD + SCENE + `uniform float slide;void main(){
  vec3 q=vec3(uv,layer);float k=textureLod(b,q,0.).a;if(k<.004)discard;
  /* on the way up the ground at your feet sinks out of the picture by itself: only those pieces are asked for then */
  if(slide>0.&&(ang.y+slide>-.38||abs(textureLod(d,q,0.).b-.36)>.04))discard;
  float open_=0.;vec2 g=vec2(mod(ang.x+.72,6.2831853)-.72,-ang.y)*PX;float dx=g.x-sunp.x;dx-=6.2831853*PX*round(dx/(6.2831853*PX));
  if(rim*up>.01&&length(vec2(dx,g.y-sunp.y))<1000.){
    for(int i=1;i<=3;i++){
      vec3 w=vec3(uv.x,uv.y+RIM*rimK*float(i)/3.,layer);
      open_+=1.-(w.y>TOPQ?(above<0.?0.:textureLod(b,vec3(uv.x,w.y-TOPQ+1.-TOPQ,above),0.).a):textureLod(b,w,0.).a);
    }
    open_=clamp(open_/3.,0.,1.);
  }
  k*=fade;o=vec4(scene(q,vec2(ang.x,ang.y+slide),ang,open_,textureLod(a,q,0.).a)*k,k);
}
`;
/* THE CLIMB AND THE CONTOURS: the same painting laid over the real land. Every spot looks itself up where it stood when it was painted: in the painting from the
   hill if it could be seen from there, else in the second one, painted from higher up, which holds only what the hill cannot see */
const LANDV = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D mesh,rings,seen;
uniform int c0;uniform vec3 lean;uniform vec4 cam;uniform vec2 box,eyes;uniform float eye;
out vec2 at0,at1,ang;out float see,hh,km;const float PI=3.14159265;const int COLS=3072;
void main(){
  int k=c0+gl_VertexID/2,j=gl_InstanceID+(gl_VertexID&1),i=((k%COLS)+COLS)%COLS;
  vec4 R=texelFetch(rings,ivec2(j,0),0);vec2 m=floor(texelFetch(mesh,ivec2(i,j),0).rg*255.+.5);
  float az=float(k)/float(COLS)*2.*PI,h=R.g+(m.x*256.+m.y)*R.b,d=R.r*(lean.x+lean.y*cos(2.*az)+lean.z*cos(az)),z=h-d*d*6.828e-8,f=max(d,1.);
  at0=vec2(az,atan(z-eyes.x,f));at1=vec2(az,atan(z-eyes.y,f));ang=vec2(az,atan(z-eye,f));see=texelFetch(seen,ivec2(i,j),0).r-.5;hh=h;km=d*.001;
  gl_Position=vec4((ang-cam.xy)*cam.z/box*2.,d/155000.*2.-1.,1.);
}
`;
const LAND = HEAD + SCENE + `uniform highp usampler2D book;uniform vec2 grid;uniform float lines,rise;in vec2 at0,at1;in float see,hh,km;
/* which drawer holds this spot: book has one entry for every piece of the middle level: drawer + 1, and how much rougher the copy in it is */
vec3 page(vec2 t,int up_){
  vec2 p=vec2(mod(t.x,6.2831853),t.y-grid.y)*grid.x;ivec2 c=ivec2(clamp(floor(p),vec2(0),vec2(19,7)));uvec4 e=texelFetch(book,c+ivec2(0,up_*8),0);
  if(e.r==0u)return vec3(0,0,-1);float g=exp2(float(e.g));vec2 u=fract(p/g);if(p.y<0.)u.y=0.;return vec3((u*512.+2.)/516.,float(e.r)-1.);
}
void main(){
  float hill=st(-.05,-.005,see)*st(-.66,-.60,at0.y);vec3 q0=page(at0,0),q1=page(at1,1);
  /* the stones at your feet are not part of the land: under them the second painting is asked */
  if(at0.y<-.38&&q0.z>=0.)hill*=st(.015,.04,abs(textureLod(d,q0,0.).b-.36));
  if(q1.z<0.)hill=1.;if(q0.z<0.)hill=0.;vec3 X=vec3(0);
  if(hill<=0.&&q1.z<0.)discard;
  /* the ridge lines move over from the lower painting to the higher one, as other edges come to stand against the land behind */
  float i0=q0.z<0.?0.:textureLod(a,q0,0.).a*st(-.12,-.05,see),i1=q1.z<0.?i0:textureLod(a,q1,0.).a,ink=mix(i0,i1,rise);
  if(hill>.001)X=scene(q0,at0,ang,0.,ink)*hill;if(hill<.999)X+=scene(q1,at1,ang,0.,ink)*(1.-hill);
  if(lines>0.){
    /* a height line every 100 m, a stronger one every 500, in the brown ink of the ridges; they thin out where they would crowd */
    float w=max(fwidth(hh),1e-3),t1=abs(fract(hh/100.-.5)-.5)*100./w,t5=abs(fract(hh/500.-.5)-.5)*500./w;
    float l1=st(1.6,.5,t1)*st(100./3.,100./9.,w)*.5,l5=st(2.,.8,t5)*st(500./3.,500./9.,w)*.62;X=mix(X,vec3(.27,.20,.20),max(l1,l5)*lines*(1.-.6*st(8.,40.,km)));
  }
  o=vec4(X,1.)*fade;
}
`;
/* filing a finished piece: colours over the edge of the land are filled in from the nearest paint. fine: the two sharp sheets, else the two half as fine */
const FILE = HEAD + `uniform sampler2D a,b,c,d;uniform float fine;layout(location=0) out vec4 x;layout(location=1) out vec4 y;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);vec4 A=vec4(0),B=A,C=A,D=A;float own=0.;
  if(fine>.5)own=texelFetch(d,p,0).a;
  for(int r=0;r<4&&D.a<.02;r++)for(int j=-r;j<=r;j++)for(int i=-r;i<=r;i++){
    if(max(abs(i),abs(j))<r)continue;ivec2 q=(fine>.5?p:p*2)+ivec2(i,j)*(r>1?r:1);q=clamp(q,ivec2(0),ivec2(515));
    int n=fine>.5?1:2;for(int v=0;v<n;v++)for(int u=0;u<n;u++){ivec2 s=min(q+ivec2(u,v),ivec2(515));A+=texelFetch(a,s,0);B+=texelFetch(b,s,0);C+=texelFetch(c,s,0);D+=texelFetch(d,s,0);}
  }
  float k=max(D.a,1e-3);A/=k;B/=k;C/=k;D/=k;
  if(fine>.5){x=vec4(A.rgb,D.b);y=vec4(B.rgb,own);}else{x=vec4(C.xy,A.a,B.a);y=vec4(D.xy,C.a,C.b);}
}
`;
/* the same from a ready-made picture of 2064 x 1032 (tools/paint/pack.py) */
const UNPACK = HEAD + `uniform sampler2D pic;uniform float fine;layout(location=0) out vec4 x;layout(location=1) out vec4 y;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
#define P(i,j) texelFetch(pic,p+ivec2(i,j),0)
  if(fine>.5){x=vec4(P(0,0).rgb,P(1548,0).g);y=vec4(P(516,0).rgb,P(0,516).g);}
  else{x=vec4(P(516,516).g,P(774,516).g,P(516,774).g,P(774,774).g);y=vec4(P(1032,516).g,P(1290,516).g,P(1032,774).g,textureLod(pic,(vec2(p)*2.+vec2(1033.,1.))/vec2(2064.,1032.),0.).g);}
}
`;
const AIR = HEAD + `uniform sampler2D s0,s1,hills;uniform vec4 b0;uniform float bare;
` + LIGHT + `float band(float y,float a,float b){
  float m=clamp(1.25-abs(y-(a+b)*.5)/((b-a)*.5),0.,1.);return m*m*(3.-2.*m);
}
void main(){
  vec2 v=vec2(mod(ang.x+.72,6.2831853)-.72,-ang.y)*PX,u=vec2(ang.x/6.2831853,(ang.y-b0.x)/(b0.y-b0.x));
  float dx=v.x-sunp.x;dx-=6.2831853*PX*round(dx/(6.2831853*PX));float ds=length(vec2(dx,v.y-sunp.y)),n3=n(wash,2,v+77.,48.),tone=1.;
  vec3 C;
  if(mode>1.){
    vec4 a=texture(s0,u);a.xyz+=n(wash,2,v,30.)*.05+n(wash,2,v,9.)*.028;C=mix(mix(top,bot,st(.05,1.,clamp((v.y+2100.)/1500.+a.w,0.,1.)))*tint,
        vec3(.965,.925,.86),.45);
    float was=0.;
    for(int i=0;i<3;i++){
      float x=a[i],in_=st(-.02,.05,x)*(1.-was);C*=mix(vec3(1.),i==1?w2:w1,in_*(.30+.45*st(0.,1.1,x))*(i==2?.5:1.));
      C*=1.-in_*exp(-max(x,0.)*26.)*.075;was=min(1.,was+in_*(i==0?.85:.55));
    }
    C*=tint;
  }
  else{
    /* brushed sky: long flat strokes pull the washes sideways */
    float s1_=n(wash,2,v*vec2(.20,1.)+vec2(31.,7.),26.),s2_=n(wash,1,v*vec2(.16,1.),64.);
    v+=vec2(26.*s2_,30.*s1_+34.*s2_);u=vec2(v.x/(6.2831853*PX),(-v.y/PX-b0.x)/(b0.y-b0.x));
    tone=1.+.022*s1_+.02*s2_;vec4 b=texture(s1,u);float y=max((1736.+v.y)/640.+b.y,.02),d=ds*.95+b.z;
    vec3 k=sk[0]*(st(60.,520.,d)*st(1450.,420.,d)*.62*K(${hx('#ecbd96')})+st(480.,1150.,d)*(.9+b.w)*.62*K(${hx('#8b9ab4')}));
    k+=sk[1]*(band(y,-.4,.80)*.62*K(${hx('#8fa6bd')})+band(y,.72,1.9)*.46*K(${hx('#edc9a8')}));
    k+=sk[2]*(band(y,-.7,1.25)*.66*K(${hx('#7f9cb8')})+band(y,.55,2.3)*.62*K(${hx('#8fa9bf')}));
    k+=sk[3]*(band(y,-.35,.62)*.56*K(${hx('#e6c6a6')})+band(y,.42,2.3)*.66*K(${hx('#929fb8')}));
    k+=sk[4]*(band(y,-.3,.5)*.66*K(${hx('#8c9dba')})+band(y,.30,.98)*.62*K(${hx('#e6bd9f')})+band(y,.86,2.2)*.52*K(${hx('#98a6be')}));
    C=${hx('#f8eee0')}*exp(-k*b.x)*tint*tone;
  }
  float halo=pow(max(0.,1.-ds/330.),2.)*.62+pow(max(0.,1.-ds/980.),3.)*.30;
  C=glow(C,vec3(1.,.875,.60),halo*(.35+.65*up)*warm);C=glow(C,vec3(1.,.95,.72),exp(-ds*ds/5200.)*up*warm*.8);
  C=glow(C,vec3(1.,.87,.68),beam(vec2(dx,v.y-sunp.y),ds,n(wash,1,v,200.))*ray*up*.12);
  C=mix(C,vec3(1.,.985,.925),st(34.,27.,ds+n3*1.2)*st(0.,.2,warm));
  /* land that is not painted yet stands in mist, a little lower than its true line, so no edge of it shows round the finished pieces */
  float under=texture(hills,vec2(ang.x/6.2831853,.5)).x-.03-ang.y;
  if(under>0.&&bare>.5)C=mix(C,mix(haze*vec3(.70,.74,.84),mist,st(0.,.34,under+.03*n3)),st(0.,.006,under));
  o=vec4(paper(clamp(C,0.,1.),v,n3),1.)*fade;
}
`;
// the ground in front (src/paint-ground.js), into one piece: the same four layers as DAB, premultiplied by how much of a dot is covered
const FOREV = `#version 300 es
precision highp float;in vec2 aAt;in float aMid,aKind,aSeed,aEdge;in vec3 aN;uniform vec4 cam;uniform vec2 dots;
out vec2 ang;flat out vec3 N;flat out float kind,seed;out float edge;
void main(){
  ang=aAt;N=aN;kind=aKind;seed=aSeed;edge=aEdge;float x=aAt.x-6.2831853*round((aMid-cam.x)/6.2831853)-cam.x;
  gl_Position=vec4(vec2(x,aAt.y-cam.y)*cam.z/dots*2.,0,1);
}`;
const FORE = HEAD + `uniform sampler2D hair,wash;uniform float z0,eyeH,cover,grassy,fresh;uniform vec2 day,face_;in vec2 ang;
flat in vec3 N;flat in float kind,seed;in float edge;
layout(location=0) out vec4 oa;layout(location=1) out vec4 ob;layout(location=2) out vec4 oc;layout(location=3) out vec4 od;
const float PX=${PX0.toFixed(3)};
float st(float a,float b,float x){
  float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);
}
float n(sampler2D t,int c,vec2 v,float k){
  v=mat2(.82,.57,-.57,.82)*v;return (textureLod(t,v/(k*8.),0.)[c]-.5)*8.;
}
/* long flat strokes: noise pulled along the brush */
float drag(vec2 v,vec2 d,float w,float l){
  vec2 q=vec2(dot(v,d)/l,dot(v,vec2(-d.y,d.x))/w);return (textureLod(wash,q/64.,0.).g-.5)*8.;
}
void main(){
  float cov=max(cover,0.);vec2 v=vec2(ang.x,-ang.y)*PX;float d=eyeH/tan(max(-ang.y,.05));vec2 g=d*vec2(sin(ang.x),cos(ang.x));
  float n1=n(wash,0,v,190.),n2=n(wash,1,v,60.),n3=n(wash,2,v+77.,16.),gb=n(wash,1,g*40.,26.),ink=0.,jag=.05;vec3 L,Z,M=N;
  if(kind>.5&&kind<2.5){
    /* dark, broken rock: flat strokes along each face, a paler worn top, a little ochre lichen */
    vec2 dir=normalize(vec2(N.y*.6+cos(seed*40.),.35+sin(seed*40.)*.6));float s1=drag(v+seed*900.,dir,7.,46.),s2=drag(v+seed*300.,dir,3.,30.);
    float t=st(-.8,.8,.6*s1+.4*n2+(seed-.5)*2.2),top=kind>1.5?1.:0.;
    L=mix(${hx('#7a727b')},${hx('#958a8c')},t);Z=mix(${hx('#6a6772')},${hx('#7b7880')},t);
    L=mix(L,${hx('#b0a4a0')},top*.6*st(-.6,.8,n2+.5*s2));Z=mix(Z,${hx('#8b8790')},top*.6*st(-.6,.8,n2+.5*s2));
    float moss=st(.5,1.6,n2+.35*s1+.35*grassy);L=mix(L,${hx('#a48b67')},moss*.45);Z=mix(Z,${hx('#645d62')},moss*.45);
    float snow=top*st(.70,.86,N.z)*st(.95,1.05,n1*.5+.30*s1+.37+cover*1.1);
    L=mix(L,mix(${hx('#8f8a82')},${hx('#b3aa9b')},t),grassy*.55*(1.-snow));Z=mix(Z,mix(${hx('#6f6d70')},${hx('#858182')},t),grassy*.65*(1.-snow));
      L=mix(L,${hx('#efe1d0')},snow);Z=mix(Z,${hx('#a2a8bb')},snow);
    ink=st(.07+.03*n2,.0,edge)*clamp(.34+.30*n2,.0,.6);M=normalize(vec3(N.xy*(kind>1.5?.5:.8),N.z+.30)+vec3(.05*s1,.05*n2,0.));
  }else if(kind>3.5){
    float t=st(.1,.9,seed);L=mix(mix(${hx('#87705f')},${hx('#b0977f')},t),${hx('#c9b39a')},edge*.5);Z=mix(${hx('#5a5063')},${hx('#857a80')},t*.7+edge*.3);
    L=mix(L,mix(mix(${hx('#8d8269')},${hx('#b5a98a')},t),${hx('#d0c6a9')},edge*.5),grassy*.7);
    L=mix(L,mix(mix(${hx('#7b8460')},${hx('#9fa67a')},t),${hx('#c3bf96')},edge*.5),fresh*st(.2,.6,fract(seed*7.)));Z=mix(Z,mix(${hx('#4f6066')},${hx('#72847c')},t),fresh*.7);
  }else{
    /* grit and trodden earth, old grass lying flat, thin snow in the hollows. Low contrast, or it would look like fur */
    float s1=drag(v,vec2(1.,.12),6.,54.),grass=st(.0,.9,n1*.7+.5*gb+.25*s1+1.3*grassy);
    L=mix(${hx('#8d8284')},${hx('#9b8f8c')},st(-.6,.6,s1+.6*n3));Z=mix(${hx('#50506a')},${hx('#5f6078')},st(-.6,.6,s1+.6*n3));
    L=mix(L,mix(${hx('#94785f')},${hx('#ad9470')},st(-.7,.7,s1+.4*n3)),grass*.8);Z=mix(Z,mix(${hx('#5c5263')},${hx('#6f6570')},st(-.7,.7,s1)),grass*.8);
    {
      vec3 turfL=mix(${hx('#8f9673')},${hx('#a9ab82')},st(-.7,.7,s1+.4*n3)),gz=mix(${hx('#56676c')},${hx('#677a78')},st(-.7,.7,s1));
        float turfK=grass*fresh*st(-.8,.6,n2+.5*gb);L=mix(L,turfL,turfK);Z=mix(Z,gz,turfK);
    }
    /* drifts: the wind lays snow in long soft waves, thin where it scours */
    float wave=drag(v*vec2(1.,1.6),vec2(1.,.16),34.,210.),snow=st(1.0,mix(1.12,1.3,cov),-n1*.95+.16*s1+cover*3.1+wave*.35*cov)*mix(.85,.97,cov)*mix(st(2.,3.,d),1.,cov);{
      vec3 sl=mix(${hx('#ecdccb')},mix(${hx('#d9cdcb')},${hx('#f2e5d5')},st(-.7,.6,wave+.25*s1)),cov),sz=mix(${hx('#95a1bc')},mix(${hx('#8a98b6')},${hx('#a6b1c8')},st(-.7,.6,wave+.25*s1)),cov);
      L=mix(L,sl*(1.+.02*n3),snow);Z=mix(Z,sz*(1.+.03*n2),snow);
    }
    if(kind>2.5){
      if(edge<.28+.10*n2+.12*s1)discard;L=mix(L,${hx('#6b6370')},.65);Z=mix(Z,${hx('#4b4c64')},.65);
    }
    M=normalize(vec3(.02*n2,.03*s1,1.)+vec3(.05*wave*cov,.05*wave*cov,0.));jag=.012;/* flat ground takes a low sun evenly, or it breaks into spots */
  }
  oa=vec4(clamp(L,0.,1.),1.);ob=vec4(clamp(Z,0.,1.),1.);oc=vec4(M.xy*.5+.5,clamp(.5+jag*n2/1.4,0.,1.),1.);od=vec4(day,ink/1.6,1.);
}`;
// when the sun reaches and leaves every spot on the day all places are painted for, in hours of sun time: the first and the last time nothing stands in its way
const WHEN = HEAD + `uniform sampler2D nH,fH;uniform vec2 fo;uniform float cellN,grid,wide;uniform vec3 globe;uniform vec2 dec;out vec4 o;
float T1(sampler2D t,ivec2 i,float k){vec2 b=floor(texelFetch(t,i,0).rg*255.+.5);return (b.x*256.+b.y)*k;}
float bi(sampler2D t,vec2 u,float k){u-=.5;ivec2 i=ivec2(floor(u));vec2 f=fract(u);return mix(mix(T1(t,i,k),T1(t,i+ivec2(1,0),k),f.x),mix(T1(t,i+ivec2(0,1),k),T1(t,i+1,k),f.x),f.y);}
bool lit(vec2 u,float h,float hour){
  float H=(hour-12.)*.26179939,sa=globe.y*dec.y+globe.x*dec.x*cos(H),ta=sa/sqrt(max(1e-4,1.-sa*sa));if(sa<.004)return false;
  vec2 to=normalize(vec2(-sin(H)*dec.x,-(dec.y*globe.x-dec.x*globe.y*cos(H))));
  for(float d=3.,i=0.;i<90.;i++){
    vec2 q=u+to*d;float m=d*cellN,line=h+ta*m+m*m*6.8e-8,z;bool near=min(q.x,q.y)>1.&&max(q.x,q.y)<${NB - 2}.;vec2 f=(q+fo)/8.;
    if(line>8900.)return true;if(!near&&(min(f.x,f.y)<1.||max(f.x,f.y)>${FB - 2}.))return true;
    z=near?(d<40.?bi(nH,q,.5):T1(nH,ivec2(q),.5)):d<300.?bi(fH,f,1.):T1(fH,ivec2(f),1.);if(z>line)return false;d+=1.6+d*.05;
  }
  return true;
}
void main(){
  vec2 u=gl_FragCoord.xy*grid-(wide>.5?fo:vec2(0));vec2 f=(u+fo)/8.;float h=(min(u.x,u.y)>1.&&max(u.x,u.y)<${NB - 2}.?bi(nH,u,.5):bi(fH,clamp(f,vec2(1),vec2(${FB - 2}.)),1.))+8.,on=12.4,off=11.6;
  for(float t=5.95;t<12.4;t+=.4)if(lit(u,h,t)){on=t;break;}
  if(on<12.4){
    for(float k=.2;k>.02;k*=.5)if(lit(u,h,on-k))on-=k;
    off=on;for(float t=18.05;t>on;t-=.4)if(lit(u,h,t)){off=t;break;}
    for(float k=.2;k>.02;k*=.5)if(lit(u,h,off+k))off+=k;
  }
  o=vec4((on-5.8)/6.8,(off-11.4)/6.8,0,1);
}
`;
return { WHEN, FOREV, FORE, FULL, MESHV, SPOT, GAP0, GAP, HAZE, LEAN, PAINT, DAB, SKY, LIGHTV, TILE, AIR, LANDV, LAND, FILE, UNPACK };
};
