import { lireReferencePx, couleurCurseurFond, adaptationDispositionAccessGUI } from "../../Configuration/configurationDispositionAccessGUI.js";
import { mesurerTexteAvecEspacement } from "../../Domain/interface/EspacementGrasProportionnel.js";
import { decouperTexteEnLigne } from "./ServicePositionnementEnLigneGUI.js";
import { mesurerDebordementMSDF, revisionMesuresMSDF, compterMSDF } from "./msdf/ServiceRenduMSDFGUI.js";


/** Calcul pur en pixels de rendu : conserver la taille demandée, agrandir le cadre. */
export function calculerLargeurAccess({ proportionnelle, minimums, maximum }) {
    const requise = Math.max(proportionnelle, ...minimums, 1);
    return { requise, cible: Math.min(requise, maximum), limiteAtteinte: requise > maximum };
}

/** Décalage intérieur en pixels de rendu, avec la même portion apparente en haut et sur le côté. */
export function calculerAncrageAccess({parent, panneau, quitter, boutons, gauche, reference=0}) {
    const valide = m => m && [m.left,m.top,m.width,m.height].every(Number.isFinite) && m.width>0 && m.height>0;
    if (!valide(parent) || !valide(panneau) || !valide(quitter)) return Math.max(0,reference);
    const bord = gauche ? parent.left : parent.left+parent.width;
    const visibles = boutons.filter(m => valide(m) && m.left < parent.left+parent.width && m.left+m.width > parent.left);
    if (!visibles.length || quitter.left >= parent.left+parent.width || quitter.left+quitter.width <= parent.left) return Math.max(0,reference);
    const apparent = Math.min(quitter.height, Math.max(0,panneau.top-quitter.top));
    const externe = gauche ? Math.min(...visibles.map(m=>m.left)) : Math.max(...visibles.map(m=>m.left+m.width));
    return Math.max(0,Math.min(parent.width-1, (gauche ? externe-bord : bord-externe)+apparent));
}

/** Largeur de la rangée de commandes, en pixels de rendu. */
export function calculerLargeurCommandesAccess({largeurs, espacement, padding=0, reserve=0, ratio=1}) {
    const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
    const positif = v => Number.isFinite(v) ? Math.max(0,v) : 0;
    const total = largeurs.reduce((a,v)=>a+positif(v),0)
        + Math.max(0,largeurs.length-1)*positif(espacement)
        + positif(padding)+positif(reserve);
    return Math.ceil(total/r)*r;
}

/** Garder les réserves du JSON et ne jamais étirer la section TEXTE. */
export function repartirHauteursAccess(texte, base, lignes, minimum = 1) {
    const poids = lignes.slice(1).map(v => Math.max(0,v));
    const somme = lignes.reduce((a,b)=>a+Math.max(0,b),0) || 1;
    const autres = poids.map(v=>Math.max(minimum,base*v/somme));
    const reste = Math.max(0,base-texte-autres.reduce((a,b)=>a+b,0));
    const total = poids.reduce((a,b)=>a+b,0);
    return [texte,...autres.map((h,i)=>h+reste*(total ? poids[i]/total : 1/autres.length))];
}

