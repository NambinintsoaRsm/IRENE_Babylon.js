import { configurationRenduMSDF as cfg } from '../../../Configuration/configurationRenduMSDF.js';
import { graphemesTexte } from '../../../Domain/interface/EspacementGrasProportionnel.js';
import { RenduLigneMSDF } from './RenduLigneMSDF.js';

const pilotes=new Set(cfg.textesPilotes);
const services=new WeakMap();
const animations=new WeakMap();
const perf=cfg.performance;
const creerStats=()=>({imagesExactes:0,imagesReutilisees:0,rendusGPU:0,replisCanvas:0,
    plansCalcules:0,plansReutilises:0,dispositions:0,mesuresCalculees:0,mesuresReutilisees:0,
    imagesAnimation:0,tempsAnimationTotalMs:0,tempsImageMaxMs:0});
function animationPour(host){
    if(!animations.has(host))animations.set(host,{active:false,precedent:null,stats:creerStats()});
    return animations.get(host);
}
export function compterMSDF(host,nom,n=1){
    if(perf.diagnostic&&host){const stats=animationPour(host).stats;stats[nom]=(stats[nom]??0)+n;}
}
export function commencerAnimationMSDF(host){
    if(!host||cfg.mode==='canvas')return;
    const a=animationPour(host);a.active=true;a.precedent=null;
}
export function noterImageAnimationMSDF(host,instant){
    if(!perf.diagnostic||!host||cfg.mode==='canvas')return;
    const a=animationPour(host);
    if(a.precedent!==null){const dt=Math.max(0,instant-a.precedent);a.stats.imagesAnimation++;a.stats.tempsAnimationTotalMs+=dt;a.stats.tempsImageMaxMs=Math.max(a.stats.tempsImageMaxMs,dt);}
    a.precedent=instant;
}
export function terminerAnimationMSDF(host){
    if(!host)return;
    const a=animations.get(host);if(!a?.active)return;
    a.active=false;a.precedent=null;
    // Le prochain dessin doit être exact même si les dimensions sont déjà à la cible.
    host.markAsDirty?.();
    for(const t of host.getDescendants?.()??[])if(estTextePiloteMSDF(t))t._markAsDirty?.();
}
export function revisionMesuresMSDF(host){return services.get(host)?.revision??0;}
export function diagnosticMSDF(host,reinitialiser=false){
    if(!host)return null;
    const a=animationPour(host),service=services.get(host),s={...a.stats};
    const moyenne=s.imagesAnimation?s.tempsAnimationTotalMs/s.imagesAnimation:null;
    const resultat={...s,tempsImageMoyenMs:moyenne,fpsAnimationEstimes:moyenne>0?1000/moyenne:null,
        entreesCache:service?.cache.size??0,cacheMio:(service?.octets??0)/1048576,
        plansCache:service?.plans.size??0,redimensionnementsWebGL:service?.rendu.redimensionnements??0,
        tamponWebGL:service?`${service.rendu.canvas.width} x ${service.rendu.canvas.height}`:null};
    if(reinitialiser){a.stats=creerStats();if(service)service.rendu.redimensionnements=0;}
    return resultat;
}
// La taille est la seule propriété typographique que l'on peut approximer pendant le zoom.
// Ne jamais réutiliser une image d'une autre famille, graisse, couleur, tracking ou seuil.
export function policeSansTaille(font){return String(font).replace(/\b\d+(?:\.\d+)?px(?=\s|\/)/,'{taille}');}

export const estTextePiloteMSDF=t=>['msdf','auto'].includes(cfg.mode)&&pilotes.has(t?.name);

