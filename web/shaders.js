// All drawing is WebGL2, no libraries. Coordinates in JS are CSS-like device pixels with y pointing down.
const H = `#version 300 es
precision highp float;
`
export const FULL = H + `out vec2 v;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);v=p;gl_Position=vec4(p*2.-1.,0,1);}`

// New York across the water. The light follows the hour.
export const SKY =
  H +
  `in vec2 v;out vec4 o;uniform vec2 uRes;uniform float uT,uH,uEl;uniform vec2 uPar;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+17.;a*=.5;}return s;}
float day,gold,nite;vec3 hor,zen,sunc;
void pal(){day=smoothstep(-.02,.6,uEl);gold=exp(-pow((uEl-.03)/.26,2.));nite=smoothstep(-.08,-.75,uEl);
 zen=mix(mix(vec3(.04,.075,.22),vec3(.035,.13,.36),day),vec3(.006,.013,.04),nite);
 hor=mix(mix(vec3(.42,.25,.32),vec3(.36,.52,.68),day),vec3(1.25,.46,.2),gold*.8);hor=mix(hor,vec3(.055,.05,.095),nite);
 sunc=mix(vec3(1.5,.5,.16),vec3(1.25,.92,.62),day);}
vec3 sky(vec2 p){float y=max(p.y,0.);vec3 c=mix(hor,zen,pow(clamp(y*1.7,0.,1.),.7));
 c+=nite*vec3(.30,.15,.09)*exp(-y*6.5)*.55;
 vec2 s=vec2(mix(-.85,.85,(uH-7.3)/9.27),uEl*.5+.03);float d=length(p-s);
 c+=sunc*(exp(-d*mix(3.4,6.5,day))*mix(.45,.3,day)*(1.-nite)+exp(-d*d*900.)*mix(5.,0.,smoothstep(.1,.5,day))*smoothstep(-.12,.02,uEl));
 vec2 q=vec2(p.x*1.3+uT*.004,y*3.2+.2*p.x);float n=fbm(q*1.7+fbm(q*1.1+uT*.006)*.9);float cl=smoothstep(.44,.8,n)*smoothstep(.02,.22,y);
 vec3 cc=mix(hor*.55+zen*.6,sunc*.8,clamp(exp(-d*1.9)*(1.-nite)+day*.2,0.,1.)*.85)*(.45+.95*n);cc=mix(cc,vec3(.06,.052,.075),nite*.85);
 c=mix(c,cc,cl*.72);
  return c;}
float litp(){float h=uH;float e=smoothstep(15.6,18.2,h)*(1.-smoothstep(22.6,25.,h)*.72);float m=(1.-smoothstep(0.,2.2,h))*.35+.13;m+=smoothstep(4.8,6.6,h)*.2;m*=1.-smoothstep(7.,8.6,h);return clamp(max(e*.21,m*step(h,9.)*.7),.012,1.);}
vec3 face(vec2 p,float id,float k,float w,float f,float hz){float r=h1(id*3.1+k),day2=day+gold*.45;
 float sl=smoothstep(.45,.62,f+.16*(r-.5));vec3 sh=mix(vec3(.011,.015,.028),vec3(.035,.07,.13)*(.7+.6*r),day2);vec3 b=mix(sh,mix(vec3(.5,.33,.2),vec3(.36,.29,.25),r)*(.55+.6*r),sl*day2*(1.-hz*.5));b+=gold*vec3(.42,.12,.03)*sl*(1.-nite);
 vec2 g=vec2(w/(5.+floor(r*4.)),.0088);vec2 c=floor(p/g),q=fract(p/g);float a=step(.22,q.x)*step(.34,q.y);
 float hh=h2(c+k*17.3),L=litp()+.3*step(.93,h1(c.y*1.3+id*7.7));float on=step(1.-L,hh);
 vec3 wc=mix(vec3(1.,.58,.24),vec3(.5,.62,.86),step(.84,h2(c+3.7)));
 b=mix(b,b*.55,a*day2*.8);b+=a*step(.985,h2(c+5.3))*sunc*1.6*day2*sl;b+=a*on*wc*(.16+3.*pow(h2(c+9.1),4.))*(k>2.5?.5:1.)*(1.-day*.97)*(1.-hz*.7);
 return b;}
vec3 city(vec2 p){vec3 c=sky(p);if(p.y>.62||p.y<0.)return c;
 float env=.32+.9*exp(-pow((p.x+.34)/.3,2.))+.72*exp(-pow((p.x-.5)/.24,2.));
 for(int i=0;i<4;i++){float k=float(i);float w=mix(.052,.082,h1(k*3.))*mix(.62,1.2,k/3.);float x=p.x/w+k*37.7,id=floor(x),f=fract(x);
  float r=h1(id+k*11.),r2=h1(id*1.7+k*5.3+3.),r3=h1(id*2.3+9.+k);
  float Ht=(mix(.12,.035,k/3.)+mix(.2,.11,k/3.)*pow(r,1.6))*env*mix(1.1,.72,k/3.);
  float a=.03+.1*r2,b=.24+.1*r3;float top=(f>b&&f<1.-b)?Ht:((f>a&&f<1.-a*.6)?Ht*(.66+.24*r2):Ht*.42);
  if(r>.84&&abs(f-.5)<.022)top=Ht*1.22;
  float hz=mix(.74,.05,k/3.);
  if(i==2){ // landmarks
   float dx=abs(p.x+.36),e=0.;e=dx<.05?.13:e;e=dx<.034?.23:e;e=dx<.026?.325:e;e=dx<.015?.352:e;e=dx<.006?.385:e;e=dx<.0022?.45:e;
   if(p.y<e){vec3 q=face(p+.013,3.,5.,.05,.5+.5*sign(p.x+.36)*dx/.03,.2);q+=nite*smoothstep(.3,.36,p.y)*vec3(1.15,1.1,1.)*.75+(1.-day)*smoothstep(.43,.45,p.y)*vec3(3.,.3,.2)*(.6+.4*sin(uT*1.6));c=mix(q,hor,.16);continue;}
   float wx=abs(p.x-.52),ww=.031-.034*p.y;if((p.y<.375&&wx<ww)||(wx<.0018&&p.y<.47)){vec3 q=face(p,8.,6.,.044,.5+.5*(p.x-.52)/ww,.2);q+=day*vec3(.1,.15,.2);q+=(1.-day)*smoothstep(.45,.47,p.y)*vec3(3.4,.4,.3)*(.6+.4*sin(uT*1.6+2.));c=mix(q,hor,.16);continue;}
   float px2=abs(p.x+.12);if(p.y<.35&&px2<.0095){c=mix(face(p,21.,7.,.02,.5,.2),hor,.2);continue;}
   float cx=abs(p.x+.215);if((p.y<.235&&cx<.021)||(p.y>=.235&&p.y<.33&&cx<.021*pow(max(0.,1.-(p.y-.235)/.1),1.5))||(cx<.0016&&p.y<.375)){vec3 q=face(p,31.,8.,.042,.5,.2);q+=nite*smoothstep(.24,.3,p.y)*vec3(1.1,.85,.5)*.8;c=mix(q,hor,.18);continue;}
  }
  if(p.y<top)c=mix(face(p,id,k,w,f,hz),mix(hor,zen,.22),hz*(.92-.5*nite));
 }
 c=mix(c,hor*.8,exp(-p.y*24.)*.26*(1.-nite*.5));return c;}
void main(){pal();float as=uRes.x/uRes.y;vec2 p=vec2((v.x-.5)*max(as,1.05)+uPar.x*.012,(v.y-.27)*1.02+uPar.y*.008);vec3 c;
 if(p.y>=0.)c=city(p);else{float d=-p.y;float n=vn(vec2(p.x*26.,d*210.-uT*.7))-.5,m=vn(vec2(p.x*7.+uT*.05,d*70.+uT*.35))-.5;
  vec2 q=vec2(p.x+(n*.014+m*.022)*(.25+d*7.),d*(1.05+m*.5)+n*.02);c=city(vec2(q.x,max(q.y,.001)))*mix(.62,.3,clamp(d*3.4,0.,1.))+zen*.12;c+=sunc*(gold*.05+day*.035)*pow(max(n+.5,0.),6.);}
 o=vec4(c,1);}`

