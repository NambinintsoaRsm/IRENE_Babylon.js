import {config} from './configurationTestMSDF.js';
import {chargerAtlas,dessinerTexteMSDF} from './RenduTexteMSDF.js';
import {configurerRenduEspacementGras} from './RenduEspacementGrasGUI.js';
const B=globalThis.BABYLON, etat=document.querySelector('#etat'), canvas=document.querySelector('#renderCanvas');
const texte=document.querySelector('#texte'), zoom=document.querySelector('#zoom'), tracking=document.querySelector('#tracking'), gras=document.querySelector('#gras');
for(const t of config.textes) texte.add(new Option(t,t));
async function lancer(){
    const font=new FontFace('TiresiasTest',`url(${config.police})`,{weight:'400'});
    await font.load();document.fonts.add(font);
    const engine=new B.Engine(canvas,true,{},false);
    const scene=new B.Scene(engine);scene.clearColor=new B.Color4(1,1,1,1);
    const camera=new B.FreeCamera('ortho',new B.Vector3(0,0,-10),scene);
    camera.setTarget(B.Vector3.Zero());camera.mode=B.Camera.ORTHOGRAPHIC_CAMERA;scene.activeCamera=camera;
    const gui=B.GUI.AdvancedDynamicTexture.CreateFullscreenUI('test',true,scene);
    let atlas=null, erreurAtlas='';
    try{atlas=await chargerAtlas(scene,config.atlas);}catch(e){erreurAtlas=e.message;}
    let meshes=[];
    function label(value,size,x,y,width,height,fontFamily='TiresiasTest'){
        const t=new B.GUI.TextBlock('',value);t.color='black';t.fontFamily=fontFamily;t.fontSize=`${size}px`;
        t.width=`${width}px`;t.height=`${height}px`;t.left=`${x}px`;t.top=`${y-height/2}px`;
        t.horizontalAlignment=B.GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;t.verticalAlignment=B.GUI.Control.VERTICAL_ALIGNMENT_TOP;
        t.textHorizontalAlignment=B.GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;gui.addControl(t);return t;
    }
    function reconstruire(){
        for(const m of meshes)m.dispose();meshes=[];gui.rootContainer.clearControls();
        const z=Number(zoom.value), row=config.hauteurLigne*z, col=config.colonne*z;
        const W=60+3*col,H=70+4*row;canvas.style.width=`${W}px`;canvas.style.height=`${H}px`;
        engine.setHardwareScalingLevel(1);engine.setSize(W,H);gui.scaleTo(W,H);
        camera.orthoLeft=0;camera.orthoRight=W;camera.orthoTop=0;camera.orthoBottom=-H;
        const noms=['Canvas natif','Canvas actuel (tracking 2 %)','MSDF GPU'];
        noms.forEach((nom,i)=>label(nom,19,60+i*col,27,col-8,40,'Arial'));
        let erreurs=[];
        for(const [i,base] of config.tailles.entries()){
            const size=base*z,y=60+row*(i+.5);label(`${base}`,17,10,y,45,40,'Arial');
            for(let c=0;c<2;c++){
                const t=label(texte.value,size,60+c*col,y,col-15,row);
                if(gras.checked){if(c===0)t.fontWeight='bold';else{t.outlineColor='black';t.outlineWidth=1.4*z;}}
                if(c===1)configurerRenduEspacementGras(t,.02);
            }
            if(atlas){try{meshes.push(dessinerTexteMSDF(scene,atlas,texte.value,size,60+2*col,y,Number(tracking.value),gras.checked));}catch(e){erreurs.push(e.message);}}
            else label('Atlas à générer',18,60+2*col,y,col-15,row,'Arial');
        }
        etat.textContent=`Babylon ${B.Engine.Version} | ${W} × ${H} px | DPR navigateur : ${devicePixelRatio} | Zoom ${z*100}%`+(erreurAtlas?'\n'+erreurAtlas:'')+(erreurs.length?'\n'+[...new Set(erreurs)].join('\n'):'');
    }
    [texte,zoom,tracking,gras].forEach(el=>el.addEventListener('change',reconstruire));reconstruire();engine.runRenderLoop(()=>scene.render());
}
lancer().catch(e=>{etat.textContent='Erreur : '+e.message;console.error(e);});
