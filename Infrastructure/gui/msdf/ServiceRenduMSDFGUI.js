import { configurationRenduMSDF as cfg } from '../../../Configuration/configurationRenduMSDF.js';
import { constantesInterface } from '../../../Configuration/constantesInterface.js';
import { graphemesTexte } from '../../../Domain/interface/EspacementGrasProportionnel.js';
import { RenduLigneMSDF } from './RenduLigneMSDF.js';

const textesCanvas=new Set([
    ...cfg.textesCanvas,
    ...(constantesInterface.flechesNavigation?.noms??[]),
    ...(constantesInterface.stylesComposants?.boutonFermeture?.nomsTextesIcones??[])
]);
const services=new WeakMap();
const animations=new WeakMap();
const perf=cfg.performance;
const creerStats=()=>({imagesExactes:0,imagesReutilisees:0,rendusGPU:0,replisCanvas:0,
    imagesEspacement:0,planchesGlyphesCalculees:0,planchesGlyphesReutilisees:0,gabaritsCalcules:0,gabaritsReutilises:0,
    plansCalcules:0,plansReutilises:0,dispositions:0,mesuresCalculees:0,mesuresReutilisees:0,
    imagesAnimation:0,tempsAnimationTotalMs:0,tempsImageMaxMs:0});
function animationPour(host){
    if(!animations.has(host))animations.set(host,{types:new Set(),precedent:null,stats:creerStats()});
    return animations.get(host);
}
export function compterMSDF(host,nom,n=1){
    if(perf.diagnostic&&host){const stats=animationPour(host).stats;stats[nom]=(stats[nom]??0)+n;}
}
export function commencerAnimationMSDF(host,type="zoom"){
    if(!host||cfg.mode==='canvas')return;
    const a=animationPour(host);if(!a.types.size)a.precedent=null;a.types.add(type);
}
export function noterImageAnimationMSDF(host,instant){
    if(!perf.diagnostic||!host||cfg.mode==='canvas')return;
    const a=animationPour(host);
    if(a.precedent!==null&&instant!==a.precedent){const dt=Math.max(0,instant-a.precedent);a.stats.imagesAnimation++;a.stats.tempsAnimationTotalMs+=dt;a.stats.tempsImageMaxMs=Math.max(a.stats.tempsImageMaxMs,dt);}
    a.precedent=instant;
}
export function terminerAnimationMSDF(host,type="zoom"){
    if(!host)return;
    const a=animations.get(host);if(!a?.types.delete(type))return;
    if(!a.types.size)a.precedent=null;
    // Le prochain dessin doit être exact même si les dimensions sont déjà à la cible.
    host.markAsDirty?.();
    for(const t of host.getDescendants?.()??[])if(typeof t._drawText==='function'&&estTexteEligibleMSDF(t))t._markAsDirty?.();
}
function espacementAnime(host){return perf.reutiliserGlyphesPendantEspacement&&animations.get(host)?.types.has("espacement");}
export function revisionMesuresMSDF(host){return services.get(host)?.revision??0;}
export function diagnosticMSDF(host,reinitialiser=false){
    if(!host)return null;
    const a=animationPour(host),service=services.get(host),s={...a.stats};
    const moyenne=s.imagesAnimation?s.tempsAnimationTotalMs/s.imagesAnimation:null;
    const atlasOctets = [...(service?.atlas.values()??[])].reduce((n,a)=>n+a.width*a.height*4,0);
    const resultat={...s,etatContexte:service?.etatContexte??(services.has(host)?'indisponible':'non initialise'),
        etatsAtlas:{...service?.etats},atlasMioEstimes:atlasOctets/1048576,
        tamponWebGLMioEstimes:service?.etatContexte==='actif'?service.rendu.canvas.width*service.rendu.canvas.height*4/1048576:0,
        tempsImageMoyenMs:moyenne,fpsAnimationEstimes:moyenne>0?1000/moyenne:null,
        entreesCache:service?.cache.size??0,cacheMio:(service?.octets??0)/1048576,
        plansCache:service?.plans.size??0,gabaritsCache:service?.gabarits.size??0,
        planchesGlyphesCache:service?.planches.size??0,cacheGlyphesMio:(service?.octetsGlyphes??0)/1048576,
        tamponCompositionMio:service?.composition?service.composition.width*service.composition.height*4/1048576:0,redimensionnementsWebGL:service?.rendu.redimensionnements??0,
        tamponWebGL:service?`${service.rendu.canvas.width} x ${service.rendu.canvas.height}`:null};
    if(reinitialiser){a.stats=creerStats();if(service)service.rendu.redimensionnements=0;}
    return resultat;
}
// La taille est la seule propriété typographique que l'on peut approximer pendant le zoom.
// Ne jamais réutiliser une image d'une autre famille, graisse, couleur, tracking ou seuil.
export function policeSansTaille(font){return String(font).replace(/\b\d+(?:\.\d+)?px(?=\s|\/)/,'{taille}');}