// Shallow depth of field turns the windows into soft discs, then the picture is graded dark enough to read on.
export const LENS =
  H +
  `in vec2 v;out vec4 o;uniform sampler2D uA;uniform vec2 uRes;uniform float uR,uDim;
void main(){vec3 s=vec3(0);float w=0.;for(int i=0;i<80;i++){float f=float(i)+.5,r=sqrt(f/80.)*uR,a=f*2.399963;vec3 c=texture(uA,v+vec2(cos(a),sin(a))*r/uRes).rgb;float l=dot(c,vec3(.3,.6,.1)),k=1.+l*l*1.6;s+=c*k;w+=k;}
 vec3 c=s/w;c=1.-exp(-c*1.6);c=pow(c,vec3(1./2.2));float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,1.25);c=mix(c,c*c*(3.-2.*c),.55);
 vec2 q=(v-vec2(.5,.52))*vec2(1.,.9);c*=uDim*(1.-dot(q,q)*.42);c=c*(1.-.1*c)+vec3(.004,.006,.012);o=vec4(c,1);}`

export const COPY = H + `in vec2 v;out vec4 o;uniform sampler2D uA;void main(){o=vec4(texture(uA,v).rgb,1);}`
export const FINAL =
  H +
  `in vec2 v;out vec4 o;uniform sampler2D uA;uniform float uT;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec3 c=texture(uA,v).rgb;c+=(h(gl_FragCoord.xy*.37+fract(uT)*9.)-.5)*.014;o=vec4(c,1);}`
