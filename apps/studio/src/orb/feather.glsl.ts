/**
 * The eye of a peacock feather. Six layers of fine barbs around one point;
 * colour depends on the distance from the heart, shifted a little per barb so
 * that the rings have fibrous edges like the real thing.
 *
 * R size, t time, level loudness 0..1, lean how far barbs bend, fold how far
 * they are drawn in, sat colour (0 = muted), tones the low, middle and high
 * part of the voice: low tones push the whole eye out of its round shape,
 * middle ones make waves around it, high ones stand the finest barbs up.
 */
export const fragment = /* glsl */ `precision highp float;uniform vec2 R;uniform float t,level,lean,fold,sat;uniform vec3 tones;
float h(float n){return fract(sin(n*127.1)*43758.5453);}
vec3 band(float r){vec3 a=vec3(.075,.055,.33),b=vec3(.19,.13,.60),c=vec3(.02,.56,.66),d=vec3(.13,.74,.73),e=vec3(.45,.24,.10),f=vec3(.74,.46,.20),k=vec3(.66,.70,.24),m=vec3(.10,.47,.33),n=vec3(.03,.36,.38);
vec3 x=mix(a,b,smoothstep(.0,.22,r));x=mix(x,c,smoothstep(.215,.25,r));x=mix(x,d,smoothstep(.27,.34,r));x=mix(x,e,smoothstep(.345,.38,r));x=mix(x,f,smoothstep(.40,.50,r));x=mix(x,k,smoothstep(.51,.56,r));x=mix(x,m,smoothstep(.57,.68,r));return mix(x,n,smoothstep(.72,.95,r));}
void main(){vec2 p=(gl_FragCoord.xy*2.-R)/min(R.x,R.y);p.y*=.96;float r=length(p),a=atan(p.x,p.y);
float form=tones.x*(.17*sin(a*2.+t*1.3)+.10*sin(a*3.-t*1.9))+tones.y*(.085*sin(a*5.+t*3.1)+.05*sin(a*8.-t*4.3));
r/=1.+form*smoothstep(.05,.5,r);r*=1.+.10*(1.-tones.x)*min(1.,tones.y+tones.z);
float notch=.075*exp(-pow((abs(a)-3.14159)*1.9,2.))*smoothstep(.55,.12,r)-.018*cos(a)*smoothstep(.6,.1,r);
float w=sin(r*16.-t*5.)*.022*level+sin(a*3.+t*.6)*.008+sin(a*5.-t*.4)*.006;
vec4 o=vec4(0.);
for(int i=0;i<6;i++){float fi=float(i);float N=190.+fi*53.;float tw=a+lean*(r-.2)*.9+(.16+.05*fi)*sin(r*2.6+t*.35+fi*2.)*r+fi*.37;
float s=tw/6.28318*N,id=mod(floor(s),N),f=abs(fract(s)-.5);float q=h(id+fi*91.);
float len=(.80+.17*q+.05*level*sin(t*7.+q*20.))*(1.-.24*fold)+.03*sin(t+q*6.28)+tones.z*.16*(q-.35)*sin(t*11.+q*40.);
float wd=mix(.5,.24,smoothstep(.3,.95,r));float ln=smoothstep(wd,wd*.35,f);
float al=ln*pow(smoothstep(len,len-.34,r),1.25);al=max(al,smoothstep(.62,.40,r));
float rr=r+notch+w+(q-.5)*mix(.02,.085,smoothstep(.2,.6,r));vec3 col=band(rr/(1.+.12*level));
float sh=.5+.5*cos(a*2.+q*5.+t*.5+r*7.);col*=.72+.62*sh*ln+.25*(q-.5);col+=vec3(.10,.16,.12)*pow(sh,6.)*ln;
al*=.5;o.rgb=mix(o.rgb,col,al/(al+o.a*(1.-al)+1e-4));o.a=al+o.a*(1.-al);}
float l=dot(o.rgb,vec3(.3,.59,.11));o.rgb=mix(vec3(l*.7),o.rgb,sat);gl_FragColor=o;}`;

export const vertex = "attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}";