// Éligibilité indépendante du contenu courant et de la police : un texte dynamique
// peut changer de valeur ou de famille après son installation.
export function estTexteEligibleMSDF(t){
    return !!t && (cfg.mode==='msdf'||cfg.mode==='auto')
        && (!t.getClassName || t.getClassName()==='TextBlock')
        && !textesCanvas.has(t.name)
        && t.metadata?.nePasMSDF!==true
        && t.metadata?.nePasAccessibilite!==true
        && t.parent?.metadata?.estBoutonLoupe3D!==true;
}
function contenuCompatible(texte){
    const s=String(texte??'').trim();
    if(!s)return false;
    // Les commandes +/− restent des textes, les pictogrammes isolés restent natifs.
    return !/^[\p{P}\p{S}\s]+$/u.test(s)||/^[+\-−%]+$/.test(s);
}

function policePour(t){
    const nom=String(t.fontFamily||'').trim().split(',')[0].replace(/^['"]|['"]$/g,'').trim().toLowerCase();
    return Object.keys(cfg.polices).find(p=>p.toLowerCase()===nom||(p==='Liberation'&&nom==='liberation sans'));
}
async function chargerImage(url, signal){
    const image=new Image();
    await new Promise((ok,ko)=>{
        const terminer = erreur => {
            image.onload = null; image.onerror = null;
            signal.removeEventListener('abort',annuler);
            if(erreur)ko(erreur);else ok();
        };
        const annuler = () => terminer(signal.reason);
        if(signal.aborted){annuler();return;}
        signal.addEventListener('abort',annuler,{once:true});
        image.onload=()=>terminer();
        image.onerror=()=>terminer(new Error('PNG MSDF introuvable : '+url));
        image.src=url;
    });
    return image;
}
async function chargerAtlas(rendu,reglage,signal){
    const url=new URL(reglage.atlas,cfg.dossierAtlas);
    const rep=await fetch(url,{signal});if(!rep.ok)throw new Error(`${rep.status} : ${url}`);
    const d=await rep.json();
    const w=Number(d.common?.scaleW),h=Number(d.common?.scaleH),base=Number(d.common?.base),taille=Math.abs(Number(d.info?.size)),range=Number(d.distanceField?.distanceRange);
    if(d.pages?.length!==1||d.distanceField?.fieldType!=='msdf'||!(w>0&&h>0&&taille>0&&range>0&&Number.isFinite(base))||!Array.isArray(d.chars))throw new Error('Atlas MSDF BMFont invalide : '+url);
    const image=await chargerImage(new URL(d.pages[0],url),signal);
    signal.throwIfAborted();
    if(image.width!==w||image.height!==h)throw new Error('Dimensions PNG / JSON incohérentes : '+url);
    return {width:w,height:h,base,taille,range,glyphes:new Map(d.chars.map(g=>[g.id,g])),texture:rendu.creerTexture(image)};
}

// Les positions horizontales utilisent exactement les avances Canvas
// déjà utilisées par les services de disposition et la réservation de l'icône en ligne.
// Les contours sont exclusivement reconstruits par le shader MSDF.
export function disposerGlyphesMSDF(atlas,texte,taille,tracking,ctx,baselineEm=0,sansCrenage=false){
    const glyphes=[],s=taille/atlas.taille,chars=graphemesTexte(texte);
    let avance=0,prefixe='';
    const largeurs=new Map();
    const mesurer=c=>{if(!largeurs.has(c))largeurs.set(c,ctx.measureText(c).width);return largeurs.get(c);};
    for(const [index,c] of chars.entries()){
        const n=c.normalize('NFC');
        if(Array.from(n).length!==1)return null;
        const g=atlas.glyphes.get(n.codePointAt(0));if(!g)return null;
        const largeur=mesurer(c);
        const x=tracking>0||sansCrenage?avance:mesurer(prefixe+c)-largeur;
        if(g.width>0&&g.height>0){
            const left=x+g.xoffset*s,top=(g.yoffset-atlas.base)*s+baselineEm*taille;
            glyphes.push({id:g.id,index,left,top,right:left+g.width*s,bottom:top+g.height*s,u:g.x/atlas.width,v:g.y/atlas.height,ur:(g.x+g.width)/atlas.width,vb:(g.y+g.height)/atlas.height});
        }
        avance+=largeur+taille*tracking;prefixe+=c;
    }
    const largeur=tracking>0||sansCrenage?chars.reduce((total,c)=>total+mesurer(c),0)+Math.max(0,chars.length-1)*taille*tracking:mesurer(String(texte??''));
    return finaliserPlan(glyphes,largeur,chars.length);
}
function finaliserPlan(glyphes,largeur,nombre){
    if(!glyphes.length)return {glyphes,bornes:null,largeur,nombre};
    const left=Math.floor(Math.min(...glyphes.map(g=>g.left)))-1,top=Math.floor(Math.min(...glyphes.map(g=>g.top)))-1;
    const right=Math.ceil(Math.max(...glyphes.map(g=>g.right)))+1,bottom=Math.ceil(Math.max(...glyphes.map(g=>g.bottom)))+1;
    if(![left,top,right,bottom].every(Number.isFinite)||right<=left||bottom<=top)return null;
    return {glyphes,bornes:{left,top,width:right-left,height:bottom-top},largeur,nombre};
}

// Un gabarit sans crénage garde les avances Canvas à taille constante.
// Le tracking ne change que les positions : pas de nouvelle mesure des caractères.
export function appliquerTrackingMSDF(gabarit,taille,tracking){
    if(!gabarit)return null;
    const ecart=taille*tracking;
    return finaliserPlan(gabarit.glyphes.map(g=>({...g,left:g.left+g.index*ecart,right:g.right+g.index*ecart})),
        gabarit.largeur+Math.max(0,gabarit.nombre-1)*ecart,gabarit.nombre);
}

// Planche de glyphes isolés : pas de découpe d’une ligne existante (risque de
// chevauchement). Les marges transparentes séparent les rectangles échantillonnés.
export function preparerPlancheMSDF(atlas,taille,maxW,maxH){
    const s=taille/atlas.taille, marge=2, glyphes=[], cases=new Map();
    const largeurCible=Math.min(maxW,Math.max(256,Math.ceil(Math.sqrt(atlas.glyphes.size)*taille*1.35)));
    let x=0,y=0,ligne=0,largeur=0;
    for(const g of atlas.glyphes.values()){
        if(!(g.width>0&&g.height>0))continue;
        const w=g.width*s,h=g.height*s, cw=Math.ceil(w)+2*marge,ch=Math.ceil(h)+2*marge;
        if(cw>maxW||ch>maxH)return null;
        if(x>0&&x+cw>largeurCible){x=0;y+=ligne;ligne=0;}
        if(y+ch>maxH)return null;
        const left=x+marge,top=y+marge;
        glyphes.push({left,top,right:left+w,bottom:top+h,u:g.x/atlas.width,v:g.y/atlas.height,ur:(g.x+g.width)/atlas.width,vb:(g.y+g.height)/atlas.height});
        cases.set(g.id,{x,y,w:cw,h:ch,largeurGlyphe:w,hauteurGlyphe:h,marge});
        x+=cw;ligne=Math.max(ligne,ch);largeur=Math.max(largeur,x);
    }
    const hauteur=y+ligne;
    if(!glyphes.length||largeur*hauteur>8*1024*1024)return null;
    return {glyphes,cases,bornes:{left:0,top:0,width:largeur,height:hauteur}};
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
export function mesurerDebordementMSDF(t,texte,ctx,options={}){
    if(!estTexteEligibleMSDF(t)||!styleCompatible(t)||!contenuCompatible(texte)||!ctx?.measureText)return null;
    const service=services.get(t.host),nom=policePour(t),atlas=service?.atlas.get(nom),reglage=cfg.polices[nom];
    if(!atlas||!reglage||service.ferme||service.etatContexte!=='actif'||service.rendu.gl.isContextLost())return null;
    const taille=options.taille??Number(t.fontSizeInPixels),tracking=Math.max(0,options.tracking??(Number(t.metadata?.trackingGrasRatio)||0));
    if(!(taille>0))return null;
    const plan=service.planifier(nom,atlas,texte,taille,tracking,ctx,reglage.baselineEm);
    if(!plan?.bornes)return null;
    const b=plan.bornes;
    return { largeur:plan.largeur, gauche:Math.max(0,-b.left),droite:Math.max(0,b.left+b.width-plan.largeur),
        ascent:Math.max(0,-b.top),descent:Math.max(0,b.top+b.height) };
}

class ServiceRenduMSDFGUI {
    constructor(host){
        this.host=host;this.atlas=new Map();this.cache=new Map();this.plans=new Map();this.gabarits=new Map();this.planches=new Map();this.octetsGlyphes=0;this.composition=null;this.revision=0;this.octets=0;this.couleurs=new Map();this.etats={};this.rendusConfirmes=new Set();this.replisSignales=new Set();this.ferme=false;
        this.rendu=new RenduLigneMSDF();
        this.ctxCouleur=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        if(!this.ctxCouleur){this.rendu.detruire();throw new Error('Canvas 2D indisponible');}
        this.ctxCouleur.canvas.width=this.ctxCouleur.canvas.height=1;
        this.etatContexte = 'actif';
        this.chargement = null;
        this.invaliderPolices = () => {
            if (this.ferme) return;
            this.viderCaches();
            this.invalider();
        };
        this.perteContexte = evenement => {
            // Autoriser la restauration WebGL. Pendant la perte, toutes les lignes
            // reviennent en Canvas, sans utiliser d'anciennes images mises en cache.
            evenement.preventDefault();
            if (this.ferme || this.etatContexte !== 'actif') return;
            this.etatContexte = 'perdu';
            this.chargement?.abort();
            this.rendu.detruire(false);
            this.atlas.clear();
            for (const nom of Object.keys(cfg.polices)) this.etats[nom] = 'indisponible';
            this.viderCaches();
            this.signaler('contexte WebGL perdu', 'rendu Canvas temporaire');
            this.invalider();
        };
        this.restaurerContexte = () => {
            if (this.ferme || this.etatContexte !== 'perdu') return;
            try {
                // Les anciens objets WebGL sont invalides : recréer le programme,
                // le tampon et les atlas sur le contexte restauré.
                this.rendu = new RenduLigneMSDF(this.rendu.canvas);
                this.etatContexte = 'actif';
                this.rendusConfirmes.clear();
                this.erreurDessinSignalee = false;
                this.chargerAtlas();
            } catch (e) {
                this.etatContexte = 'erreur';
                this.signaler('restauration WebGL', e);
            }
            this.invalider();
        };
        host.onDisposeObservable?.addOnce?.(()=>this.detruire());
        document.fonts?.addEventListener?.('loadingdone',this.invaliderPolices);
        this.rendu.canvas.addEventListener('webglcontextlost',this.perteContexte);
        this.rendu.canvas.addEventListener('webglcontextrestored',this.restaurerContexte);
        if(perf.diagnostic){
            this.diagnostic = (reinitialiser=false)=>diagnosticMSDF(host,reinitialiser);
            globalThis.diagnosticMSDF = this.diagnostic;
        }
        this.chargerAtlas();
    }
    chargerAtlas() {
        this.chargement?.abort();
        const chargement = this.chargement = new AbortController();
        const rendu = this.rendu;
        for (const [nom,reglage] of Object.entries(cfg.polices)) {
            this.etats[nom] = 'chargement';
            chargerAtlas(rendu,reglage,chargement.signal).then(a=>{
                if(this.ferme||chargement.signal.aborted)return;
                this.atlas.set(nom,a);this.etats[nom]='pret';this.revision++;this.invalider();
            }).catch(e=>{
                if(this.ferme||chargement.signal.aborted)return;
                this.etats[nom]='erreur';this.signaler(nom,e);this.invalider();
            });
        }
    }
    viderCaches() {
        this.cache.clear();this.plans.clear();this.gabarits.clear();this.planches.clear();
        this.octetsGlyphes=0;this.composition=null;this.octets=0;this.revision++;
    }
    signaler(nom,e){if(cfg.mode==='msdf')console.warn('[MSDF] Repli Canvas : '+nom,e);}
    invalider(){this.host.markAsDirty?.();for(const t of this.host.getDescendants?.()??[])if(typeof t._drawText==='function'&&estTexteEligibleMSDF(t))t._markAsDirty?.();}
    couleur(style){
        if(typeof style!=='string')return null;
        if(this.couleurs.has(style))return this.couleurs.get(style);
        const ctx=this.ctxCouleur;ctx.clearRect(0,0,1,1);ctx.fillStyle='#000';ctx.fillStyle=style;ctx.fillRect(0,0,1,1);
        const valeur=Array.from(ctx.getImageData(0,0,1,1).data,x=>x/255);
        if(this.couleurs.size>=64)this.couleurs.clear();this.couleurs.set(style,valeur);return valeur;
    }
    planifier(nom,atlas,texte,taille,tracking,ctx,baselineEm){
        const base=[nom,texte,taille,ctx.font,ctx.fontKerning,ctx.letterSpacing,ctx.wordSpacing,baselineEm];
        if(espacementAnime(this.host)&&tracking>0){
            const k=JSON.stringify(base);
            let gabarit=this.gabarits.get(k);
            if(this.gabarits.has(k)){
                this.gabarits.delete(k);this.gabarits.set(k,gabarit);compterMSDF(this.host,'gabaritsReutilises');
            }else{
                gabarit=disposerGlyphesMSDF(atlas,texte,taille,0,ctx,baselineEm,true);
                if(this.gabarits.size>=perf.maximumMesures)this.gabarits.delete(this.gabarits.keys().next().value);
                this.gabarits.set(k,gabarit);compterMSDF(this.host,'gabaritsCalcules');
            }
            return appliquerTrackingMSDF(gabarit,taille,tracking);
        }
        const cle=JSON.stringify([...base,tracking]);
        if(this.plans.has(cle)){
            const plan=this.plans.get(cle);this.plans.delete(cle);this.plans.set(cle,plan);
            compterMSDF(this.host,'plansReutilises');return plan;
        }
        compterMSDF(this.host,'plansCalcules');
        const plan=disposerGlyphesMSDF(atlas,texte,taille,tracking,ctx,baselineEm);
        if(this.plans.size>=perf.maximumMesures)this.plans.delete(this.plans.keys().next().value);
        this.plans.set(cle,plan);return plan;
    }
    obtenirPlanche(nom,atlas,taille,params,couleur){
        const groupe=JSON.stringify([nom,params,couleur]),cle=JSON.stringify([groupe,taille]);
        let entree=this.planches.get(cle),cleRetenue=cle;
        if(!entree&&perf.reutiliserPendantAnimation&&animations.get(this.host)?.types.has('zoom')){
            let distance=Infinity;
            for(const [k,e] of this.planches){
                const ratio=taille/e.taille,ecart=Math.abs(Math.log(ratio));
                if(e.groupe!==groupe||ratio>perf.ratioMaximumReutilisation||ratio<1/perf.ratioMaximumReutilisation||ecart>=distance)continue;
                entree=e;cleRetenue=k;distance=ecart;
            }
        }
        if(entree){this.planches.delete(cleRetenue);this.planches.set(cleRetenue,entree);compterMSDF(this.host,'planchesGlyphesReutilisees');return entree;}
        const plan=preparerPlancheMSDF(atlas,taille,this.rendu.maxW,this.rendu.maxH);
        if(!plan)return null;
        const octets=plan.bornes.width*plan.bornes.height*4;
        if(octets>perf.maximumOctetsGlyphes)return null;
        const image=this.rendu.dessiner(atlas,plan.glyphes,plan.bornes,params,couleur);if(!image)return null;
        compterMSDF(this.host,'rendusGPU');compterMSDF(this.host,'planchesGlyphesCalculees');
        while(this.planches.size&&this.octetsGlyphes+octets>perf.maximumOctetsGlyphes){
            const k=this.planches.keys().next().value;this.octetsGlyphes-=this.planches.get(k).octets;this.planches.delete(k);
        }
        entree={image,cases:plan.cases,taille,groupe,octets};this.planches.set(cle,entree);this.octetsGlyphes+=octets;return entree;
    }
    composerEspacement(nom,atlas,plan,taille,params,couleur){
        const b=plan.bornes;if(!b||b.width*b.height>8*1024*1024)return null;
        const planche=this.obtenirPlanche(nom,atlas,taille,params,couleur);if(!planche)return null;
        if(plan.glyphes.some(g=>!planche.cases.has(g.id)))return null;
        // Un seul dessin dans le GUI, comme pour le rendu exact : alpha et ombre
        // restent appliqués à la ligne entière, même si deux glyphes se chevauchent.
        const canvas=this.composition??=document.createElement('canvas');
        let w=Math.max(canvas.width,Math.ceil(b.width/128)*128),h=Math.max(canvas.height,Math.ceil(b.height/32)*32);
        if(w*h>8*1024*1024){w=b.width;h=b.height;}
        if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
        const c=canvas.getContext('2d');if(!c)return null;
        c.clearRect(0,0,b.width,b.height);
        const echelle=taille/planche.taille;
        for(const g of plan.glyphes){
            const r=planche.cases.get(g.id);
            c.drawImage(planche.image,r.x,r.y,r.w,r.h,g.left-b.left-r.marge*echelle,g.top-b.top-r.marge*echelle,r.w*echelle,r.h*echelle);
        }
        compterMSDF(this.host,'imagesEspacement');
        return {image:canvas,bornes:b,largeur:plan.largeur,taille,compose:true};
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
        if(this.ferme||this.etatContexte!=='actif'||this.rendu.gl.isContextLost()||!ctx?.measureText||!Number.isFinite(y))return false;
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
        else if(espacementAnime(this.host)){
            const plan=this.planifier(nom,atlas,texte,taille,tracking,ctx,reglage.baselineEm);
            if(plan&&!plan.glyphes.length)return true;
            if(plan)entree=this.composerEspacement(nom,atlas,plan,taille,params,couleur);
        }
        if(!entree&&perf.reutiliserPendantAnimation&&animations.get(this.host)?.types.has("zoom")){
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
                    if(this.replisSignales.size>=128)this.replisSignales.delete(this.replisSignales.values().next().value);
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
            if(entree.compose)ctx.drawImage(entree.image,0,0,b.width,b.height,x+b.left,y+b.top,b.width,b.height);
            else if(echelle===1)ctx.drawImage(entree.image,x+b.left,y+b.top);
            else ctx.drawImage(entree.image,x+b.left*echelle,y+b.top*echelle,b.width*echelle,b.height*echelle);
        }finally{ctx.restore();}
        const etat=estGrasMSDF(t)?'gras':'normal',identifiant=nom+':'+etat;
        if(cfg.mode==='msdf'&&!this.rendusConfirmes.has(identifiant)){
            this.rendusConfirmes.add(identifiant);console.info(`[MSDF] Rendu actif : ${nom} / ${etat}, seuil ${seuil.toFixed(2)} (premier contrôle : ${t.name})`);
        }
        return true;
    }
    detruire() {
        if(this.ferme)return;
        this.ferme=true;
        this.chargement?.abort();
        document.fonts?.removeEventListener?.('loadingdone',this.invaliderPolices);
        this.rendu.canvas.removeEventListener?.('webglcontextlost',this.perteContexte);
        this.rendu.canvas.removeEventListener?.('webglcontextrestored',this.restaurerContexte);
        if(this.diagnostic && globalThis.diagnosticMSDF===this.diagnostic)delete globalThis.diagnosticMSDF;
        this.viderCaches();this.atlas.clear();this.couleurs.clear();
        this.rendu.detruire();
        // Le contexte peut avoir été perdu avant la destruction. La référence au
        // service fermé ne doit pas empêcher le ramassage de ses ressources.
        animations.delete(this.host);
        services.set(this.host,null);
    }
}

/** Point de délégation unique appelé par le rendu TextBlock déjà personnalisé. */
export function essayerRenduMSDF(t,texte,largeurOriginale,y,ctx){
    if(!estTexteEligibleMSDF(t)||!t.host||!contenuCompatible(texte)||!styleCompatible(t)||!policePour(t))return false;
    const host=t.host;
    if(!services.has(host)){
        try{services.set(host,new ServiceRenduMSDFGUI(host));}
        catch(e){services.set(host,null);if(cfg.mode==='msdf')console.warn('[MSDF] WebGL indisponible, Canvas conservé',e);}
    }
    const service=services.get(host);if(!service)return false;
    try{const ok=service.dessiner(t,texte,largeurOriginale,y,ctx);if(!ok)compterMSDF(host,'replisCanvas');return ok;}
    catch(e){if(!service.erreurDessinSignalee){service.erreurDessinSignalee=true;service.signaler('dessin',e);}return false;}
}
