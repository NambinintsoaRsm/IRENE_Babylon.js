import { mesurerTexteAvecEspacement } from "../../Domain/interface/EspacementGrasProportionnel.js";
import { decouperTexteEnLigne } from "./ServicePositionnementEnLigneGUI.js";

/** Calcul pur en pixels de rendu : conserver la taille demandée, agrandir le cadre. */
export function calculerLargeurAccess({ proportionnelle, minimums, maximum }) {
    const requise = Math.max(proportionnelle, ...minimums, 1);
    return { requise, cible: Math.min(requise, maximum), limiteAtteinte: requise > maximum };
}

/** Disposition locale du panneau. Ne modifie jamais fontSize. */
export class ServiceDispositionAccessGUI {
    constructor({ agrandissement, interrupteur }) {
        this.a = agrandissement;
        this.texture = agrandissement.texture;
        this.panneau = agrandissement.panneau;
        this.interrupteur = interrupteur;
        this.ctx = document.createElement("canvas").getContext("2d");
        this.trouver = n => this.texture.getControlByName(n);
        this.noms = ["AccesTitle", "AcScrToGrTopTxtTop", "AcScrToGrTopTxtMid", "AcScrToGrTopTxtBot", "AcPoliCaraTxt", "AcValTxt", "AccesReintBtnTxt"];
        this.textes = this.noms.map(this.trouver).filter(Boolean);
        this.ref = new Map(agrandissement.references.map(({c,props}) => [c.name, props]));
        this.top = this.trouver("AcScrToGrTopGrid");
        this.section = this.trouver("AccessScroTopGrid");
        const proportion = (g,i,defaut) => {
            const defs = Array.from({length:g?.rowCount ?? 0},(_,j)=>g.getRowDefinition(j));
            const total = defs.reduce((a,b)=>a+(Number(b?.value)||0),0);
            return total > 0 && defs[i] && defs.every(d=>!d.isPixel) ? defs[i].value/total : defaut;
        };
        this.proportionTop = proportion(agrandissement.contenu,0,.4)*proportion(this.section,0,.45);
        this.proportionPolices = proportion(agrandissement.contenu,0,.4)*proportion(this.section,1,.35);
        for (const t of this.textes) this.installerDecoupe(t);
    }
    installer() {
        if (!this.ctx) return;
        // Les StackPanels placent eux-mêmes leurs enfants : utiliser un Container
        // pour contrôler précisément les positions, en gardant les instances des boutons.
        const G = BABYLON.GUI;
        const gauche = this.trouver("AcScrToGrTopStPanLeft"), droite = this.trouver("AcScrToGrTopStPanRight");
        if (this.top?.addControl && gauche?.removeControl && droite?.removeControl) {
            this.zoneTaille = new G.Container("AcTailleDispositionDynamique");
            this.zoneTaille.width = "100%";
            this.zoneTaille.height = "100%";
            this.zoneTaille.isPointerBlocker = false;
            this.top.setColumnDefinition(0,1,false);
            this.top.setColumnDefinition(1,0,false);
            this.top.addControl(this.zoneTaille,0,0);
            for (const groupe of [gauche,droite]) {
                for (const enfant of [...groupe.children]) {
                    groupe.removeControl(enfant);
                    this.zoneTaille.addControl(enfant);
                    enfant.horizontalAlignment = G.Control.HORIZONTAL_ALIGNMENT_LEFT;
                    enfant.verticalAlignment = G.Control.VERTICAL_ALIGNMENT_TOP;
                }
                groupe.isVisible = false;
            }
        }
        const polices = this.trouver("AcPoliCaraStaPan");
        if (polices?.addControl && polices.removeControl) {
            this.zonePolices = new G.Container("AcPolicesDispositionDynamique");
            this.zonePolices.width = "1px";
            this.zonePolices.height = "1px";
            this.zonePolices.isPointerBlocker = false;
            for (const enfant of [...polices.children]) {
                polices.removeControl(enfant);
                this.zonePolices.addControl(enfant);
                enfant.horizontalAlignment = G.Control.HORIZONTAL_ALIGNMENT_LEFT;
                enfant.verticalAlignment = G.Control.VERTICAL_ALIGNMENT_TOP;
            }
            polices.addControl(this.zonePolices);
        }
        // Avant la mise en page/rendu de la texture : aucune image ne doit
        // afficher les positions de référence à la place des positions calculées.
        this.obsAvant = (this.texture.onBeginLayoutObservable ?? this.texture.onBeginRenderObservable)?.add(() => this.actualiser());
        // Amorçage : les mesures du panneau peuvent être absentes au premier rendu.
        // Également utile si les mesures changent durant la mise en page Babylon.
        this.obs = this.panneau.onAfterDrawObservable?.add(() => this.actualiser());
        document.fonts?.addEventListener?.("loadingdone", () => this.texture.markAsDirty?.());
    }
    /** Dimensions dont la disposition, et non le zoom proportionnel, est propriétaire. */
    gereDimension(c, prop) {
        if (!this.zoneTaille || !this.zonePolices || !this.ctx) return false;
        const n = c.name;
        if (this.noms.includes(n) && ["width", "height"].includes(prop)) return true;
        if (["AccesTitle", "AcScrToGrTopTxtTop", "AcScrToGrTopTxtMid", "AcScrToGrTopTxtBot", "AcValTxt", "AcMinusBtn", "AcPlusBtn"].includes(n)) {
            if (prop === "left" || (prop === "top" && n !== "AccesTitle")) return true;
        }
        if (/^AcPoliCaraBtn[123]?$/.test(n)) return ["width", "height", "left", "top"].includes(prop);
        return n === "AcPoliCaraStaPan" && ["width", "height"].includes(prop);
    }
    mesurer(t, texte = t?.text ?? "") {
        if (!t) return null;
        const taille = Number(t.fontSizeInPixels);
        if (!(taille > 0)) return null;
        const famille = String(t.fontFamily || "Arial");
        this.ctx.font = `${t.fontStyle || "normal"} ${t.fontWeight || "400"} ${taille}px ${famille.includes(",") || /^[\"']/.test(famille) ? famille : `"${famille}"`}`;
        this.ctx.textBaseline = "alphabetic";
        this.ctx.textAlign = "left";
        const tracking = Number(t.metadata?.trackingGrasRatio) || 0;
        const mesurer = s => mesurerTexteAvecEspacement(this.ctx, s, tracking, taille);
        const m = this.ctx.measureText(texte);
        const marge = Math.ceil(Math.max(3, taille * .08, Number(t.outlineWidth) || 0) + Math.max(0, m.actualBoundingBoxLeft || 0, (m.actualBoundingBoxRight || 0) - mesurer(texte)));
        const hauteur = Math.ceil(Math.max(taille * 1.15, Number(t._fontOffset?.height) || 0, (m.fontBoundingBoxAscent || 0) + (m.fontBoundingBoxDescent || 0), (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0)) + marge * 2);
        return { largeur: Math.ceil(mesurer(texte) + marge * 2), hauteur, marge, taille,
            lignes: largeur => { this.mesurer(t, texte); return decouperTexteEnLigne(texte, Math.max(1, largeur - marge * 2), mesurer); } };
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
        return (Number.isFinite(v) ? v : defaut) * this.a.facteur * (Number(this.texture.idealRatio) || 1);
    }
    ajusterTexte(t, m, largeur) {
        if (!t || !m) return 0;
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
    actualiser() {
        if (!this.ctx || !this.zoneTaille || !this.zonePolices || this.panneau.isVisible === false) return;
        const panel = this.panneau._currentMeasure;
        const parent = this.panneau.parent?._measureForChildren ?? this.panneau.parent?._currentMeasure;
        const disponible = parent?.width || this.texture.getSize?.().width;
        if (!(panel?.width > 0 && panel.height > 0 && disponible > 0)) return;
        const c = this.trouver;
        const m = Object.fromEntries(this.textes.map(t => [t.name, this.mesurer(t)]));
        if (this.noms.some(n => !m[n])) return;
        const f = this.a.facteur, ratio = Number(this.texture.idealRatio) || 1;
        const espace = Math.max(4, 8*f*ratio);
        const marge = Math.max(espace, this.base("AccesTitle","left"));
        const scroll = c("AccessMainScroll");
        const barre = Math.max(0, Number(scroll?.barSize) || 0) * ratio + 2*espace;
        const croix = c("AccesFermBtn");
        const largeurCroix = Math.max(this.base("AccesFermBtn","width",50), Number(croix?.widthInPixels) || 0);
        const largeurMoins = this.base("AcMinusBtn","width",50), largeurPlus = this.base("AcPlusBtn","width",50);
        const valeur = Math.max(this.base("AcValTxt","width",70), m.AcValTxt.largeur, this.mesurer(c("AcValTxt"), "200 %")?.largeur || 0);
        const groupe = largeurMoins + largeurPlus + valeur + 2*espace;
        const libelles = ["AcScrToGrTopTxtTop","AcScrToGrTopTxtMid","AcScrToGrTopTxtBot"];
        const largeurLibelles = Math.max(...libelles.map(n => m[n].largeur));
        const police = ["AcPoliCaraBtn","AcPoliCaraBtn1","AcPoliCaraBtn2","AcPoliCaraBtn3"];
        const largeursPolice = police.map(n => Math.max(this.base(n,"width",80),this.mesurer(c(n)?.textBlock ?? c(`${n}RectTxt`))?.largeur || 0));
        const hauteurPolice = police.map(n => Math.max(this.base(n,"height",60),this.mesurer(c(n)?.textBlock ?? c(`${n}RectTxt`))?.hauteur || 0));
        const switchTxt = this.mesurer(c("AcEspaTextTxt"));
        const largeurSwitch = switchTxt ? switchTxt.largeur + switchTxt.taille*2.35 + 2*espace : 0;
        const ref = this.a.largeur;
        const proportionnelle = ref.endsWith("%") ? parseFloat(ref)*disponible*f/100 : parseFloat(ref)*ratio*f;
        const decalage = Math.abs(Number(this.panneau.leftInPixels) || 0);
        const maximum = Math.max(1, Math.min(disponible*(this.a.configuration.largeurMaxRatio ?? .98), disponible-decalage-2));
        const largeur = calculerLargeurAccess({ proportionnelle, maximum, minimums: [
            (m.AccesTitle.largeur + marge + largeurCroix + 4*espace)/.96,
            largeurLibelles + groupe + 5*espace + barre,
            m.AcPoliCaraTxt.largeur + marge + barre + 2*espace,
            largeursPolice.reduce((a,b)=>a+b,0) + 5*espace + marge + barre,
            largeurSwitch + marge + barre + 2*espace,
            (m.AccesReintBtnTxt.largeur + 2*espace)/.95
        ]});
        // Signature indépendante de la largeur actuelle : pas de boucle de croissance.
        const signature = JSON.stringify([f,ratio,disponible,panel.height,decalage,largeur.cible,largeur.requise,
            Object.values(m).map(x=>[x.largeur,x.hauteur,x.taille]),
            this.textes.map(t=>[t.text,t.fontFamily,t.fontStyle,t.fontWeight,t.metadata?.trackingGrasRatio]),
            largeursPolice,hauteurPolice,groupe,largeurSwitch]);
        if (signature === this.signature) return;
        this.signature = signature;
        this.fixer(this.panneau,"width",largeur.cible);
        const w = Math.max(1, largeur.cible - 2*espace);
        const titreLargeur = Math.max(1, w - marge - largeurCroix - 2*espace);
        const hTitre = this.ajusterTexte(c("AccesTitle"),m.AccesTitle,titreLargeur);
        this.fixer(c("AccesTitle"),"left",marge);
        const disponibleCorps = Math.max(1, w-barre);
        const enLigne = largeurLibelles + groupe + 2*espace <= disponibleCorps;
        const largeurGauche = Math.max(1,enLigne ? disponibleCorps-groupe-2*espace : disponibleCorps-espace);
        const hBoutons = Math.max(this.base("AcMinusBtn","height",50),this.base("AcPlusBtn","height",50),m.AcValTxt.hauteur);
        const hValeur = Math.max(m.AcValTxt.hauteur,this.base("AcValTxt","height",40));
        let haut = espace;
        let hautGroupe = 0;
        const groupeSurDeuxLignes = groupe > disponibleCorps-espace;
        const hauteurGroupe = groupeSurDeuxLignes ? hBoutons+hValeur+espace : hBoutons;
        for (const n of libelles) {
            const t = c(n);
            const h = this.ajusterTexte(t,m[n],largeurGauche);
            this.fixer(t,"left",espace);
            this.fixer(t,"top",haut);
            if (n === "AcScrToGrTopTxtMid") {
                hautGroupe = enLigne ? haut+Math.max(0,(h-hauteurGroupe)/2) : haut+h+espace;
                haut += enLigne ? Math.max(h,hauteurGroupe) : h+espace+hauteurGroupe;
            } else haut += h;
            haut += espace;
        }
        const xGroupe = enLigne ? largeurGauche+2*espace : espace;
        this.fixer(c("AcMinusBtn"),"left",xGroupe);
        this.fixer(c("AcMinusBtn"),"top",hautGroupe);
        // Si les trois contrôles ne tiennent pas, garder +/- sur une ligne et
        // le pourcentage entier en dessous. Pas de réduction de police.
        this.fixer(c("AcPlusBtn"),"left",groupeSurDeuxLignes ? xGroupe+largeurMoins+espace : xGroupe+largeurMoins+valeur+2*espace);
        this.fixer(c("AcPlusBtn"),"top",hautGroupe);
        this.fixer(c("AcValTxt"),"width",valeur);
        this.fixer(c("AcValTxt"),"height",hValeur);
        this.fixer(c("AcValTxt"),"left",groupeSurDeuxLignes ? xGroupe : xGroupe+largeurMoins+espace);
        this.fixer(c("AcValTxt"),"top",groupeSurDeuxLignes ? hautGroupe+hBoutons+espace : hautGroupe+Math.max(0,(hBoutons-hValeur)/2));
        const hLibellePolice = this.ajusterTexte(c("AcPoliCaraTxt"),m.AcPoliCaraTxt,Math.max(1,disponibleCorps-marge));
        let x=0, y=0, hLigne=0;
        const largeurZone = Math.max(1,disponibleCorps-marge);
        police.forEach((n,i)=>{
            const b=c(n);
            if (x>0 && x+largeursPolice[i]>largeurZone) { y+=hLigne+espace; x=0; hLigne=0; }
            this.fixer(b,"width",largeursPolice[i]);this.fixer(b,"height",hauteurPolice[i]);
            this.fixer(b,"left",x);this.fixer(b,"top",y);
            x+=largeursPolice[i]+espace; hLigne=Math.max(hLigne,hauteurPolice[i]);
        });
        const hApercus = y+hLigne;
        this.fixer(c("AcPoliCaraStaPan"),"width",largeurZone);
        this.fixer(c("AcPoliCaraStaPan"),"height",hApercus+espace);
        this.fixer(this.zonePolices,"width",largeurZone);
        this.fixer(this.zonePolices,"height",hApercus+espace);
        const hPolice = (hLibellePolice+hApercus+4*espace)/.9;
        const hReset = this.ajusterTexte(c("AccesReintBtnTxt"),m.AccesReintBtnTxt,Math.max(1,largeur.cible*.95-2*espace)) + 2*espace;
        // Réserver la hauteur dans les mêmes grilles que le redimensionnement de phase 1.
        this.a.reserverDisposition({ hauteurTitre: Math.max(hTitre,Number(croix?.heightInPixels)||0)+2*espace,
            hauteurReset:hReset, hauteurCorps:Math.max(haut/this.proportionTop,hPolice/this.proportionPolices), hauteurPanneau:panel.height });
        this.interrupteur?.()?.invaliderMesures?.();
        this.diagnostic = { ...largeur, largeurLibelles, largeurGroupe:groupe, hauteurTitre:hTitre,
            retourLigneCommandes: !enLigne, retourLignePolices: y>0, manquePlaceBoutons: Math.max(largeurMoins+largeurPlus+espace,valeur,...largeursPolice) > disponibleCorps-espace };
        this.texture.markAsDirty?.();
    }
}
