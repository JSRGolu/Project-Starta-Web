export const sceneVertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform vec3 eye, forward, translation;
uniform float aspect;
out vec3 shade;
out vec3 world;
out float depth;
void main(){
  vec3 right=normalize(cross(forward,vec3(0,1,0))), up=cross(right,forward);
  world=position+translation;
  vec3 delta=world-eye;
  depth=dot(forward,delta);
  // Perspective projection with near/far planes of 0.08 and 520 metres.
  gl_Position=vec4(dot(right,delta)*1.57/aspect,dot(up,delta)*1.57,1.000308*depth-.160025,depth);
  float sun=max(0.,dot(normal,normalize(vec3(-.54,.76,.35))));
  shade=color*(vec3(.55,.62,.65)+vec3(.58,.52,.42)*sun);
}`;
export const sceneFragment = `#version 300 es
precision highp float;
in vec3 shade,world;
in float depth;
uniform bool wire,ground;
uniform vec2 tileOrigin;
uniform sampler2D surfaceMap;
out vec4 pixel;
void main(){
  float fog=1.-exp(-max(depth-9.,0.)*.0048);
  vec3 lit=shade;
  if(ground){
    vec2 cover=texture(surfaceMap,(world.xz-tileOrigin)/32.).rg;
    lit=mix(lit,vec3(.63,.52,.37)*(.65+.65*shade.g),cover.r*.9);
    lit*=1.-cover.g*.39;
  }
  vec3 colour=mix(lit,vec3(.67,.74,.72),fog);
  pixel=vec4(wire?vec3(.90,.67,.25):colour,1.);
}`;
export const skyVertex = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(uv,1.,1.);
}`;
export const skyFragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform vec3 forward;
uniform float aspect;
out vec4 pixel;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
void main(){
  vec3 right=normalize(cross(forward,vec3(0,1,0))), up=cross(right,forward);
  vec3 ray=normalize(forward+right*uv.x*aspect/1.57+up*uv.y/1.57);
  vec3 col=mix(vec3(.82,.84,.77),vec3(.38,.58,.65),smoothstep(-.04,.65,ray.y));
  vec2 p=ray.xz/max(.065,ray.y+.13)*2.;
  float cloud=noise2(p)*.58+noise2(p*2.2)*.28+noise2(p*5.)*.14;
  col=mix(col,vec3(.93,.91,.82),smoothstep(.45,.76,cloud)*.68);
  for(int i=0;i<3;i++){
    float n=float(i);
    vec2 horizon=ray.xz/max(.001,length(ray.xz));
    float ridge=.02+.17*noise2(horizon*8.+n*24.)+.047*noise2(horizon*25.+n)+.023*noise2(horizon*68.)-n*.044;
    if(ray.y<ridge) col=mix(vec3(.67,.73,.72),vec3(.51,.62,.61),n*.30);
  }
  pixel=vec4(col,1.);
}`;
