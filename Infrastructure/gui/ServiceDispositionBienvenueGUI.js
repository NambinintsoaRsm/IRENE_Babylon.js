import { constantesInterface } from "../../Configuration/constantesInterface.js";
import { mesurerTexteAvecEspacement, ratioEspacementGras } from "../../Domain/interface/EspacementGrasProportionnel.js";
import { disposerLignesAvecIcone, reservationIconeEnLigne } from "./ServiceTexteAvecIconeGUI.js";
import { decouperTexteEnLigne } from "./ServicePositionnementEnLigneGUI.js";

const fraction = v => parseFloat(v) / 100;
const borne = (v, min, max) => Math.min(max, Math.max(min, v));
const px = v => `${v}px`;
const pct = v => `${v * 100}%`;
const melanger = (a,b,t) => a+(b-a)*t;

/** Réserve de chaque côté une demi-hauteur de police pour les débords de
 * glyphes et les arrondis du rendu. La même découpe sert au layout et au dessin. */
export function disposerLignesImportation({texte, largeur, taille, mesurer}) {
    const marge = Math.max(2, taille * .5);
    const utile = Math.max(1, largeur - 2 * marge);
    return decouperTexteEnLigne(texte, utile, mesurer).map(text => ({text, width: mesurer(text)}));
}

// Distribuer le surplus sans jamais réduire les hauteurs nécessaires.
export function repartirLignes(minima, hauteur, references) {
    const somme = minima.reduce((a,b)=>a+b,0);
    const surplus = Math.max(0, hauteur-somme);
    const poids = references.map((r,i)=>Math.max(0,r*hauteur-minima[i]));
    const total = poids.reduce((a,b)=>a+b,0);
    const dimensions = minima.map((m,i)=>m+surplus*(total ? poids[i]/total : references[i]));
    const reel = dimensions.reduce((a,b)=>a+b,0);
    return { lignes: dimensions.map(d=>d/reel), requise:somme, limiteAtteinte:somme>hauteur };
}