export const DOWN =
  H +
  `in vec2 v;out vec4 o;uniform sampler2D uA;uniform vec2 uPx;void main(){vec3 c=vec3(0);for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2)c+=texture(uA,v+vec2(x,y)*uPx).rgb;o=vec4(c*.25,1);}`
export const GAUSS =
  H +
  `in vec2 v;out vec4 o;uniform sampler2D uA;uniform vec2 uPx;void main(){vec3 c=texture(uA,v).rgb*.0997;float w[6]=float[](.187,.1448,.0932,.0498,.0221,.0081);for(int i=0;i<6;i++){vec2 d=uPx*(float(i)*2.+1.5);c+=(texture(uA,v+d).rgb+texture(uA,v-d).rgb)*w[i]*.8914;}o=vec4(c,1);}`

const PX = `uniform vec2 uRes;vec4 clip(vec2 p){return vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0,1);}
`
// A pane of liquid glass: frosted in the middle, a clear bent lens at the edge, a lit rim.
export const PANE_V =
  H +
  PX +
  `uniform vec4 uRect;uniform float uM;out vec2 p;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;p=c*(uRect.zw*.5+uM);gl_Position=clip(uRect.xy+uRect.zw*.5+p);}`
export const PANE =
  H +
  `in vec2 p;out vec4 o;uniform vec2 uRes;uniform vec4 uRect;uniform float uRad,uTint,uBez,uA,uD,uFrost;uniform vec3 uTone;uniform sampler2D uS,uB;
float sd(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}
vec2 uv(vec2 q){return vec2(q.x/uRes.x,1.-q.y/uRes.y);}
void main(){vec2 b=uRect.zw*.5,c=uRect.xy+b;float d=sd(p,b,uRad);
 float sh=exp(-pow(max(sd(p-vec2(0,9.*uD),b,uRad),0.)/(17.*uD),2.))*.3+exp(-max(d,0.)/(2.5*uD))*.16;
 float cov=smoothstep(.75,-.75,d);if(cov<=0.){o=vec4(0,0,0,sh*uA);return;}
 vec2 n=normalize(vec2(sd(p+vec2(1,0),b,uRad)-sd(p-vec2(1,0),b,uRad),sd(p+vec2(0,1),b,uRad)-sd(p-vec2(0,1),b,uRad))+1e-5);
 float t=clamp(1.+d/uBez,0.,1.),k=(1.-sqrt(max(1.-t*t,0.)))*uBez*1.9;vec2 q=c+p;
 vec3 lens=vec3(texture(uS,uv(q-n*k)).r,texture(uS,uv(q-n*k*1.07)).g,texture(uS,uv(q-n*k*1.15)).b);
 vec3 fr=texture(uB,uv(q-n*k*.6)).rgb;vec3 col=mix(fr,lens,smoothstep(.12,.85,t)*(1.-uFrost*.6));
 float g=dot(col,vec3(.3,.59,.11));col=mix(vec3(g),col,1.35);
 col=mix(col*1.06,uTone,uTint*(1.-.42*smoothstep(.2,1.,t)));
 col+=.03*(1.-(p.y/b.y*.5+.5));col*=1.-.2*t*t;
 float li=abs(dot(n,normalize(vec2(-.5,-.86)))),rim=smoothstep(-2.1*uD,-.7*uD,d)*(.13+.62*pow(li,5.)+.12*max(-n.y,0.));
 col+=rim*(.75+.6*fr)+pow(t,5.)*.07;
 float a=cov*uA;o=vec4(col*a,a+(1.-cov)*sh*uA);}`

