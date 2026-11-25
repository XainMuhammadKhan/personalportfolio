const pose = `
  uniform vec2 uTurn;
  uniform vec3 uPivot;
  uniform vec2 uImage;

  vec3 turn(vec3 v, float yaw, float pitch) {
    v = vec3(cos(yaw)*v.x + sin(yaw)*v.z, v.y, -sin(yaw)*v.x + cos(yaw)*v.z);
    return vec3(v.x, cos(pitch)*v.y - sin(pitch)*v.z, sin(pitch)*v.y + cos(pitch)*v.z);
  }
  float influence(float y) {
    float head = smoothstep(uPivot.y - 0.132*uImage.y, uPivot.y + 0.060*uImage.y, y);
    return mix(0.115, 1.0, head);
  }
  vec3 posed(vec3 p) {
    vec2 r = uTurn * influence(p.y);
    return uPivot + turn(p - uPivot, r.x, r.y);
  }
`;

const band = `
  uniform float uReveal;
  float bandPosition() { return mix(-0.085, 1.085, uReveal); }
  float revealed(float fromTop) {
    return smoothstep(-0.060, 0.060, bandPosition() - fromTop);
  }
`;

const noise = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
`;

// The wider splats store the nearest surface and a silhouette in a small render target.
// The two depth channels keep a bright rear edge from showing through a turned cheek.
export const depthVertex = pose + `
  uniform float uMaskScale;
  varying float vDepth;
  void main() {
    vec3 p = posed(position);
    vDepth = clamp(0.5 + p.z / (2.0*uImage.x), 0.0, 0.9999);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = max(2.5, 12.0*uMaskScale);
  }
`;
export const depthFragment = `
  varying float vDepth;
  void main() {
    vec2 p = gl_PointCoord*2.0 - 1.0;
    if (dot(p,p) > 1.0) discard;
    vec2 d = fract(vec2(1.0, 255.0)*vDepth);
    gl_FragColor = vec4(d.x - d.y/255.0, d.y, 1.0, 1.0);
  }
`;

export const dotVertex = pose + band + noise + `
  attribute vec2 aStyle;
  uniform vec2 uView;
  uniform vec2 uCursor;
  uniform float uLamp;
  uniform float uAssembly;
  uniform float uSweep;
  uniform float uRasterScale;
  uniform float uRing;
  uniform sampler2D uPhoto;
  varying vec3 vColor;
  varying float vOpacity;
  varying float vDepth;
  varying float vOcclusion;
  void main() {
    float random = aStyle.x;
    float tone = aStyle.y;
    float noiseA = hash(position.xy + 37.0*random);
    float noiseB = hash(position.zy + vec2(73.0, 9.0));
    vec3 p = posed(position);
    vec2 angles = uTurn*influence(position.y);
    vec3 n = normalize(turn(normal, angles.x, angles.y));
    float top = 0.5 - p.y/uView.y;
    float flatten = revealed(top);
    p.xy += n.xy * (3.0 * sin(flatten*3.14159));
    p.z *= 1.0-flatten;

    float arrival = smoothstep(noiseA*0.34, 0.62 + noiseA*0.38, uAssembly);
    float angle = 6.283185*noiseB + (1.0-arrival)*0.36;
    vec3 ring = vec3(cos(angle), sin(angle), 0.0) * uRing;
    ring.xy *= 0.988 + 0.024*random;
    vec3 target = p;
    p = mix(ring, p, arrival);
    float arc = sin(arrival * 3.14159265);
    p.xy += arc * vec2(-target.y, target.x) * (noiseA-0.45)*0.63;
    p.z += arc * (noiseB - 0.4)*uImage.y*0.23;

    float key = max(0.0, dot(n, normalize(vec3(-0.58, 0.64, 0.61))));
    float rim = pow(1.0 - max(0.0,n.z), 2.5);
    vec2 toCursor = uCursor - p.xy;
    float localLight = exp(-dot(toCursor,toCursor) / (0.031*uView.y*uView.y));
    vec3 lightDirection = normalize(vec3(toCursor, uView.y*0.23));
    float lamp = uLamp * (0.56*localLight + 0.18*max(dot(n,lightDirection),0.0));
    float glint = exp(-pow((top-uSweep)/0.039, 2.0));
    float seam = exp(-pow((top-bandPosition())/0.019, 2.0));
    float solid = (0.81 + 0.27*key + 0.16*rim + lamp) * mix(0.32, 1.63, tone);
    vColor = vec3(0.64,0.035,0.055)*solid;
    vColor += vec3(0.37,0.105,0.095)*(glint + 0.63*seam)*(0.45+tone);
    vec2 photoUV = position.xy/uImage + 0.5;
    vec4 photo = texture2D(uPhoto,photoUV);
    vColor = mix(vColor, photo.rgb, smoothstep(0.06,0.68,flatten)*photo.a);
    vOpacity = (1.0-smoothstep(0.34,0.97,flatten)) * mix(0.002, 1.0, arrival);
    vDepth = 0.5 + p.z/(2.0*uImage.x);
    vOcclusion = arrival*(1.0-flatten);
    float size = mix(2.9, 4.75, 0.52*random + 0.48*noiseA) * mix(0.86,1.13,tone);
    gl_PointSize = max(1.3, size*uRasterScale) * mix(0.72,1.0,arrival);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
  }