/** Disposition du panneau existant : aucun nouveau contrôle, aucun changement de parent. */
class DispositionPanneauAccueilGUI {
    constructor({etatApplication, serviceStyleInterfaceGUI, prefixe="Bienv"}) {
        this.avecIcone=prefixe==="Bienv";
        this.etat=etatApplication;
        this.style=serviceStyleInterfaceGUI;
        this.texture=etatApplication.gui.advancedTexture;
        const trouver=n=>this.texture.getControlByName(n);
        this.panneau=trouver(`${prefixe}Rect`);
        this.grille=trouver(`${prefixe}MainGrid`);
        this.titre=trouver(`${prefixe}MainTxtTop`);
        this.message=trouver(`${prefixe}MainTxtBot`);
        this.fermer=trouver(`${prefixe}FermBtn`);
        this.croix=trouver(`${prefixe}FermBtnIco`);
        if (![this.panneau,this.grille,this.titre,this.message,this.fermer,this.croix].every(Boolean)) return;
        this.ctx=document.createElement("canvas").getContext("2d");
        const f=this.fermer, t=this.titre;
        this.base={largeur:this.panneau.width, hauteur:this.panneau.height, left:this.panneau.left,
            lignes:[0,1,2].map(i=>this.grille.getRowDefinition(i).value),
            cote:f._width?.isPixel ? f._width.value : parseFloat(f.width),
            largeurFermer:f.width, hauteurFermer:f.height,
            titre:{width:t.width,height:t.height,top:t.top,textWrapping:t.textWrapping,verticalAlignment:t.verticalAlignment},
            message:{width:this.message.width,height:this.message.height, paddingTop:this.message.paddingTop,textWrapping:this.message.textWrapping}};
        this.courant={w:fraction(this.base.largeur),h:fraction(this.base.hauteur),lignes:[...this.base.lignes],cote:this.base.cote,
            titreH:fraction(this.base.titre.height),titreTop:fraction(this.base.titre.top),texteW:1};
        this.decoupeTitreOriginale=t._breakLines;
        this.decoupeTitrePropre=Object.prototype.hasOwnProperty.call(t,"_breakLines");
        this.cellules=[this.fermer,this.titre,this.message].map(c=>{
            const cellule=this.grille.getChildCellInfo(c);
            return Number(String(cellule).split(":")[0]);
        });
        if(this.cellules.join(",")!=="0,1,2") {
            this.diagnostic={erreur:"Cellules de bienvenue inattendues",cellules:this.cellules};
            this.base=null;return;
        }
        // ImpoRect nécessite un retour à la ligne fiable même à 100 % :
        // ne pas dépendre du déclenchement de la disposition agrandie.
        this.decoupesImportation = new Map();
        if (!this.avecIcone) this.installerDecoupesImportation();
        this.surResize=()=>{clearTimeout(this.timer);this.timer=setTimeout(()=>this.actualiser(this.parametres,{animer:false}),80);};
        this.surPolices=()=>this.actualiser(this.parametres);
        globalThis.window?.addEventListener("resize",this.surResize);
        document.fonts?.addEventListener?.("loadingdone",this.surPolices);
        this.etat.scenes?.sceneGUI?.onDisposeObservable?.add?.(()=>this.detruire());
    }
    detruire(){
        globalThis.window?.removeEventListener("resize",this.surResize);
        document.fonts?.removeEventListener?.("loadingdone",this.surPolices);
        clearTimeout(this.timer);
        this.restaurerDecoupeTitre();
        for (const [t, {originale, propre}] of this.decoupesImportation ?? []) {
            if (propre) t._breakLines = originale;
            else delete t._breakLines;
        }
        this.decoupesImportation?.clear();
        if(this.frame!=null) cancelAnimationFrame(this.frame);
    }
    installerDecoupesImportation() {
        for (const t of [this.titre, this.message]) {
            if (this.decoupesImportation.has(t) || typeof t._breakLines !== "function") continue;
            const originale = t._breakLines;
            const propre = Object.prototype.hasOwnProperty.call(t, "_breakLines");
            this.decoupesImportation.set(t, {originale, propre});
            t._breakLines = function(largeur, hauteur, ctx) {
                if (!(largeur > 0) || !ctx?.measureText) return originale.call(this, largeur, hauteur, ctx);
                const taille = Number(this.fontSizeInPixels) || parseFloat(this.fontSize) || 18;
                const tracking = Number(this.metadata?.trackingGrasRatio) || 0;
                const mesurer = s => mesurerTexteAvecEspacement(ctx, s, tracking, taille);
                return disposerLignesImportation({texte: this.metadata?.texteOriginal ?? this.text, largeur, taille, mesurer});
            };
            t.textWrapping = BABYLON.GUI.TextWrapping.WordWrap;
            t._markAsDirty?.();
        }
    }
    installerDecoupeTitre(){
        if(this.decoupeInstallee)return;
        const originale=this.decoupeTitreOriginale;
        this.titre._breakLines=function(largeur,hauteur,ctx){
            if(!(largeur>0)||!ctx?.measureText)return originale.call(this,largeur,hauteur,ctx);
            const taille=Number(this.fontSizeInPixels)||parseFloat(this.fontSize)||18;
            const tracking=Number(this.metadata?.trackingGrasRatio)||0;
            const mesurer=s=>mesurerTexteAvecEspacement(ctx,s,tracking,taille);
            return disposerLignesAvecIcone({texte:this.metadata?.texteOriginal??this.text,largeur,mesurer,reservation:0,regle:null});
        };
        this.decoupeInstallee=true;
    }
    restaurerDecoupeTitre(){
        if(!this.decoupeInstallee)return;
        if(this.decoupeTitrePropre)this.titre._breakLines=this.decoupeTitreOriginale;
        else delete this.titre._breakLines;
        this.decoupeInstallee=false;
    }
    mesurer(t, largeur, parametres, avecIcone=false){
        const taille=Number(t.fontSizeInPixels)||parseFloat(t.fontSize)||18;
        const famille=String(t.fontFamily||"Arial");
        this.ctx.font=`${t.fontStyle||"normal"} ${t.fontWeight||"400"} ${taille}px ${famille.includes(",") ? famille : JSON.stringify(famille)}`;
        const meta=t.metadata??{};
        const tracking=Math.max(Number(meta.trackingGrasRatio)||0,(Number(meta.ratioEspacementBase)||0)+(parametres.espacementTexte===true?ratioEspacementGras(constantesInterface.espacementSupplementaire):0));
        const mesurer=s=>mesurerTexteAvecEspacement(this.ctx,s,tracking,taille);
        const texte=String(meta.texteOriginal??t.text??"").trim().replace(/\s+/g," ");
        const regle=avecIcone?(meta.iconeEnLigne??{mot:"avec",tailleRatio:1.05,espacementRatio:.25}):null;
        const marge=Math.max(8,taille*.13,Number(t.outlineWidth)||0);
        const disponible=Math.max(1,largeur-2*Math.max(2,Number(t.outlineWidth)||0));
        const lignes=this.avecIcone
            ? disposerLignesAvecIcone({texte,largeur:disponible,mesurer,reservation:reservationIconeEnLigne(regle,taille),regle})
            : disposerLignesImportation({texte,largeur:disponible,taille,mesurer});
        const m=this.ctx.measureText(texte);
        const pas=Math.max(taille*1.35,(m.fontBoundingBoxAscent||0)+(m.fontBoundingBoxDescent||0),(m.actualBoundingBoxAscent||0)+(m.actualBoundingBoxDescent||0));
        const espacement = this.avecIcone ? 0 : Math.max(0, parseFloat(t.lineSpacing) || 0) * (Number(this.texture.idealRatio) || 1);
        const hauteur=Math.max(1,lignes.length)*pas+Math.max(0,lignes.length-1)*espacement+2*marge+(regle?taille*.50:0);
        return {hauteur,lignes:lignes.length,largeurInsuffisante:lignes.some(l=>l.width>disponible)};
    }
    actualiser(parametres,{animer=true}={}){
        if(!this.base||!this.ctx||!parametres)return;
        this.parametres={...parametres};
        const {width:W,height:H}=this.texture.getSize();
        if(!(W>0&&H>0))return;
        const ratio=Number(this.texture.idealRatio)||1;
        const facteur=Math.max(1,(Number(parametres.pourcentageTexte)||100)/100);
        let defaut=facteur===1&&(parametres.police??constantesInterface.policeDefaut)===constantesInterface.policeDefaut&&parametres.espacementTexte!==true&&parametres.gras!==true&&(parametres.taillePolice??constantesInterface.taillePoliceDefaut)===constantesInterface.taillePoliceDefaut&&this.etat.accessibilite?.actif!==true;
        const w0=fraction(this.base.largeur),h0=fraction(this.base.hauteur);
        const bord=2*(Number(this.panneau.thickness)||0);
        const cote=this.base.cote*facteur;
        const maxH=Math.max(h0,.96-2*Math.abs(parseFloat(this.panneau.top)||0)*ratio/H);
        // Conserver l'ancrage horizontal existant. L'interaction avec les menus relève de 3.6.
        const maxW=Math.max(w0,.98-2*Math.abs(fraction(this.base.left)));
        const titreH0=fraction(this.base.titre.height),titreTop0=fraction(this.base.titre.top);
        const centreTitre0=titreTop0+titreH0/2;
        const paddingMessage=fraction(this.base.message.paddingTop);
        const evaluer=w=>{
            const interieur=Math.max(1,W*w-bord);
            // Marges physiques identiques pour les deux blocs, en plus du padding historique.
            const marge=Math.max(24*ratio,Math.max(Number(this.titre.fontSizeInPixels)||0,Number(this.message.fontSizeInPixels)||0)*.45);
            const texteW=borne(1-2*marge/interieur,.1,1);
            const titre=this.mesurer(this.titre,interieur*texteW* (this.avecIcone ? 1 : fraction(this.base.titre.width)),parametres);
            const message=this.mesurer(this.message,interieur*texteW*(this.avecIcone ? .98*.98 : fraction(this.base.message.width)),parametres,this.avecIcone);
            const espace=Math.max(16*ratio,Math.min(32*ratio,Number(this.titre.fontSizeInPixels)*.4));
            const minima=[cote*ratio+16*ratio,
                titre.hauteur+espace*2,
                (message.hauteur+espace)/(1-paddingMessage)];
            return {titre,message,texteW,minima,requise:minima.reduce((a,b)=>a+b,0)+bord,espace};
        };
        let w=w0,m=evaluer(w);
        // Le réglage typographique par défaut ne signifie pas que la fenêtre
        // est assez grande. Le panneau Import doit aussi s'adapter à 100 %.
        if (!this.avecIcone && defaut) {
            const interieurH = Math.max(1, h0 * H - bord);
            defaut = !m.titre.largeurInsuffisante && !m.message.largeurInsuffisante
                && m.titre.hauteur <= interieurH * this.base.lignes[1] * titreH0
                && m.minima.every((v,i) => v <= interieurH * this.base.lignes[i]);
        }
        if(!defaut){while(w<maxW-.0001&&(m.requise>maxH*H||m.titre.largeurInsuffisante||m.message.largeurInsuffisante)){w=Math.min(maxW,w+.02);m=evaluer(w);}}
        const h=defaut?h0:borne(m.requise/H,h0,maxH);
        const interieurH=Math.max(1,h*H-bord);
        const repartition=m.minima.every((v,i)=>v<=interieurH*this.base.lignes[i])
            ? {lignes:[...this.base.lignes],limiteAtteinte:false}
            : repartirLignes(m.minima,interieurH,this.base.lignes);
        const lignes=defaut?[...this.base.lignes]:repartition.lignes;
        const celluleTitre=Math.max(1,lignes[1]*interieurH);
        // Conserver la boîte et son centre d'origine tant qu'elle suffit.
        const titreH=defaut?titreH0:Math.min(1,Math.max(titreH0,m.titre.hauteur/celluleTitre));
        const titreTop=defaut?titreTop0:borne(centreTitre0-titreH/2,0,1-titreH);
        const cible={w:defaut?w0:w,h,lignes,cote:defaut?this.base.cote:cote,titreH,titreTop,texteW:defaut?1:m.texteW};
        this.diagnostic={facteur,largeur:cible.w*W,hauteur:cible.h*H,lignesTitre:m.titre.lignes,lignesMessage:m.message.lignes,hauteurRequise:m.requise,cellules:this.cellules,limiteAtteinte:!defaut&&(repartition.limiteAtteinte||m.titre.largeurInsuffisante||m.message.largeurInsuffisante)};
        // Le même réglage peut être envoyé plusieurs fois par le contrôleur.
        const signature=JSON.stringify([cible,defaut]);
        if(signature===this.signature&&animer)return;
        this.signature=signature;
        if(defaut&&!this.adapte)return;
        if(this.frame!=null)cancelAnimationFrame(this.frame);
        this.frame=null;
        if(!defaut){
            if(!this.adapte){
                this.autoFitInitial=[this.titre,this.message].map(t=>t.metadata?.nePasAutoFit);
                this.adapte=true;
            }
            for(const t of [this.titre,this.message]){
                t.metadata??={};t.metadata.nePasAutoFit=true;delete t.metadata.signatureAutoFit;
            }
            if(this.avecIcone) this.installerDecoupeTitre();
            this.titre.textWrapping=BABYLON.GUI.TextWrapping.WordWrap;
            this.titre.verticalAlignment=this.base.titre.verticalAlignment;
            this.message.paddingTop=this.base.message.paddingTop;
            if(!this.avecIcone)this.message.textWrapping=BABYLON.GUI.TextWrapping.WordWrap;
        }
        const debut={...this.courant,lignes:[...this.courant.lignes]};
        const appliquer=t=>{
            const c={w:melanger(debut.w,cible.w,t),h:melanger(debut.h,cible.h,t),cote:melanger(debut.cote,cible.cote,t),titreH:melanger(debut.titreH,cible.titreH,t),titreTop:melanger(debut.titreTop,cible.titreTop,t),texteW:melanger(debut.texteW,cible.texteW,t),lignes:debut.lignes.map((v,i)=>melanger(v,cible.lignes[i],t))};
            this.courant=c;
            this.panneau.width=pct(c.w);this.panneau.height=pct(c.h);
            c.lignes.forEach((v,i)=>this.grille.setRowDefinition(i,v,false));
            this.titre.width=pct(fraction(this.base.titre.width)*c.texteW);
            this.message.width=pct(fraction(this.base.message.width)*c.texteW);
            this.titre.height=pct(c.titreH);this.titre.top=pct(c.titreTop);
            this.fermer.width=px(c.cote);this.fermer.height=px(c.cote);
            this.texture.markAsDirty();
            if(t===1){
                if(defaut){
                    this.panneau.width=this.base.largeur;this.panneau.height=this.base.hauteur;
                    this.fermer.width=this.base.largeurFermer;this.fermer.height=this.base.hauteurFermer;
                    this.restaurerDecoupeTitre();
                    Object.assign(this.titre,this.base.titre);Object.assign(this.message,this.base.message);
                    [this.titre,this.message].forEach((t,i)=>{
                        if(this.autoFitInitial[i]===undefined)delete t.metadata.nePasAutoFit;
                        else t.metadata.nePasAutoFit=this.autoFitInitial[i];
                        delete t.metadata.signatureAutoFit;
                    });
                    this.adapte=false;
                }
                const ajuster=()=>this.style?.ajusterIconeFermeture(this.fermer,this.croix);
                if(typeof requestAnimationFrame==="function") requestAnimationFrame(()=>requestAnimationFrame(ajuster));else ajuster();
                this.etat.services?.texteResponsive?.planifierAjustement?.();
            }
        };
        if(!animer||typeof requestAnimationFrame!=="function"||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches){appliquer(1);return;}
        let origine;
        const etape=instant=>{origine??=instant;const t=borne((instant-origine)/200,0,1);appliquer(1-(1-t)**3);this.frame=t<1?requestAnimationFrame(etape):null;};
        this.frame=requestAnimationFrame(etape);
    }
}

/** Les deux étapes partagent le même algorithme, mais gardent leurs textes et
 * leurs références JSON. L'accueil seul réserve la place du pictogramme en ligne. */
export class ServiceDispositionBienvenueGUI {
    constructor(options) {
        this.bienvenue = new DispositionPanneauAccueilGUI(options);
        this.importation = new DispositionPanneauAccueilGUI({...options, prefixe: "Impo"});
    }
    actualiser(parametres, options) {
        this.bienvenue.actualiser(parametres, options);
        this.importation.actualiser(parametres, options);
    }
    get diagnostic() { return this.bienvenue.diagnostic; }
    detruire() {
        this.bienvenue.detruire();
        this.importation.detruire();
    }
}