// The agents. Each one is a small ray-marched glass solid with a face.
export const ORB_V =
  H +
  PX +
  `layout(location=0)in vec4 a0;layout(location=1)in vec4 a1;layout(location=2)in vec4 a2;layout(location=3)in vec4 a3;
out vec2 u;flat out vec4 A,C,G,X;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float E=a3.x>0.||a2.w>.01||a3.z>0.?2.1:1.25;u=c*E;A=a0;C=a1;G=a2;X=a3;gl_Position=clip(a0.xy+vec2(u.x,-u.y)*a0.z);}`
export const ORB =
  H +
  `in vec2 u;flat in vec4 A,C,G,X;out vec4 o;uniform vec2 uRes;uniform float uT,uD;uniform sampler2D uS;
vec2 uv(vec2 q){return vec2(q.x/uRes.x,1.-q.y/uRes.y);}
float rc(vec3 p,float r1,float r2,float h){float b=(r1-r2)/h,a=sqrt(1.-b*b);vec2 q=vec2(length(p.xz),p.y);float k=dot(q,vec2(-b,a));if(k<0.)return length(q)-r1;if(k>a*h)return length(q-vec2(0,h))-r2;return dot(q,vec2(a,b))-r1;}
float bx(vec3 p,vec3 b,float r){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float sdf(vec3 p){int s=int(A.w+.5);
 if(s==1)return bx(p,vec3(.5,.5,.36),.29);
 if(s==2){p.xy=mat2(.7071,.7071,-.7071,.7071)*p.xy;return bx(p,vec3(.42,.42,.24),.26);}
 if(s==3){vec2 q=p.xy+vec2(0,.12);const float k=1.7320508;q.x=abs(q.x)-.56;q.y+=.56/k;if(q.x+k*q.y>0.)q=vec2(q.x-k*q.y,-k*q.x-q.y)/2.;q.x-=clamp(q.x,-1.12,0.);float d=-length(q)*sign(q.y);vec2 w=vec2(d,abs(p.z)-.17);return min(max(w.x,w.y),0.)+length(max(w,0.))-.3;}
 if(s==4)return rc(p+vec3(0,.24,0),.68,.09,.98);
 if(s==5){float a=atan(p.y,p.x);float L=.84+.085*cos(6.*a);return(length(vec3(p.xy/L,p.z/.7))-1.)*.56;}
 return length(p)-.92;}
void main(){float r=length(u),aL=C.a,run=G.w;vec4 res=vec4(0);
 vec3 col=vec3(0);float al=0.;
 if(r<1.28){float cy=cos(G.x),sy=sin(G.x),cp=cos(G.y),sp=sin(G.y);mat3 R=mat3(cy,0,-sy,0,1,0,sy,0,cy)*mat3(1,0,0,0,cp,sp,0,-sp,cp);mat3 I=transpose(R);
  vec3 ro=I*vec3(u,1.5),rd=I*vec3(0,0,-1);float t=0.,m=9.,d;for(int i=0;i<30;i++){d=sdf(ro+rd*t);m=min(m,d);if(d<.004||t>3.)break;t+=d*.94;}
  float px=1.1/A.z;al=1.-smoothstep(0.,px,m-.004);
  if(al>0.){vec3 p=ro+rd*t;vec2 e=vec2(.012,-.012);vec3 nl=normalize(e.xyy*sdf(p+e.xyy)+e.yyx*sdf(p+e.yyx)+e.yxy*sdf(p+e.yxy)+e.xxx*sdf(p+e.xxx));vec3 N=R*nl;N.z=max(N.z,.0);
   vec3 K=C.rgb;float dark=1.-smoothstep(.05,.2,max(K.r,max(K.g,K.b)));
   vec3 rf=texture(uS,uv(A.xy+vec2(-N.x,N.y)*A.z*1.5)).rgb,re=texture(uS,uv(A.xy+vec2(N.x,-N.y)*A.z*3.2)).rgb;
   float fr=pow(1.-N.z,3.),lo=clamp(.5-.5*N.y,0.,1.);
   col=K*(.2+.95*pow(lo,1.7));col+=(K*K*1.2+K*.25)*pow(max(dot(N,normalize(vec3(.3,-.78,.42))),0.),4.);
   col+=rf*(K*1.05+.07)*.62;col*=.82+.3*N.z;
   col=mix(col,re*1.5+K*.35,fr*.62);col+=mix(K,vec3(1),.55)*fr*mix(.34,.5,dark);
   float sm=smoothstep(34.,9.,A.z/uD),op=G.z;vec2 E=p.xy-vec2(0,A.w>3.5&&A.w<4.5?-.2:A.w>2.5&&A.w<3.5?-.14:.02);E.x=abs(E.x)-mix(.19,.25,sm);float eh=mix(.17,.23,sm)*op,ew=mix(.068,.1,sm);
   float ed=length(vec2(E.x,max(abs(E.y)-eh,0.)))-mix(ew*.62,ew,smoothstep(.0,.4,op));float em=smoothstep(px*.9,-px*.9,ed)*step(0.,p.z);float hl=smoothstep(.28,.0,ed)*step(0.,p.z);float clr=mix(1.,smoothstep(.1,.36,ed),step(0.,p.z));col*=mix(.55,1.,mix(1.,smoothstep(-.02,.17,ed),step(0.,p.z)));
   vec3 rr=reflect(vec3(0,0,-1),N);vec2 q=rr.xy/(1.1+max(rr.z,-.6));q=mat2(.94,.34,-.34,.94)*(q-vec2(-.36,.47));vec2 b=abs(q)-vec2(.17,.075);float s=length(max(b,0.))+min(max(b.x,b.y),0.)-.05;
   col+=clr*smoothstep(.05,-.03,s)*vec3(.92,.96,1.)*mix(.86,.3,smoothstep(26.,10.,A.z/uD))*(A.w>4.5?.4:A.w>3.5?smoothstep(.3,-.05,p.y):1.);
   vec2 q2=rr.xy/(1.1+max(rr.z,-.6))-vec2(.5,-.5);col+=clr*smoothstep(.16,.0,length(q2*vec2(1,1.5)))*.3*(K+.35);
   col+=K*run*(.42+.12*sin(uT*3.+X.y*9.));
   col=mix(col,vec3(1),em*mix(.62,.98,smoothstep(.05,.5,op)));col+=hl*run*.16;
   float off=X.w;float g=dot(col,vec3(.3,.59,.11));col=mix(col,vec3(g)*.72,off*.72);}
 }
 float ring=0.;vec3 rcol=vec3(1);
 if(X.x>0.){float a=atan(u.y,u.x),pw=1.15*uD/A.z;float g=smoothstep(.5,.44,abs(fract(a/6.28318*3.+uT*.012)-.5)*1.12);ring=smoothstep(pw*1.5,pw*.4,abs(r-1.5))*g*.85+smoothstep(pw*1.4,0.,abs(r-1.33))*.28;ring+=run*smoothstep(pw*1.6,pw*.4,abs(r-1.7))*smoothstep(.0,.25,fract(a/6.28318+uT*.22)-.7)*.9;ring*=X.x;}
 if(X.z>0.){float pw=1.4*uD/A.z;float q=smoothstep(pw*1.6,pw*.5,abs(r-1.3));if(q>ring){ring=q;rcol=X.z>1.5?vec3(1.,.32,.3):vec3(1.,.72,.25);}}
 float glow=run*(1.-al)*exp(-max(r-.8,0.)*3.6)*.62*smoothstep(2.1,1.5,r);
 vec4 f=vec4(col*al,al);f+=(1.-f.a)*vec4(rcol*ring,ring);f+=vec4(C.rgb*1.3*glow,glow*.25)*(1.-f.a);
 float sh=(1.-f.a)*.3*exp(-pow(max(length(u+vec2(0,.2))-.72,0.)*4.2,2.))*step(r,1.24)*smoothstep(1.24,1.,r);f.a+=sh;
 o=f*aL;}`