function policePour(t){
    const nom=String(t.fontFamily||'').trim().split(',')[0].replace(/^['"]|['"]$/g,'').trim().toLowerCase();
    return Object.keys(cfg.polices).find(p=>p.toLowerCase()===nom||(p==='Liberation'&&nom==='liberation sans'));
}
async function chargerImage(url){
    const image=new Image();
    await new Promise((ok,ko)=>{image.onload=ok;image.onerror=()=>ko(new Error('PNG MSDF introuvable : '+url));image.src=url;});
    return image;
}
async function chargerAtlas(rendu,reglage){
    const url=new URL(reglage.atlas,cfg.dossierAtlas);
    const rep=await fetch(url);if(!rep.ok)throw new Error(`${rep.status} : ${url}`);
    const d=await rep.json();
    const w=Number(d.common?.scaleW),h=Number(d.common?.scaleH),base=Number(d.common?.base),taille=Math.abs(Number(d.info?.size)),range=Number(d.distanceField?.distanceRange);
    if(d.pages?.length!==1||d.distanceField?.fieldType!=='msdf'||!(w>0&&h>0&&taille>0&&range>0&&Number.isFinite(base))||!Array.isArray(d.chars))throw new Error('Atlas MSDF BMFont invalide : '+url);
    const image=await chargerImage(new URL(d.pages[0],url));
    if(image.width!==w||image.height!==h)throw new Error('Dimensions PNG / JSON incohérentes : '+url);
    return {width:w,height:h,base,taille,range,glyphes:new Map(d.chars.map(g=>[g.id,g])),texture:rendu.creerTexture(image)};
}

// Les positions horizontales utilisent exactement les avances Canvas
// déjà utilisées par les services de disposition et la réservation de l'icône en ligne.
// Les contours sont exclusivement reconstruits par le shader MSDF.
export function disposerGlyphesMSDF(atlas,texte,taille,tracking,ctx,baselineEm=0){
    const glyphes=[],s=taille/atlas.taille,chars=graphemesTexte(texte);
    let avance=0,prefixe='';
    const largeurs=new Map();
    const mesurer=c=>{if(!largeurs.has(c))largeurs.set(c,ctx.measureText(c).width);return largeurs.get(c);};
    for(const c of chars){
        const n=c.normalize('NFC');
        if(Array.from(n).length!==1)return null;
        const g=atlas.glyphes.get(n.codePointAt(0));if(!g)return null;
        const largeur=mesurer(c);
        const x=tracking>0?avance:mesurer(prefixe+c)-largeur;
        if(g.width>0&&g.height>0){
            const left=x+g.xoffset*s,top=(g.yoffset-atlas.base)*s+baselineEm*taille;
            glyphes.push({left,top,right:left+g.width*s,bottom:top+g.height*s,u:g.x/atlas.width,v:g.y/atlas.height,ur:(g.x+g.width)/atlas.width,vb:(g.y+g.height)/atlas.height});
        }
        avance+=largeur+taille*tracking;prefixe+=c;
    }
    const largeur=tracking>0?chars.reduce((total,c)=>total+mesurer(c),0)+Math.max(0,chars.length-1)*taille*tracking:mesurer(String(texte??''));
    if(!glyphes.length)return {glyphes,bornes:null,largeur};
    const left=Math.floor(Math.min(...glyphes.map(g=>g.left)))-1,top=Math.floor(Math.min(...glyphes.map(g=>g.top)))-1;
    const right=Math.ceil(Math.max(...glyphes.map(g=>g.right)))+1,bottom=Math.ceil(Math.max(...glyphes.map(g=>g.bottom)))+1;
    if(![left,top,right,bottom].every(Number.isFinite)||right<=left||bottom<=top)return null;
    return {glyphes,bornes:{left,top,width:right-left,height:bottom-top},largeur};
}

// Sélection unique du style : le contour Canvas du gras n’est pas appliqué une seconde fois.
export function estGrasMSDF(t){
    const poids=String(t?.fontWeight||'400').toLowerCase();
    return t?.metadata?.grasContourActif===true||poids==='bold'||poids==='bolder'||Number(poids)>=600;
}
export function seuilTexteMSDF(t,reglage){
    const gras=estGrasMSDF(t);
    return Math.max(.01,Math.min(.99,(gras?cfg.seuilGras:cfg.seuilNormal)-(gras?reglage.dilateGras:reglage.dilate)));
}
function styleCompatible(t){
    return (!estGrasMSDF(t)||cfg.activerGras) && !t.underline && !t.lineThrough
        && !(Number(t.outlineWidth)>0 && t.metadata?.grasContourActif!==true)
        && !/italic|oblique/i.test(t.fontStyle||'');
}

// Les réserves de disposition tiennent aussi compte de la géométrie MSDF réelle.
// Ne pas initialiser WebGL depuis une mesure ; Canvas reste la référence tant que l’atlas n’est pas prêt.
export function mesurerDebordementMSDF(t,texte,ctx){
    if(!estTextePiloteMSDF(t)||!styleCompatible(t))return null;
    const service=services.get(t.host),nom=policePour(t),atlas=service?.atlas.get(nom),reglage=cfg.polices[nom];
    if(!atlas||!reglage||service.ferme||service.rendu.gl.isContextLost())return null;
    const taille=Number(t.fontSizeInPixels),tracking=Math.max(0,Number(t.metadata?.trackingGrasRatio)||0);
    if(!(taille>0))return null;
    const plan=service.planifier(nom,atlas,texte,taille,tracking,ctx,reglage.baselineEm);
    if(!plan?.bornes)return null;
    const b=plan.bornes;
    return { gauche:Math.max(0,-b.left),droite:Math.max(0,b.left+b.width-plan.largeur),
        ascent:Math.max(0,-b.top),descent:Math.max(0,b.top+b.height) };
}

class ServiceRenduMSDFGUI {
    constructor(host){
        this.host=host;this.atlas=new Map();this.cache=new Map();this.plans=new Map();this.revision=0;this.octets=0;this.couleurs=new Map();this.etats={};this.rendusConfirmes=new Set();this.replisSignales=new Set();this.ferme=false;
        this.rendu=new RenduLigneMSDF();
        this.ctxCouleur=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        if(!this.ctxCouleur){this.rendu.detruire();throw new Error('Canvas 2D indisponible');}
        this.ctxCouleur.canvas.width=this.ctxCouleur.canvas.height=1;
        for(const [nom,reglage] of Object.entries(cfg.polices)){
            this.etats[nom]='chargement';
            chargerAtlas(this.rendu,reglage).then(a=>{
                if(this.ferme)return;
                this.atlas.set(nom,a);this.etats[nom]='pret';this.revision++;this.invalider();
            }).catch(e=>{if(this.ferme)return;this.etats[nom]='erreur';this.signaler(nom,e);this.invalider();});
        }
        host.onDisposeObservable?.addOnce?.(()=>this.detruire());
        this.invaliderPolices=()=>{if(!this.ferme){this.cache.clear();this.plans.clear();this.octets=0;this.revision++;this.invalider();}};
        document.fonts?.addEventListener?.('loadingdone',this.invaliderPolices);
        this.rendu.canvas.addEventListener('webglcontextlost',this.invaliderPolices);
        if(perf.diagnostic)globalThis.diagnosticMSDF=(reinitialiser=false)=>diagnosticMSDF(host,reinitialiser);
    }
    signaler(nom,e){if(cfg.mode==='msdf')console.warn('[MSDF] Repli Canvas : '+nom,e);}
    invalider(){this.host.markAsDirty?.();for(const t of this.host.getDescendants?.()??[])if(estTextePiloteMSDF(t))t._markAsDirty?.();}
    couleur(style){
        if(typeof style!=='string')return null;
        if(this.couleurs.has(style))return this.couleurs.get(style);
        const ctx=this.ctxCouleur;ctx.clearRect(0,0,1,1);ctx.fillStyle='#000';ctx.fillStyle=style;ctx.fillRect(0,0,1,1);
        const valeur=Array.from(ctx.getImageData(0,0,1,1).data,x=>x/255);
        if(this.couleurs.size>=64)this.couleurs.clear();this.couleurs.set(style,valeur);return valeur;
    }
    planifier(nom,atlas,texte,taille,tracking,ctx,baselineEm){
        const cle=JSON.stringify([nom,texte,taille,tracking,ctx.font,ctx.fontKerning,ctx.letterSpacing,ctx.wordSpacing,baselineEm]);
        if(this.plans.has(cle)){
            const plan=this.plans.get(cle);this.plans.delete(cle);this.plans.set(cle,plan);
            compterMSDF(this.host,'plansReutilises');return plan;
        }
        compterMSDF(this.host,'plansCalcules');
        const plan=disposerGlyphesMSDF(atlas,texte,taille,tracking,ctx,baselineEm);
        if(this.plans.size>=perf.maximumMesures)this.plans.delete(this.plans.keys().next().value);
        this.plans.set(cle,plan);return plan;
    }
    memoriser(cle,entree){
        const octets=entree.image.width*entree.image.height*4;
        if(octets>cfg.cache.maximumOctets)return;
        while(this.cache.size&&(this.cache.size>=cfg.cache.maximumEntrees||this.octets+octets>cfg.cache.maximumOctets)){
            const k=this.cache.keys().next().value,e=this.cache.get(k);this.octets-=e.image.width*e.image.height*4;this.cache.delete(k);
        }
        this.cache.set(cle,entree);this.octets+=octets;
    }
    dessiner(t,texte,largeurOriginale,y,ctx){
        if(this.ferme||this.rendu.gl.isContextLost()||!ctx?.measureText||!Number.isFinite(y))return false;
        const nom=policePour(t),atlas=this.atlas.get(nom),reglage=cfg.polices[nom];
        if(!atlas||!reglage)return false;
        const taille=Number(t.fontSizeInPixels),m=t._currentMeasure;
        if(!(taille>0)||!m||![m.left,m.width].every(Number.isFinite))return false;
        if(!styleCompatible(t))return false;
        const tracking=Math.max(0,Number(t.metadata?.trackingGrasRatio)||0),couleur=this.couleur(ctx.fillStyle);
        if(!couleur)return false;
        const seuil=seuilTexteMSDF(t,reglage);
        const params={seuil,douceur:Math.max(.001,reglage.douceur),nettete:Math.max(.001,reglage.nettete)};
        const style=[nom,texte,tracking,policeSansTaille(ctx.font),ctx.fontKerning,ctx.letterSpacing,ctx.wordSpacing,couleur,params,reglage.baselineEm];
        const groupe=JSON.stringify(style);
        const cle=JSON.stringify([groupe,taille,ctx.font]);
        let entree=this.cache.get(cle),echelle=1;
        if(entree){this.cache.delete(cle);this.cache.set(cle,entree);compterMSDF(this.host,'imagesExactes');}
        else if(perf.reutiliserPendantAnimation&&animations.get(this.host)?.active){
            // Recherche bornée dans le cache LRU, uniquement durant l'animation.
            let distance=Infinity,cleProche;
            for(const [k,e] of this.cache){
                if(e.groupe!==groupe)continue;
                const ratio=taille/e.taille,ecart=Math.abs(Math.log(ratio));
                if(ratio>perf.ratioMaximumReutilisation||ratio<1/perf.ratioMaximumReutilisation||ecart>=distance)continue;
                entree=e;cleProche=k;distance=ecart;echelle=ratio;
            }
            if(entree){this.cache.delete(cleProche);this.cache.set(cleProche,entree);compterMSDF(this.host,'imagesReutilisees');}
        }
        if(!entree){
            const plan=this.planifier(nom,atlas,texte,taille,tracking,ctx,reglage.baselineEm);
            if(!plan){ // Ne jamais supprimer des glyphes manquants.
                const identifiant=nom+':'+t.name+':glyphes';
                if(cfg.mode==='msdf'&&!this.replisSignales.has(identifiant)){
                    this.replisSignales.add(identifiant);console.warn(`[MSDF] Repli Canvas : ${nom} / ${t.name} (glyphe non couvert)`);
                }
                return false;
            }
            if(!plan.glyphes.length)return true;
            const image=this.rendu.dessiner(atlas,plan.glyphes,plan.bornes,params,couleur);if(!image)return false;
            compterMSDF(this.host,'rendusGPU');
            entree={image,bornes:plan.bornes,largeur:plan.largeur,taille,groupe};this.memoriser(cle,entree);
        }
        const largeur=entree.largeur*echelle;
        const largeurAlignement=(t.metadata?.iconeEnLigne||tracking===0)&&Number.isFinite(largeurOriginale)?largeurOriginale:largeur;
        let x=m.left;
        if(t.textHorizontalAlignment===1)x+=m.width-largeurAlignement;
        else if(t.textHorizontalAlignment!==0)x+=(m.width-largeurAlignement)/2;
        // Même composition et même clipping que le TextBlock Canvas. Conserver notamment
        // l’ombre de Réinitialiser sans l’incorporer dans l’atlas ni modifier le JSON.
        ctx.save();
        try{
            if(t.shadowBlur||t.shadowOffsetX||t.shadowOffsetY){
                const echelle=Number(t.host?.idealRatio)||1;
                ctx.shadowColor=t.shadowColor;ctx.shadowBlur=Number(t.shadowBlur)||0;
                ctx.shadowOffsetX=(Number(t.shadowOffsetX)||0)*echelle;
                ctx.shadowOffsetY=(Number(t.shadowOffsetY)||0)*echelle;
            }
            const b=entree.bornes;
            if(echelle===1)ctx.drawImage(entree.image,x+b.left,y+b.top);
            else ctx.drawImage(entree.image,x+b.left*echelle,y+b.top*echelle,b.width*echelle,b.height*echelle);
        }finally{ctx.restore();}
        const etat=estGrasMSDF(t)?'gras':'normal',identifiant=nom+':'+etat;
        if(cfg.mode==='msdf'&&!this.rendusConfirmes.has(identifiant)){
            this.rendusConfirmes.add(identifiant);console.info(`[MSDF] Rendu actif : ${nom} / ${etat}, seuil ${seuil.toFixed(2)} (premier contrôle : ${t.name})`);
        }
        return true;
    }
    detruire(){if(this.ferme)return;this.ferme=true;document.fonts?.removeEventListener?.('loadingdone',this.invaliderPolices);this.cache.clear();this.plans.clear();this.atlas.clear();this.octets=0;this.revision++;this.rendu.detruire();}
}

/** Point de délégation unique appelé par le rendu TextBlock déjà personnalisé. */
export function essayerRenduMSDF(t,texte,largeurOriginale,y,ctx){
    if(!estTextePiloteMSDF(t)||!t.host)return false;
    const host=t.host;
    if(!services.has(host)){
        try{services.set(host,new ServiceRenduMSDFGUI(host));}
        catch(e){services.set(host,null);if(cfg.mode==='msdf')console.warn('[MSDF] WebGL indisponible, Canvas conservé',e);}
    }
    const service=services.get(host);if(!service)return false;
    try{const ok=service.dessiner(t,texte,largeurOriginale,y,ctx);if(!ok)compterMSDF(host,'replisCanvas');return ok;}
    catch(e){if(!service.erreurDessinSignalee){service.erreurDessinSignalee=true;service.signaler('dessin',e);}return false;}
}
