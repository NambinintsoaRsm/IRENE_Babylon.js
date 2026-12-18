import { configurationRenduMSDF as cfg } from '../../../Configuration/configurationRenduMSDF.js';
// Rendu technique WebGL : shader du prototype, composition dans la texture GUI existante.
// Aucun second moteur Babylon et aucune modification de l'ordre des contrôles GUI.
const VERTEX = `attribute vec2 position; attribute vec2 uv;
uniform vec2 dimension; varying vec2 vUV;
void main(){vUV=uv; gl_Position=vec4(position.x/dimension.x*2.0-1.0,1.0-position.y/dimension.y*2.0,0.0,1.0);}`;
const FRAGMENT = `#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec2 vUV;
uniform sampler2D atlas; uniform vec2 unitRange;
uniform float seuil; uniform float douceur; uniform float nettete; uniform vec4 couleur;
float median(float r,float g,float b){return max(min(r,g),min(max(r,g),b));}
void main(){vec3 s=texture2D(atlas,vUV).rgb;
vec2 screenTexSize=1.0/max(fwidth(vUV),vec2(0.000001));
float screenPxRange=max(0.5*dot(unitRange,screenTexSize),1.0);
float a=clamp(screenPxRange*nettete/max(douceur,0.001)*(median(s.r,s.g,s.b)-seuil)+0.5,0.0,1.0)*couleur.a;
gl_FragColor=vec4(couleur.rgb*a,a);}`;

function compiler(gl,type,source){
    const s=gl.createShader(type); if(!s)throw new Error('Création du shader MSDF impossible'); gl.shaderSource(s,source); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const m=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(m||'Compilation MSDF impossible');}
    return s;
}