/** Adaptation des grilles natives : aucune reconstruction ni modification typographique. */
export class ServiceDispositionAccessGUI {
    constructor({agrandissement, interrupteur}) {
        this.a=agrandissement; this.texture=agrandissement.texture;
        this.panneau=agrandissement.panneau; this.interrupteur=interrupteur;
        this.ctx=document.createElement("canvas").getContext("2d");
        this.trouver=n=>this.texture.getControlByName(n);
        this.cacheMesures=new WeakMap();
        this.ref=new Map(agrandissement.references.map(({c,props})=>[c.name,props]));
        this.grilles=new Map();
        const visite=c=>{
            if(c.rowCount && c.columnCount) this.grilles.set(c,{
                lignes:Array.from({length:c.rowCount},(_,i)=>{const d=c.getRowDefinition(i);return {v:d.value,px:d.isPixel};}),
                colonnes:Array.from({length:c.columnCount},(_,i)=>{const d=c.getColumnDefinition(i);return {v:d.value,px:d.isPixel};})
            });
            for(const x of c.children??[]) visite(x);
        }; visite(this.panneau);
        this.sections=["AccessScroTopGrid","AccessScroCouGrid","AccessScroBordGrid","AccessScroBotGrid"].map(this.trouver);
        this.hauteurInterrupteur=0;
        this.spacings=new Map(["AcScrToGrTopStPanRight","AcPoliCaraStaPan","AcScrToGrTopStPanLeft","AcEspaTextStaPan","AcGrasTextStaPan","AcGrandCurStaPan","AcLectVoStaPan"].map(n=>{const g=this.trouver(n);return [g,lireReferencePx(g,"spacing",0)];}));
        this.tailleReference=Number(this.trouver("AcScrToGrTopTxtMid")?.metadata?.tailleReferenceZoomPx)||lireReferencePx(this.trouver("AcScrToGrTopTxtMid"),"fontSize",45);
        this.ratioResetHauteur=parseFloat(this.trouver("AccesReintBtn")?.height)/100 || .7;
        this.ratioResetLargeur=parseFloat(this.trouver("AccesReintBtn")?.width)/100 || .95;
    }
    installer(){
        this.installerGradientFond();
        for(const n of ["AccesTitle","AccesReintBtnTxt"]){const t=this.trouver(n);if(t)this.installerDecoupe(t);}
        this.obsAvant=(this.texture.onBeginLayoutObservable??this.texture.onBeginRenderObservable)?.add(()=>this.actualiser());
        this.obs=this.panneau.onAfterDrawObservable?.add(()=>this.actualiser());
        document.fonts?.addEventListener?.("loadingdone",()=>{this.cacheMesures=new WeakMap();this.texture.markAsDirty?.();});
        this.actualiser();
    }
    gereDimension(){return false;}
    reserverInterrupteur(h){if(h>0&&Math.abs(h-this.hauteurInterrupteur)>.5){this.hauteurInterrupteur=h;this.texture.markAsDirty?.();}}
    dimension(c,p,defaut=0){return this.base(c?.name,p,defaut);}
    ligne(g,i,h,r){const d=g.getRowDefinition(i); const v=h/r; if(!d.isPixel||Math.abs(d.value-v)>.05)g.setRowDefinition(i,v,true);}
    colonne(g,i,v){const d=g.getColumnDefinition(i);if(d.isPixel||Math.abs(d.value-v)>1e-5)g.setColumnDefinition(i,v,false);}
    actualiser(){
        if(!this.ctx||this.panneau.isVisible===false||this.sections.some(x=>!x))return;
        compterMSDF(this.texture,'dispositions');
        // Résoudre les contrôles une seule fois par passe, sans conserver de références obsolètes.
        const controles=new Map();
        const c=n=>{if(!controles.has(n))controles.set(n,this.trouver(n));return controles.get(n);};
        const r=Number(this.texture.idealRatio)||1, cfg=adaptationDispositionAccessGUI;
        const panel=this.panneau._currentMeasure, parent=this.panneau.parent?._measureForChildren??this.panneau.parent?._currentMeasure;
        const disponible=parent?.width||this.texture.getSize?.().width;
        if(!(panel?.height>0&&disponible>0))return;
        const mesures=new Map();
        const m=t=>{if(!mesures.has(t))mesures.set(t,this.mesurer(t)??{largeur:0,hauteur:0,taille:0,lignes:()=>[""]});return mesures.get(t);};
        const mt=n=>m(c(n));
        const px=(n,p,d=0)=>this.base(n,p,d);
        const gap=cfg.ecartMinimalPx*r;
        const facteur=Math.max(1,mt("AcScrToGrTopTxtMid").taille/Math.max(1,this.tailleReference*r)||1);
        const echelle=k=>1+(facteur-1)*k;
        const esp=echelle(cfg.coefficientEspacements), marg=echelle(cfg.coefficientMarges);
        const sectionPad=g=>({x:(px(g.name,"paddingLeft")+px(g.name,"paddingRight"))*marg,y:(px(g.name,"paddingTop")+px(g.name,"paddingBottom"))*marg});
        const bar=(Number(c("AccessMainScroll")?.barSize)||0)*r;
        const extra=bar+2*r*(Number(this.panneau.thickness)||0)+2*r;
        const cmd=c("AcScrToGrTopStPanRight"), pol=c("AcPoliCaraStaPan");
        const commandNames=["AcMinusBtn","AcValTxt","AcPlusBtn"];
        const buttonSize=n=>{const b=c(n),t=b?.textBlock??b?.children?.find(x=>x.text!==undefined);const z=m(t);return {w:Math.max(px(n,"width"),z.largeur),h:Math.max(px(n,"height"),z.hauteur)};};
        const commandes=commandNames.map(n=>n==="AcValTxt"?{w:Math.max(px(n,"width"),mt(n).largeur),h:Math.max(px(n,"height"),mt(n).hauteur)}:buttonSize(n));
        const polices=["AcPoliCaraBtn","AcPoliCaraBtn1","AcPoliCaraBtn2","AcPoliCaraBtn3"].map(n=>({n,...buttonSize(n)}));
        const spacing=(g)=>Math.max(0,lireReferencePx(g,"spacing",0))*r;
        // Les espacements des StackPanels restent natifs : les références sont capturées une seule fois.
        
        for(const [g,v] of this.spacings)if(g&&Math.abs(g.spacing-v*esp)>.01)g.spacing=v*esp;
        // Les deux boutons circulaires gardent le même diamètre. Les dimensions
        // mesurées comprennent la marge typographique, mais pas leur bordure.
        const arrondir = v => Math.ceil(v / r) * r;
        const diametre = arrondir(Math.max(...[0,2].map(i => {
            const b = c(commandNames[i]);
            const bordure = 2 * Math.max(0, Number(b?.thickness) || 0) * r;
            const t = b?.textBlock ?? b?.children?.find(x=>x.text!==undefined);
            const z = m(t);
            return Math.max(commandes[i].w, commandes[i].h, z.largeur+bordure, z.hauteur+bordure);
        })));
        for (const i of [0,2]) commandes[i] = {w:diametre,h:diametre};
        commandes[1].w = arrondir(commandes[1].w);
        const cmdW = calculerLargeurCommandesAccess({
            largeurs: commandes.map(v=>v.w),
            espacement: Math.max(spacing(cmd), Number(cmd?.spacing)||0),
            padding: px(cmd?.name,"paddingLeft")+px(cmd?.name,"paddingRight"),
            reserve: cfg.reserveCommandesPx*r,
            ratio: r
        });
        const polW=polices.reduce((a,b)=>a+b.w,0)+3*spacing(pol);
        const switches=[["AcEspaTextTxt","AcEspaTextBtn","AcEspaTextStaPan"],["AcGrasTextTxt","AcGrasTextBtn","AcGrasTextStaPan"],["AcGrandCurTxt","AcGrandCurBtn","AcGrandCurStaPan"],["AcLectVoTxt","AcLectVoBtn","AcLectVoStaPan"]];
        const service=this.interrupteur?.();
        const switchX=Math.max(...switches.map(([t,b,l])=>Math.max(t==="AcEspaTextTxt"?(service?.reference?.largeurLibelle??0)*r+spacing(c(l)):px(t,"width")+spacing(c(l)),mt(t).largeur+Math.max(gap,spacing(c(l)))+2*r)));
        const switchW=switchX+Math.max(...switches.map(([,b])=>px(b,"width")));
        const menuButtons=["GaucheBtn","DroitBtn"].map(n=>({n,...buttonSize(n)}));
        // Deux cellules identiques, dimensionnées pour le libellé le plus exigeant.
        const largeurCelluleNav = arrondir(Math.max(...menuButtons.map(({n,w})=>{
            const b=c(n);
            const taux=parseFloat(this.ref.get(n)?.width)/100;
            const remplissage=Number.isFinite(taux)&&taux>0&&taux<=1?taux:.95;
            const bordure=2*Math.max(0,Number(b?.thickness)||0)*r;
            return (w+bordure)/remplissage;
        })));
        const navW=2*largeurCelluleNav+gap;
        const hauteurBoutonsNav=arrondir(Math.max(...menuButtons.map(({n,h})=>h+2*Math.max(0,Number(c(n)?.thickness)||0)*r)));
        const gridCou=[...this.grilles.keys()].find(g=>g.name==="AcScrMiCoulMenGr");
        const labelCou=gridCou?.children?.find(x=>x.text!==undefined);
        const colors=["BlancBtn","GrisBtn","GrisFoncBtn","NoirBtn"].reduce((a,n)=>a+px(n,"width")+gap/2,0);
        const sliderMin=cfg.largeurMinSliderPx*r;
        // Le retrait des libellés est défini dans le GUI et réservé dans leur colonne.
        const largeurLibelle=t=>m(t).largeur+(lireReferencePx(t,"paddingLeft",0)+lireReferencePx(t,"paddingRight",0))*r;
        const largeurLibelleNom=n=>largeurLibelle(c(n));
        const topW=Math.max(mt("AcScrToGrTopTxtTop").largeur,Math.max(mt("AcScrToGrTopTxtMid").largeur+gap,mt("AcScrToGrTopTxtTop").largeur)+cmdW,mt("AcPoliCaraTxt").largeur,polW,switchW);
        const couW=Math.max(mt("AcScrCoGrTitle").largeur,largeurLibelle(labelCou)+gap+colors,largeurLibelleNom("CoulFonTxt")+gap+sliderMin);
        const bordW=Math.max(mt("MenuTailleBordTxt").largeur,Math.max(largeurLibelleNom("BdTaiMenuTxt"),largeurLibelleNom("BdTaiBoutonTxt"))+gap+sliderMin);
        const botW=Math.max(mt("AcScrBoGrTitle").largeur,mt("PositionMenuTxt").largeur+gap+navW,switchW);
        const title=mt("AccesTitle"), croix=px("AccesFermBtn","width"), titleLeft=px("AccesTitle","left");
        const ref=this.a.largeur, proportionnelle=ref.endsWith("%")?parseFloat(ref)*disponible/100:parseFloat(ref)*r;
        const gauche=this.panneau.horizontalAlignment===0;
        const refLeft=this.a.decalagePanneau??"0px";
        const reference=Math.abs(parseFloat(refLeft)||0)*(refLeft.endsWith("%")?disponible/100:r);
        const menu=c("MainMenuRect");
        const chercher=(racine,nom)=>racine?.name===nom?racine:(racine?.children??[]).map(x=>chercher(x,nom)).find(Boolean);
        const mesure=n=>{
            const controle=chercher(menu,n);
            return controle?.isVisible!==false && !controle?.notRenderable ? controle?._currentMeasure : null;
        };
        // Le rectangle de la croix, et non le bouton qui contient aussi le libellé,
        // détermine la portion verticale réellement visible. Le JSON conserve Y.
        const cadreQuitter=chercher(menu,"FermBtnIco")?.parent;
        const mesureCadre=cadreQuitter?.isVisible!==false && !cadreQuitter?.notRenderable
            ? cadreQuitter?._currentMeasure : null;
        const mm=menu?._currentMeasure;
        // Ne pas suivre un menu latéral replié ou en cours de translation hors écran.
        const menuAncre=menu?.isVisible!==false && mm && parent && (gauche ? Math.abs(mm.left-parent.left) : Math.abs(mm.left+mm.width-parent.left-parent.width))<=2*r;
        const retrait=menuAncre?calculerAncrageAccess({parent,panneau:panel,quitter:mesureCadre,boutons:["ImpBtn","AppBtn","LoupeBtn"].map(mesure),gauche,reference}):reference;
        this.fixer(this.panneau,"left",gauche?retrait:-retrait);
        const maximum=Math.max(1,Math.min(disponible*(this.a.configuration.largeurMaxRatio??.98),disponible-retrait-2*r));
        const bodyW=Math.max(...[topW,couW,bordW,botW].map((w,i)=>w+sectionPad(this.sections[i]).x));
        const largeur=calculerLargeurAccess({proportionnelle,maximum,minimums:[bodyW+extra,(title.largeur+titleLeft+croix+gap)/.96,mt("AccesReintBtnTxt").largeur/this.ratioResetLargeur+extra]});
        this.fixer(this.panneau,"width",largeur.cible);
        // En largeur extrême, le corps reste intégralement accessible par scroll horizontal.
        // L'en-tête, lui, reste dans le panneau et peut revenir à la ligne.
        const corps=Math.max(largeur.cible-extra,bodyW);
        const contenu=this.a.contenu;
        if(corps>largeur.cible-extra+.1)this.fixer(contenu,"width",corps+2*r);else if(contenu.width!=="100%")contenu.width="100%";
        const utiles=this.sections.map(g=>Math.max(1,corps-sectionPad(g).x));
        const repartir=(g,w,gauche,droite)=>{if(!g||!(w>0))return;const ref=this.grilles.get(g)?.colonnes[0]?.v??.5; const v=Math.max(gauche/w,Math.min(ref,1-droite/w));this.colonne(g,0,Math.min(.999,Math.max(.001,v)));this.colonne(g,1,1-Math.min(.999,Math.max(.001,v)));};
        repartir(c("AcScrToGrTopGrid"),utiles[0],Math.max(mt("AcScrToGrTopTxtMid").largeur+gap,mt("AcScrToGrTopTxtTop").largeur),cmdW);
        repartir(gridCou,utiles[1],largeurLibelle(labelCou)+gap,colors);
        repartir(c("CoulFonGrid"),utiles[1],largeurLibelleNom("CoulFonTxt")+gap,sliderMin);
        repartir(c("MenuBordGrid"),utiles[2],Math.max(largeurLibelleNom("BdTaiMenuTxt"),largeurLibelleNom("BdTaiBoutonTxt"))+gap,sliderMin);
        repartir(c("MenuGridPosi"),utiles[3],mt("PositionMenuTxt").largeur+gap,navW);
        const grilleBoutonsNav=c("MenuGridPosiBtn");
        if(grilleBoutonsNav){this.colonne(grilleBoutonsNav,0,.5);this.colonne(grilleBoutonsNav,1,.5);}
        commandes.forEach((v,i)=>{this.fixer(c(commandNames[i]),"width",v.w);this.fixer(c(commandNames[i]),"height",v.h);});
        polices.forEach(v=>{this.fixer(c(v.n),"width",v.w);this.fixer(c(v.n),"height",v.h);});
        if(service?.reference&&(Math.abs(service.reference.gauche-switchX/r)>.05||service.regle.espacementPx!==spacing(c("AcEspaTextStaPan"))/r)){service.reference.gauche=switchX/r;service.regle.espacementPx=spacing(c("AcEspaTextStaPan"))/r;service.invaliderMesures?.();}
        switches.slice(1).forEach(([t,b,l])=>this.fixer(c(t),"width",Math.max(1,switchX-spacing(c(l)))));
        const h=n=>mt(n).hauteur;
        const hh=(n)=>px(n,"height");
        const rowSwitch=([t,b])=>Math.max(h(t),hh(b));
        const topLeft=c("AcScrToGrTopStPanLeft");
        const ht=Math.max(h("AcScrToGrTopTxtTop"),hh("AcScrToGrTopTxtTop"));
        const hc=Math.max(h("AcScrToGrTopTxtMid"),hh("AcScrToGrTopTxtMid"),...commandes.map(v=>v.h));
        const hTop=ht+spacing(topLeft)+hc;
        this.fixer(c("AcScrToGrTopTxtTop"),"height",ht);this.fixer(c("AcScrToGrTopTxtMid"),"height",hc);
        this.fixer(topLeft,"height",hTop);this.fixer(cmd,"height",hc);
        const hp=Math.max(...polices.map(v=>v.h));this.fixer(pol,"height",Math.max(hh(pol.name),hp));
        const hs=Math.max(rowSwitch(switches[0]),this.hauteurInterrupteur), hg=rowSwitch(switches[1]);
        const hs2=rowSwitch(switches[2]),hs3=rowSwitch(switches[3]);
        const plans=[[hTop,null,h("AcPoliCaraTxt"),null,hp,null,hs,null,hg],[h("AcScrCoGrTitle"),null,Math.max(m(labelCou).hauteur,hh("BlancBtn")),null,Math.max(h("CoulFonTxt"),hh("ThmSlider"))],[h("MenuTailleBordTxt"),null,0],[h("AcScrBoGrTitle"),null,Math.max(h("PositionMenuTxt"),hauteurBoutonsNav),null,hs2,null,hs3]];
        const rows=(g,plan)=>this.grilles.get(g).lignes.map((d,i)=>Math.max(0,plan[i]==null?d.v*r*esp:Math.max(d.v*r,plan[i])));
        const bord=c("MenuBordGrid"), br=rows(bord,[Math.max(h("BdTaiMenuTxt"),hh("BdTaiMenuSli")),null,Math.max(h("BdTaiBoutonTxt"),hh("BdTaiBoutonSli"))]);
        br.forEach((v,i)=>this.ligne(bord,i,v,r));plans[2][2]=br.reduce((a,b)=>a+b,0);this.fixer(bord,"height",plans[2][2]);
        const heights=this.sections.map((g,i)=>{const rr=rows(g,plans[i]);rr.forEach((v,k)=>this.ligne(g,k,v,r));for(const p of ["paddingTop","paddingBottom","paddingLeft","paddingRight"])this.fixer(g,p,px(g.name,p)*marg);return rr.reduce((a,b)=>a+b,0)+sectionPad(g).y;});
        [[switches[0],0,6],[switches[1],0,8],[switches[2],3,4],[switches[3],3,6]].forEach(([[t,b,l],i,k])=>{const v=this.sections[i].getRowDefinition(k).value*r;this.fixer(c(l),"height",v);if(t!=="AcEspaTextTxt")this.fixer(c(t),"height",v);});
        menuButtons.forEach(v=>this.fixer(c(v.n),"height",hauteurBoutonsNav));
        const total=heights.reduce((a,b)=>a+b,0);heights.forEach((v,i)=>this.ligne(contenu,i,v,r));this.fixer(contenu,"height",total);
        const titleW=Math.max(1,largeur.cible*.96-croix-titleLeft-gap);const titleH=this.ajusterTexte(c("AccesTitle"),title,titleW);
        const resetTxt=c("AccesReintBtnTxt"); const resetM=mt("AccesReintBtnTxt");
        const resetW=Math.max(1,largeur.cible*this.ratioResetLargeur-2*gap);
        const resetH=this.ajusterTexte(resetTxt,resetM,resetW)+2*gap;
        const [a,b,d]=this.a.lignes.map(x=>x.valeur);const sum=a+b+d;
        const haut=Math.max(a/sum,(Math.max(titleH,hh("AccesFermBtn"))+2*gap)/panel.height);
        const bas=c("AccesReintBtn")?.isVisible===false?0:Math.max(d/sum,resetH/this.ratioResetHauteur/panel.height);
        const limite=Math.max(1,(haut+bas)/.8);[haut/limite,1-(haut+bas)/limite,bas/limite].forEach((v,i)=>{const g=this.a.grille,def=g.getRowDefinition(i);if(def.isPixel||Math.abs(def.value-v)>1e-6)g.setRowDefinition(i,v,false);});
        this.diagnostic={...largeur,hauteurs:heights,largeurContenu:corps};
    }
    installerGradientFond() {
        const slider = this.trouver("ThmSlider");
        if (!slider || !BABYLON.GUI.LinearGradient) return;
        slider.metadata = {...slider.metadata, nePasEcraserFond: true};
        slider.displayValueBar = false;
        slider.color = "#00000000";
        slider.thumbColor = couleurCurseurFond;
        slider.borderColor = "#202020FF";
        let signature = null;
        const actualiser = () => {
            const m = slider._currentMeasure;
            if (!m || ![m.left,m.top,m.width,m.height].every(Number.isFinite) || m.width <= 0 || m.height <= 0) return;
            const cle = [m.left,m.width].join("|");
            if (cle === signature && slider.backgroundGradient) return;
            const y = 0;
            const gradient = new BABYLON.GUI.LinearGradient(m.left,y,m.left+m.width,y);
            gradient.addColorStop(0,"#FFFFFF");
            gradient.addColorStop(1,"#000000");
            slider.backgroundGradient = gradient;
            slider.background = "#00000000";
            signature = cle;
        };
        // Recalcul après layout et avant dessin, notamment pendant le scroll.
        this.texture.onEndLayoutObservable?.add(actualiser);
        slider.onBeforeDrawObservable?.add(actualiser);
        actualiser();
    }
    mesurer(t, texte = t?.text ?? "") {
        if (!t) return null;
        const taille = Number(t.fontSizeInPixels);
        if (!(taille > 0)) return null;
        const famille = String(t.fontFamily || "Arial");
        const police = `${t.fontStyle || "normal"} ${t.fontWeight || "400"} ${taille}px ${famille.includes(",") || /^[\"']/.test(famille) ? famille : `"${famille}"`}`;
        this.ctx.font = police;
        this.ctx.textBaseline = "alphabetic";
        this.ctx.textAlign = "left";
        const tracking = Number(t.metadata?.trackingGrasRatio) || 0;
        const cle=JSON.stringify([texte,police,tracking,t.outlineWidth,t._fontOffset?.height,t.metadata?.grasContourActif,
            t.underline,t.lineThrough,revisionMesuresMSDF(this.texture)]);
        const precedent=this.cacheMesures.get(t);
        if(precedent?.cle===cle){compterMSDF(this.texture,'mesuresReutilisees');return precedent.resultat;}
        compterMSDF(this.texture,'mesuresCalculees');
        const mesurer = s => mesurerTexteAvecEspacement(this.ctx, s, tracking, taille);
        const m = this.ctx.measureText(texte);
        // Avances Canvas identiques au dessin MSDF ; la marge couvre également les quads
        // de l’atlas (bornes conservatrices), sans changer la politique de taille du GUI.
        const msdf = mesurerDebordementMSDF(t, texte, this.ctx);
        const largeurTexte=msdf?.largeur ?? mesurer(texte);
        const margeCanvas = Math.max(3, taille * .08, Number(t.outlineWidth) || 0) + Math.max(0, m.actualBoundingBoxLeft || 0, (m.actualBoundingBoxRight || 0) - largeurTexte);
        const marge = Math.ceil(Math.max(margeCanvas, msdf?.gauche || 0, msdf?.droite || 0));
        const hauteur = Math.ceil(Math.max(taille * 1.15, Number(t._fontOffset?.height) || 0, (m.fontBoundingBoxAscent || 0) + (m.fontBoundingBoxDescent || 0), (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0), (msdf?.ascent || 0) + (msdf?.descent || 0)) + marge * 2);
        const resultat={ largeur: Math.ceil(largeurTexte + marge * 2), hauteur, marge, taille,
            lignes: largeur => { this.ctx.font=police;this.ctx.textBaseline="alphabetic";this.ctx.textAlign="left";return decouperTexteEnLigne(texte, Math.max(1, largeur - marge * 2), mesurer); } };
        this.cacheMesures.set(t,{cle,resultat});return resultat;
    }
    installerDecoupe(t) {
        if (typeof t._breakLines !== "function") return;
        const ancienne = t._breakLines;
        t._breakLines = function(largeur, hauteur, contexte) {
            if (!this.metadata?.retourLigneAccessDynamique || !contexte?.measureText || !(largeur > 0)) return ancienne.call(this, largeur, hauteur, contexte);
            const taille = Number(this.fontSizeInPixels);
            const tracking = Number(this.metadata?.trackingGrasRatio) || 0;
            const mesurer = s => mesurerTexteAvecEspacement(contexte, s, tracking, taille);
            const reserve = Number(this.metadata?.margeRetourLigneAccess) || 0;
            return decouperTexteEnLigne(this.text, Math.max(1, largeur - reserve * 2), mesurer).map(text => ({text, width: mesurer(text)}));
        };
    }
    fixer(c, prop, valeur) {
        if (!c || !Number.isFinite(valeur)) return;
        const ratio = c[`_${prop}`]?.ignoreAdaptiveScaling ? 1 : Number(this.texture.idealRatio) || 1;
        const px = valeur / ratio;
        const u = c[`_${prop}`];
        if (u?.isPixel && Math.abs(u.value - px) < .05) return;
        const cible = `${px.toFixed(3)}px`;
        if (c[prop] !== cible) c[prop] = cible;
    }
    base(n, p, defaut = 0) {
        const v = parseFloat(this.ref.get(n)?.[p]);
        return (Number.isFinite(v) ? v : defaut) * (Number(this.texture.idealRatio) || 1);
    }
    ajusterTexte(t, m, largeur) {
        if (!t || !m || !m.taille) return 0;
        largeur = Math.max(1, largeur);
        const lignes = m.lignes(largeur);
        const retour = lignes.length > 1;
        t.metadata = t.metadata || {};
        t.metadata.retourLigneAccessDynamique = retour;
        t.metadata.margeRetourLigneAccess = m.marge;
        t.textWrapping = retour ? BABYLON.GUI.TextWrapping.WordWrap : BABYLON.GUI.TextWrapping.Clip;
        t.resizeToFit = false;
        this.fixer(t, "width", largeur);
        const h = Math.max(m.hauteur * Math.max(1,lignes.length), this.base(t.name,"height"));
        this.fixer(t, "height", h);
        return h;
    }
}