export const WIRE_V =
  H +
  PX +
  `layout(location=0)in vec4 a;layout(location=1)in vec4 c;layout(location=2)in vec4 e;out vec4 C;out vec4 E;void main(){C=c;E=vec4(a.zw,e.xy);gl_Position=clip(a.xy);}`
export const WIRE =
  H +
  `in vec4 C,E;out vec4 o;uniform float uT;void main(){float hw=E.w,d=abs(E.x)*(hw+1.5);float a=smoothstep(hw+.9,hw-.5,d);float p=E.z;float f=fract(E.y-uT*.55+floor(abs(p)*7.)*.13);float pu=p>0.?smoothstep(.72,1.,f)*smoothstep(1.,.985,f):0.;float A=clamp(C.a+pu*.95,0.,1.)*a;o=vec4(mix(C.rgb,vec3(1),pu*.75)*A,A*(1.-pu*.4));}`

export const WORD_V =
  H + PX + `uniform vec4 uRect;out vec2 v;void main(){v=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=clip(uRect.xy+(v-.5)*uRect.zw);}`
export const WORD =
  H +
  `in vec2 v;out vec4 o;uniform sampler2D uA,uS;uniform vec2 uRes,uTs;uniform float uAl;
void main(){float a=texture(uA,v).a;if(a<.004)discard;vec2 e=3.5/uTs;vec2 g=vec2(textureLod(uA,v+vec2(e.x,0),2.).a-textureLod(uA,v-vec2(e.x,0),2.).a,textureLod(uA,v+vec2(0,e.y),2.).a-textureLod(uA,v-vec2(0,e.y),2.).a);
 vec2 s=gl_FragCoord.xy/uRes;vec3 b=texture(uS,s+vec2(g.x,-g.y)*.035).rgb;vec3 c=b*1.25+.13+(1.-v.y)*.07;c+=max(dot(g,vec2(.5,.86)),0.)*.55+max(-dot(g,vec2(.5,.86)),0.)*.12;float k=a*uAl;o=vec4(c*k,k);}`

