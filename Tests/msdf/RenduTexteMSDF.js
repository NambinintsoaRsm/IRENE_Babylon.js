// Adaptateur technique : atlas BMFont JSON + shader MSDF, sans dépendance au domaine.
export async function chargerAtlas(scene, url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Atlas JSON absent (${response.status}) : ${url}`);
    const data = await response.json();
    if (data.pages?.length !== 1 || data.distanceField?.fieldType !== 'msdf')
        throw new Error('Un atlas BMFont JSON MSDF à une seule page est requis.');
    const range = Number(data.distanceField.distanceRange);
    if (!(range > 0) || !data.common?.scaleW || !data.common?.scaleH || !data.info?.size)
        throw new Error('Métriques BMFont incomplètes.');
    const textureUrl = new URL(data.pages[0], new URL(url, location.href)).href;
    const texture = await new Promise((resolve, reject) => {
        let tex = new BABYLON.Texture(textureUrl, scene, true, false,
            BABYLON.Texture.BILINEAR_SAMPLINGMODE, () => resolve(tex),
            (message) => reject(new Error(message || 'Chargement PNG impossible')));
        tex.gammaSpace = false;
        tex.wrapU = tex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
    });
    const glyphes = new Map(data.chars.map(g => [g.id, g]));
    const kern = new Map((data.kernings || []).map(k => [`${k.first}:${k.second}`, k.amount]));
    BABYLON.Effect.ShadersStore.testMsdfVertexShader = `precision highp float;
        attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection;
        varying vec2 vUV; void main(){vUV=uv;gl_Position=worldViewProjection*vec4(position,1.);}`;
    BABYLON.Effect.ShadersStore.testMsdfFragmentShader = `#extension GL_OES_standard_derivatives : enable
        precision highp float; varying vec2 vUV; uniform sampler2D atlas;
        uniform vec2 unitRange; uniform float seuil;
        float median(float r,float g,float b){return max(min(r,g),min(max(r,g),b));}
        void main(){vec3 s=texture2D(atlas,vUV).rgb;
        vec2 screenTexSize=1.0/max(fwidth(vUV),vec2(0.000001));
        float screenPxRange=max(0.5*dot(unitRange,screenTexSize),1.0);
        float alpha=clamp(screenPxRange*(median(s.r,s.g,s.b)-seuil)+0.5,0.0,1.0);
        gl_FragColor=vec4(0.,0.,0.,alpha);}`;
    const materiau = new BABYLON.ShaderMaterial('msdf',scene,'testMsdf',{
        attributes:['position','uv'], uniforms:['worldViewProjection','unitRange','seuil'],
        samplers:['atlas'], needAlphaBlending:true
    });
    materiau.setTexture('atlas', texture);
    materiau.setVector2('unitRange',new BABYLON.Vector2(range/data.common.scaleW,range/data.common.scaleH));
    materiau.setFloat('seuil',0.5); materiau.backFaceCulling=false; materiau.disableDepthWrite=true;
    return {data,glyphes,kern,materiau};
}
export function dessinerTexteMSDF(scene, atlas, texte, taille, x, y, tracking=0, gras=false) {
    const {data,glyphes,kern,materiau}=atlas;
    const s=taille/Math.abs(data.info.size), w=data.common.scaleW,h=data.common.scaleH;
    const chars=Array.from(texte); let avance=0, precedent=null;
    const positions=[],uvs=[],indices=[];
    // Coordonnées d'écran : x vers la droite, y vers le bas. Centre de ligne BMFont.
    const top=y-data.common.lineHeight*s/2;
    for (const char of chars) {
        const id=char.codePointAt(0),g=glyphes.get(id);
        if(!g) throw new Error(`Glyphe absent : ${char} (U+${id.toString(16)})`);
        if(precedent!==null) avance+=(kern.get(`${precedent}:${id}`)||0)*s+taille*tracking;
        if(g.width&&g.height){
            const l=x+avance+g.xoffset*s,t=top+g.yoffset*s,r=l+g.width*s,b=t+g.height*s;
            const u=g.x/w,v=g.y/h,ur=(g.x+g.width)/w,vb=(g.y+g.height)/h;
            const i=positions.length/3;
            positions.push(l,-t,0,r,-t,0,r,-b,0,l,-b,0);
            uvs.push(u,v,ur,v,ur,vb,u,vb);indices.push(i,i+1,i+2,i,i+2,i+3);
        }
        avance+=g.xadvance*s;precedent=id;
    }
    const mesh=new BABYLON.Mesh('texteMSDF',scene), vd=new BABYLON.VertexData();
    vd.positions=positions;vd.uvs=uvs;vd.indices=indices;vd.applyToMesh(mesh);
    materiau.setFloat('seuil',gras?0.44:0.5);mesh.material=materiau;return mesh;
}