export class RenduLigneMSDF {
    constructor(canvas = document.createElement('canvas')) {
        this.canvas = canvas;
        this.gl = canvas.getContext('webgl', {alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true});
        this.textures = new Set();
        this.redimensionnements = 0;
        this.ferme = false;
        this.programme = null;
        this.buffer = null;
        const gl = this.gl;
        let vertex = null, fragment = null;
        try {
            if (!gl || !gl.getExtension('OES_standard_derivatives')) throw new Error('WebGL / dérivées indisponibles');
            vertex = compiler(gl, gl.VERTEX_SHADER, VERTEX);
            fragment = compiler(gl, gl.FRAGMENT_SHADER, FRAGMENT);
            const p = this.programme = gl.createProgram();
            if (!p) throw new Error('Création du programme MSDF impossible');
            gl.attachShader(p, vertex); gl.attachShader(p, fragment); gl.linkProgram(p);
            if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)||'Shader MSDF indisponible');
            this.buffer = gl.createBuffer();
            if (!this.buffer) throw new Error('Création du tampon MSDF impossible');
            this.aPosition = gl.getAttribLocation(p,'position'); this.aUv = gl.getAttribLocation(p,'uv');
            this.u = Object.fromEntries(['dimension','atlas','unitRange','seuil','douceur','nettete','couleur'].map(n=>[n,gl.getUniformLocation(p,n)]));
            const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS), max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
            this.maxW = Math.min(viewport[0],max); this.maxH = Math.min(viewport[1],max);
        } catch (e) {
            // En cas d'échec partiel, aucune ressource créée ne doit survivre.
            if (vertex) gl.deleteShader(vertex);
            if (fragment) gl.deleteShader(fragment);
            this.detruire();
            throw e;
        }
        gl.deleteShader(vertex); gl.deleteShader(fragment);
    }
    creerTexture(image){
        const gl=this.gl;
        if(this.ferme||gl.isContextLost())throw new Error('Contexte MSDF indisponible');
        if(image.width>this.maxW||image.height>this.maxH)throw new Error('Atlas trop grand');
        const t=gl.createTexture();
        if(!t)throw new Error('Création de la texture MSDF impossible');
        try {
            gl.bindTexture(gl.TEXTURE_2D,t);
            // Les trois canaux sont des distances, pas des couleurs sRGB.
            gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
            gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
            if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw new Error('Transfert de l’atlas MSDF impossible');
            this.textures.add(t);
            return t;
        } catch(e) {
            if(!gl.isContextLost())gl.deleteTexture(t);
            throw e;
        }
    }
    dessiner(atlas, glyphes, bornes, reglages, couleur){
        const gl=this.gl,{left,top,width,height}=bornes;
        if(this.ferme||gl.isContextLost()||width>this.maxW||height>this.maxH||width*height>8*1024*1024)return null;
        // Les coordonnées de chaque glyphe sont calculées en pixels de texture GUI.
        const vertices=[];
        for(const g of glyphes){
            const l=g.left-left,r=g.right-left,t=g.top-top,b=g.bottom-top;
            const u=g.u,v=g.v,ur=g.ur,vb=g.vb;
            vertices.push(l,t,u,v,r,t,ur,v,r,b,ur,vb,l,t,u,v,r,b,ur,vb,l,b,u,vb);
        }
        if(!vertices.length)return null;
        // Un tampon partagé qui grandit par blocs évite de réallouer le framebuffer
        // à chaque libellé. Le viewport reste à la taille exacte de la ligne.
        const conserver=cfg.performance.conserverTamponWebGL;
        const arrondir=(v,bloc,max)=>Math.min(max,Math.ceil(v/bloc)*bloc);
        let w=conserver?Math.max(this.canvas.width,arrondir(width,256,this.maxW)):width;
        let h=conserver?Math.max(this.canvas.height,arrondir(height,64,this.maxH)):height;
        if(w>this.maxW||h>this.maxH||w*h>8*1024*1024){w=width;h=height;}
        if(this.canvas.width!==w||this.canvas.height!==h){
            if(this.canvas.width!==w)this.canvas.width=w;
            if(this.canvas.height!==h)this.canvas.height=h;
            this.redimensionnements++;
        }
        if(gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)return null;
        gl.viewport(0,0,width,height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.programme);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STREAM_DRAW);
        gl.enableVertexAttribArray(this.aPosition);gl.vertexAttribPointer(this.aPosition,2,gl.FLOAT,false,16,0);
        gl.enableVertexAttribArray(this.aUv);gl.vertexAttribPointer(this.aUv,2,gl.FLOAT,false,16,8);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlas.texture);
        gl.uniform1i(this.u.atlas,0);gl.uniform2f(this.u.dimension,width,height);gl.uniform2f(this.u.unitRange,atlas.range/atlas.width,atlas.range/atlas.height);
        gl.uniform1f(this.u.seuil,reglages.seuil);gl.uniform1f(this.u.douceur,reglages.douceur);gl.uniform1f(this.u.nettete,reglages.nettete);gl.uniform4fv(this.u.couleur,couleur);
        gl.drawArrays(gl.TRIANGLES,0,vertices.length/4);gl.flush();
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return null;
        // Copie avant de réutiliser le framebuffer partagé. Le canvas GUI applique son clipping et son alpha.
        const copie=document.createElement('canvas');copie.width=width;copie.height=height;
        const ctx=copie.getContext('2d');if(!ctx)return null;// WebGL ancre le viewport en bas à gauche ; Canvas 2D a son origine en haut.
        ctx.drawImage(this.canvas,0,h-height,width,height,0,0,width,height);
        return copie;
    }
    detruire(perdreContexte = true) {
        if (this.ferme) return;
        this.ferme = true;
        const gl = this.gl;
        // WebGL invalide lui-même tous les objets lors d'une perte de contexte.
        if (gl && !gl.isContextLost()) {
            for (const t of this.textures) gl.deleteTexture(t);
            if (this.buffer) gl.deleteBuffer(this.buffer);
            if (this.programme) gl.deleteProgram(this.programme);
            if (perdreContexte) gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
        this.textures.clear();
        this.buffer = null;
        this.programme = null;
    }
}