// Memory: one dot is one note.
// uDeep 0 is the flat disc on a big screen. uDeep 1 is the phone's real 3D space: a pivot (uP), a camera that flies in
// (uCam) and dots that face away from you turn dim. uSide draws only what is behind (-1) or in front of (1) the Chief.
export const DOTS_V =
  H +
  PX +
  `layout(location=0)in vec4 a;layout(location=1)in vec4 c;layout(location=2)in float m;layout(location=3)in vec3 nr;uniform vec2 uC;uniform vec3 uP;uniform float uScale,uTilt,uSpin,uT,uFocus,uIn,uD,uHov,uDeep,uCam,uSide,uMid;out vec4 C;
void main(){float g=c.a;float d=.5+.5*sin(uT*.8+a.w*6.283+a.x*2.);float cs=cos(uSpin),sn=sin(uSpin),ct=cos(uTilt),st=sin(uTilt);mat2 M=mat2(cs,sn,-sn,cs);float grow=smoothstep(a.w*.55,a.w*.55+.45,uIn);
 float hot=(uFocus<-.5&&uHov<-.5)?0.:((abs(g-uFocus)<.5||abs(g-uHov)<.5)?1.:-1.);
 if(uDeep>.5){vec3 q=a.xyz*mix(.2,1.,grow)-uP;q.xy=M*q.xy;vec3 w=vec3(q.x,q.y*ct-q.z*st,q.y*st+q.z*ct),n=vec3(M*nr.xy,nr.z);n=vec3(n.x,n.y*ct-n.z*st,n.y*st+n.z*ct);
  float gap=uCam-w.z,s=uCam/max(gap,.02*uCam);if(gap<.06*uCam||uSide*(w.z-uMid)<0.){gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=0.;C=vec4(0);return;}
  float face=smoothstep(-.25,.45,dot(n,normalize(vec3(0,0,uCam)-w))),z=3.6/uCam;
  gl_Position=clip(uC+w.xy*uScale*s);gl_PointSize=uD*(dot(nr,nr)>0.&&length(a.xy)>.75&&abs(a.z)<.11?1.75:2.45+.3*d)*pow(z,.72)*s*(m>1.5?1.9:m>.5?1.4:1.);
  float al=mix(.17,1.,face)*clamp(.95+(s-1.)*2.2,.3,1.25)*smoothstep(.06,.3,gap/uCam)*(.74+.26*d);if(hot<0.)al*=w.z>0.?.07:.2;if(m>1.5)al=1.;
  C=vec4(mix(c.rgb,vec3(1),m>.5?.75:0.),min(1.,al)*grow);return;}
 vec2 q=M*a.xy;q*=mix(.25,1.,grow);
 float z=a.z*(1.+.1*sin(uT*.6+a.x*5.))*grow;vec3 w=vec3(q.x,q.y*ct-z*st*1.4,q.y*st);float s=3.6/(3.6-w.z);
 gl_Position=clip(uC+w.xy*uScale*s);
 gl_PointSize=uD*(1.6+.5*d)*s*pow(uScale/uD/380.,.55)*(hot>0.?1.35:1.)*1.55*(m>1.5?2.7:m>.5?1.75:m<-.5?.8:1.);C=vec4(mix(c.rgb,vec3(1),m>.5?.65:0.),(m<-.5?.26:1.)*grow*(.66+.34*d)*mix(clamp(s*s*.75,.25,1.),1.,step(.5,m))*(hot<0.&&m<.5?.34:1.));}`
export const DOTS = H + `in vec4 C;out vec4 o;void main(){float r=length(gl_PointCoord-.5);float a=smoothstep(.5,.3,r)*C.a;o=vec4(C.rgb*a,a*.85);}`