`;

export const dotFragment = `
  uniform sampler2D uDepth;
  uniform vec2 uRaster;
  uniform vec2 uImage;
  varying vec3 vColor;
  varying float vOpacity;
  varying float vDepth;
  varying float vOcclusion;
  void main() {
    float r = length(gl_PointCoord*2.0-1.0);
    if (r >= 1.0 || vOpacity < 0.0001) discard;
    vec3 nearSurface = texture2D(uDepth,gl_FragCoord.xy/uRaster).rgb;
    float behind = (nearSurface.r + nearSurface.g/255.0 - vDepth) * (2.0*uImage.x);
    float hidden = smoothstep(7.0, 35.0, behind)*nearSurface.b*vOcclusion;
    float feather = 1.0-smoothstep(0.14, 1.0, r);
    gl_FragColor = vec4(vColor, vOpacity*feather*(1.0-0.985*hidden));
  }
`;

export const screenVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.999, 1.0);
  }
`;

export const screenFragment = band + noise + `
  varying vec2 vUv;
  uniform sampler2D uPhoto;
  uniform sampler2D uWord;
  uniform sampler2D uDepth;
  uniform vec2 uView;
  uniform vec2 uImage;
  uniform vec2 uViewport;
  uniform vec2 uWordExtent;
  uniform float uWordCenter;
  uniform float uAssembly;
  void main() {
    float top = 1.0 - vUv.y;
    float progress = revealed(top);
    vec2 photoUV = (vUv - 0.5)*uView/uImage + 0.5;
    vec4 photo = texture2D(uPhoto,clamp(photoUV,0.0,1.0));
    float inPhoto = step(0.0,photoUV.x)*step(photoUV.x,1.0)*step(0.0,photoUV.y)*step(photoUV.y,1.0);
    photo.a *= inPhoto;
    float shape = texture2D(uDepth,vUv).b*smoothstep(0.28,0.96,uAssembly);
    float occluder = mix(shape,photo.a,progress);

    vec2 center = vUv - vec2(0.50,0.52);
    float vignette = exp(-dot(center*vec2(1.18,0.87),center*vec2(1.18,0.87))*4.2);
    vec3 paper = vec3(0.021,0.021,0.027) + vignette*vec3(0.030,0.023,0.027);
    vec2 wordUV = (vUv - vec2(0.5,1.0-uWordCenter))/uWordExtent + 0.5;
    float inside = step(0.0,wordUV.x)*step(wordUV.x,1.0)*step(0.0,wordUV.y)*step(wordUV.y,1.0);
    float ink = texture2D(uWord,clamp(wordUV,0.0,1.0)).a*inside;
    float inkGradient = pow(clamp(wordUV.y,0.0,1.0),1.1);
    vec3 graphite = mix(paper+vec3(0.012),vec3(0.59,0.575,0.585),inkGradient);
    vec3 crimson = mix(paper+vec3(0.026,0.001,0.004),vec3(0.66,0.042,0.091),inkGradient);
    vec3 background = mix(paper,mix(graphite,crimson,progress),
                          ink*(1.0-0.975*occluder)*smoothstep(0.12,0.76,uAssembly));
    background += (hash(gl_FragCoord.xy)-0.5)*0.017;

    // A circular aperture in each CSS-pixel cell grows beyond its diagonal to close the grid.
    float cell = length(fract(vUv*uViewport/5.6)-0.5);
    float radius = progress*0.82;
    float aa = max(fwidth(cell)*0.58,0.016);
    float aperture = progress * (1.0-smoothstep(radius-aa,radius+aa,cell));
    if (progress >= 0.999) aperture = 1.0;
    gl_FragColor = vec4(mix(background,photo.rgb,photo.a*aperture),1.0);
  }
`;

export const dustVertex = `
  uniform float uTime;
  uniform float uDpr;
  uniform float uAssembly;
  uniform float uReveal;
  varying float vAlpha;
  void main() {
    vec2 drift = vec2(0.004*sin(position.z*43.0+uTime*0.14), uTime*(0.001+0.0014*position.z));
    vec2 coord = fract(position.xy + drift);
    gl_Position = vec4(coord*2.0-1.0,0.95,1.0);
    gl_PointSize = (1.15+1.6*position.z)*uDpr;
    vAlpha = (0.08+0.16*position.z)*uAssembly*(1.0-uReveal);
  }
`;
export const dustFragment = `
  uniform sampler2D uDepth;
  uniform vec2 uRaster;
  varying float vAlpha;
  void main() {
    float shape = texture2D(uDepth,gl_FragCoord.xy/uRaster).b;
    float spot = 1.0-smoothstep(0.07,0.50,length(gl_PointCoord-0.5));
    gl_FragColor = vec4(0.64,0.50,0.52,spot*vAlpha*(1.0-shape));
  }
`;
