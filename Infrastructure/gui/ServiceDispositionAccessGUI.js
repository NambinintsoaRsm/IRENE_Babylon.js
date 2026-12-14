import { PALIERS_TEXTE } from "../../Domain/interface/PourcentageTexte.js";
import { lireDispositionAccessGUI, lireReferencePx, couleurCurseurFond } from "../../Configuration/configurationDispositionAccessGUI.js";
import { mesurerTexteAvecEspacement } from "../../Domain/interface/EspacementGrasProportionnel.js";
import { decouperTexteEnLigne } from "./ServicePositionnementEnLigneGUI.js";

/** Calcul pur en pixels de rendu : conserver la taille demandée, agrandir le cadre. */
export function calculerLargeurAccess({ proportionnelle, minimums, maximum }) {
    const requise = Math.max(proportionnelle, ...minimums, 1);
    return { requise, cible: Math.min(requise, maximum), limiteAtteinte: requise > maximum };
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

/** Disposition locale du panneau. Ne modifie jamais fontSize. */
export class ServiceDispositionAccessGUI {
    constructor({ agrandissement, interrupteur }) {
        this.a = agrandissement;
        this.texture = agrandissement.texture;
        this.panneau = agrandissement.panneau;
        this.interrupteur = interrupteur;
        this.ctx = document.createElement("canvas").getContext("2d");
        this.trouver = n => this.texture.getControlByName(n);
        this.noms = ["AccesTitle", "AcScrToGrTopTxtTop", "AcScrToGrTopTxtMid", "AcPoliCaraTxt", "AcValTxt", "AccesReintBtnTxt"];
        this.textes = this.noms.map(this.trouver).filter(Boolean);
        this.ref = new Map(agrandissement.references.map(({c,props}) => [c.name, props]));
        this.top = this.trouver("AcScrToGrTopGrid");
        this.section = this.trouver("AccessScroTopGrid");
        const {espacements, consommes} = lireDispositionAccessGUI(this.trouver);
        this.espacements = espacements;
        this.consommes = consommes;
        const lireAlignement = n => this.trouver(n)?.horizontalAlignment ?? 0;
        this.decalages = Object.fromEntries(["AccesTitle","AcPoliCaraTxt","AcEspaTextStaPan"].map(n=>[n,Math.max(0,lireReferencePx(this.trouver(n),"left",espacements.marge))]));
        this.alignements = {
            taille: lireAlignement("AcScrToGrTopStPanLeft"),
            polices: lireAlignement(this.trouver("AcPoliCaraStaPan") ? "AcPoliCaraStaPan" : "AcPoliCaraGrid")
        };
        this.hauteurInterrupteur = 0;
        // Capturer les dimensions avant tout redimensionnement ou changement de parent.
        this.referencesSliders = new Map(["BdTaiMenuSli", "BdTaiBoutonSli", "ThmSlider"].map(n => {
            const slider = this.trouver(n);
            return [n, {
                barOffset: lireReferencePx(slider, "barOffset", 20),
                thumbWidth: lireReferencePx(slider, "thumbWidth", 50)
            }];
        }));
        this.nomsPolice = ["AcPoliCaraBtn","AcPoliCaraBtn1","AcPoliCaraBtn2","AcPoliCaraBtn3"];
        for (const t of this.textes) this.installerDecoupe(t);
    }
    installer() {
        if (!this.ctx) return;
        // Les StackPanels placent eux-mêmes leurs enfants : utiliser un Container
        // pour contrôler précisément les positions, en gardant les instances des boutons.
        const G = BABYLON.GUI;
        const gauche = this.trouver("AcScrToGrTopStPanLeft"), droite = this.trouver("AcScrToGrTopStPanRight");
        this.zonePolices = this.trouver("AcPoliCaraStaPan") ?? this.trouver("AcPoliCaraGrid");
        this.policesHorizontales = this.zonePolices?.name === "AcPoliCaraStaPan";
        if (!this.zonePolices || this.noms.some(n => !this.trouver(n))) return;
        // Ces paddings représentent des interstices dans le layout dynamique.
        for (const {c,prop} of this.consommes) {
            c[prop] = "0px";
            const ref = this.ref.get(c.name);
            if (ref) delete ref[prop];
        }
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
        // Conserver les instances et les observateurs des boutons ; seul le placement change.
        this.zonePolices.horizontalAlignment = G.Control.HORIZONTAL_ALIGNMENT_LEFT;
        this.zonePolices.verticalAlignment = G.Control.VERTICAL_ALIGNMENT_TOP;
        this.colonnesPolice = this.policesHorizontales ? 4 : 2;
        this.installerSections();
        this.installerGradientFond();
        const ligne = this.trouver("AcEspaTextStaPan");
        if (ligne) {
            ligne.horizontalAlignment = G.Control.HORIZONTAL_ALIGNMENT_LEFT;
            ligne.verticalAlignment = G.Control.VERTICAL_ALIGNMENT_TOP;
        }
        // Avant la mise en page/rendu de la texture : aucune image ne doit
        // afficher les positions de référence à la place des positions calculées.
        this.obsAvant = (this.texture.onBeginLayoutObservable ?? this.texture.onBeginRenderObservable)?.add(() => this.actualiser());
        // Amorçage : les mesures du panneau peuvent être absentes au premier rendu.
        // Également utile si les mesures changent durant la mise en page Babylon.
        this.obs = this.panneau.onAfterDrawObservable?.add(() => this.actualiser());
        document.fonts?.addEventListener?.("loadingdone", () => { this.signature = null; this.texture.markAsDirty?.(); });
    }
    // Les contrôles d'origine restent les mêmes : leurs observateurs et leur état sont conservés.
    installerSections() {
        const c = this.trouver, G = BABYLON.GUI;
        const milieu = c("AccessScroMidGrid"), bas = c("AccessScroBotGrid");
        if (!milieu || !bas || milieu.rowCount !== 5 || bas.rowCount !== 3) return;
        const groupeCouleurs = milieu.children.find(x => x.name === "AcScrMiCoulMenGr" && x.children?.length);
        const libelleCouleurs = groupeCouleurs?.children.find(x => x.name === "AcScrMiCoulMenGr" && !x.children?.length);
        // Capturer les proportions avant de détacher les contrôles du JSON.
        const fraction = (x, prop, fallback) => {
            const u=x?.[`_${prop}`];
            if(u && !u.isPixel && Number.isFinite(u.value)) return u.value;
            const v=x?.[prop]; return typeof v === "string" && v.endsWith("%") ? parseFloat(v)/100 : fallback;
        };
        this.referencesSections = {
            couleurs: groupeCouleurs?.getColumnDefinition?.(0)?.value ?? .6,
            position: c("MenuGridPosi")?.getColumnDefinition?.(0)?.value ?? .52,
            bordures: fraction(c("MenuBordGrid"),"width",.75),
            decalageBordures: fraction(c("BdTaiMenuTxt"),"left",.045),
            decalageValeur: Math.abs(fraction(c("BdTaiMenValTxt"),"left",-.05)),
            couleursMarge: lireReferencePx(libelleCouleurs,"left",8.88)
        };
        const defs = [
            [milieu, [[c("AcScrMiGrTitle")], [libelleCouleurs,c("BlancBtn"),c("GrisBtn"),c("GrisFoncBtn"),c("NoirBtn")],
                [c("MenuTailleBordTxt"),c("BdTaiMenuTxt"),c("BdTaiMenuSli"),c("BdTaiMenValTxt"),c("BdTaiBoutonTxt"),c("BdTaiBoutonSli"),c("BdTaiBouValTxt")],
                [c("PositionMenuTxt"),c("GaucheBtn"),c("DroitBtn")], [c("CoulFonTxt"),c("ThmSlider")]]],
            [bas, [[c("AcScrBoGrTitle")],[c("AcGrandCurTxt"),c("AcGrandCurBtn")],[c("AcLectVoTxt"),c("AcLectVoBtn")]]]
        ];
        if (defs.some(([,rows])=>rows.some(row=>row.some(x=>!x)))) return;
        this.sections = defs.map(([grille,rows])=>{
            const anciens = [...grille.children];
            const proprietaires = new Map();
            const parcourir = parent => { for (const enfant of parent.children ?? []) { proprietaires.set(enfant,parent); parcourir(enfant); } };
            parcourir(grille);
            const zones = rows.map((row,i)=>{
                const zone = new G.Container(`${grille.name}Disposition${i}`);
                zone.width="100%"; zone.height="100%"; zone.isPointerBlocker=false;
                grille.addControl(zone,i,0);
                for (const x of row) {
                    proprietaires.get(x)?.removeControl(x); zone.addControl(x);
                    x.horizontalAlignment=G.Control.HORIZONTAL_ALIGNMENT_LEFT;
                    x.verticalAlignment=G.Control.VERTICAL_ALIGNMENT_TOP;
                    if (x.getClassName?.()==="TextBlock") {
                        this.installerDecoupe(x);
                        // Garder l'alignement du texte, notamment les valeurs à droite.
                        x.textVerticalAlignment=G.Control.VERTICAL_ALIGNMENT_CENTER;
                    }
                }
                return {zone,row};
            });
            for(const x of anciens) if(!rows.flat().includes(x)) x.isVisible=false;
            return {grille,zones};
        });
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
    mesurerSections(ratio) {
        const ecart = this.espacements.nouveauxGroupes*ratio, margeBouton = this.espacements.margeBouton*ratio;
        const mesurer = x => {
            const texte = x.getClassName?.()==="TextBlock" ? x : x.textBlock ?? x.children?.find(t=>t.getClassName?.()==="TextBlock" && t.text);
            const m = texte?.text ? this.mesurer(texte) : null;
            const estTexte = texte === x;
            const refSlider = this.referencesSliders.get(x.name);
            const estCouleur = ["BlancBtn","GrisBtn","GrisFoncBtn","NoirBtn"].includes(x.name);
            const facteur = refSlider || estCouleur ? Math.min(estCouleur ? this.espacements.facteurMaxCouleurs : this.espacements.facteurMaxSliders, Math.max(1, this.a.facteur || 1)) : 1;
            if (refSlider) {
                for (const p of ["barOffset", "thumbWidth"]) {
                    const valeur = `${(refSlider[p]*facteur).toFixed(3)}px`;
                    if (Math.abs(lireReferencePx(x,p,0)-refSlider[p]*facteur) > .001) x[p] = valeur;
                }
            }
            if (estCouleur) {
                const cote = Math.max(this.base(x.name,"width",45),this.base(x.name,"height",45))*facteur;
                return {x,m,estTexte,w:cote,h:cote};
            }
            return {x,m,estTexte,w: Math.max(m ? m.largeur+(estTexte?0:2*margeBouton):0,this.base(x.name,"width",estTexte?0:x.getClassName?.()==="Slider"?200:90)*facteur),
                h:Math.max(m ? m.hauteur+(estTexte?0:2*margeBouton):0,this.base(x.name,"height",estTexte?0:45)*facteur)};
        };
        const R=this.referencesSections ?? {couleurs:.6,position:.52,bordures:.75,decalageBordures:.045,decalageValeur:.05};
        const somme=l=>l.reduce((a,t)=>a+t.w,0)+ecart*Math.max(0,l.length-1);
        const sections = (this.sections??[]).map(({grille,zones})=>({grille,zones:zones.map(({zone,row},i)=>{
            const items=row.map(mesurer);
            if (grille.name === "AccessScroBotGrid" && i > 0 && items.length === 2) {
                const taille = items[0].m?.taille;
                if (taille > 0) {
                    items[1].w = taille * 2;
                    items[1].h = taille;
                }
            }
            let w=somme(items), type="ligne";
            if(grille.name==="AccessScroMidGrid") {
                if(i===1) {
                    type="couleurs";
                    w=Math.max(w,(items[0].w+ecart)/R.couleurs,Math.max(somme(items.slice(1)),4*Math.max(...items.slice(1).map(t=>t.w))+3*ecart)/(1-R.couleurs));
                } else if(i===2) {
                    type="bordures";
                    for(const t of [items[3],items[6]]) t.w=Math.max(t.w,this.mesurer(t.x,"8")?.largeur||0);
                    const label=Math.max(items[1].w,items[4].w);
                    const slider=Math.max(items[2].w,items[5].w);
                    w=Math.max(items[0].w,(label+slider+2*ecart)/(R.bordures*(1-R.decalageBordures)),items[3].w/R.bordures,items[6].w/R.bordures);
                } else if(i===3) {
                    type="position";
                    const bw=Math.max(items[1].w,items[2].w), bh=Math.max(items[1].h,items[2].h);
                    for(const t of items.slice(1)) {t.w=bw;t.h=bh;}
                    w=Math.max(somme(items),(items[0].w+ecart)/R.position,somme(items.slice(1))/(1-R.position));
                }
            }
            return {zone,items,type,w};
        })}));
        return {sections,largeur:Math.max(0,...sections.flatMap(s=>s.zones.map(z=>z.w))),signature:sections.flatMap(s=>s.zones.flatMap(z=>z.items.map(t=>[t.w,t.h])))};
    }
    placerSections(plan, largeur, marge, ratio) {
        const gap=this.espacements.nouveauxGroupes*ratio;
        const R=this.referencesSections;
        const placer=(t,x,y,w=t.w,h=t.h)=>{
            if(t.estTexte) this.ajusterTexte(t.x,t.m,w);
            else this.fixer(t.x,"width",w);
            this.fixer(t.x,"height",h);this.fixer(t.x,"left",x);this.fixer(t.x,"top",y);
        };
        return plan.sections.map(({grille,zones})=>{
            const hauteurs=zones.map(({items,type})=>{
                let y=gap;
                if(type==="bordures") {
                    const [titre,l1,s1,v1,l2,s2,v2]=items;
                    placer(titre,marge,y,titre.w); y+=titre.h+gap;
                    const debut=marge+largeur*(1-R.bordures), fin=marge+largeur;
                    const labelX=debut+largeur*R.bordures*R.decalageBordures;
                    const sw=Math.max(s1.w,s2.w), sx=fin-sw;
                    for(const [l,s,v] of [[l1,s1,v1],[l2,s2,v2]]) {
                        const h=Math.max(l.h,s.h);
                        placer(l,labelX,y+(h-l.h)/2,Math.max(l.w,sx-labelX-gap));
                        placer(s,sx,y+(h-s.h)/2,sw,s.h);
                        y+=h;
                        const vx=fin-largeur*R.bordures*R.decalageValeur-v.w;
                        placer(v,Math.max(debut,vx),y,v.w,v.h); y+=v.h+gap;
                    }
                    return y;
                }
                const h=Math.max(...items.map(t=>t.h));
                if(type==="couleurs" || type==="position") {
                    const fraction=type==="couleurs" ? R.couleurs : R.position;
                    placer(items[0],marge,y+(h-items[0].h)/2,Math.max(items[0].w,largeur*fraction-gap));
                    const droite=items.slice(1), cellule=largeur*(1-fraction)/droite.length;
                    droite.forEach((t,i)=>placer(t,marge+largeur*fraction+i*cellule+(cellule-t.w)/2,y+(h-t.h)/2));
                } else if (items.length === 2 && items[1].x.name === "ThmSlider") {
                    const [label,slider]=items;
                    placer(label,marge,y+(h-label.h)/2);
                    const sx=marge+label.w+gap;
                    placer(slider,sx,y+(h-slider.h)/2,Math.max(slider.w,marge+largeur-sx));
                } else {
                    let x=marge;
                    for(const t of items) {placer(t,x,y+(h-t.h)/2);x+=t.w+gap;}
                }
                return y+h+gap;
            });
            this.definirLignes(grille,hauteurs);
            return hauteurs.reduce((a,b)=>a+b,0);
        });
    }
    /** Dimensions dont la disposition, et non le zoom proportionnel, est propriétaire. */
    gereDimension(c, prop) {
        if (!this.zoneTaille || !this.zonePolices || !this.ctx) return false;
        const n = c.name;
        if (this.noms.includes(n) && ["width", "height"].includes(prop)) return true;
        if (["AccesTitle", "AcScrToGrTopTxtTop", "AcScrToGrTopTxtMid", "AcValTxt", "AcMinusBtn", "AcPlusBtn"].includes(n)) {
            if (prop === "left" || (prop === "top" && n !== "AccesTitle")) return true;
        }
        if (/^AcPoliCaraBtn[123]?$/.test(n)) return ["width", "height", "left", "top"].includes(prop);
        if (["AcPoliCaraGrid", "AcPoliCaraStaPan", "AcPoliCaraTxt", "AcEspaTextStaPan"].includes(n)) return ["width", "height", "left", "top"].includes(prop);
        return false;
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
        return (Number.isFinite(v) ? v : defaut) * (Number(this.texture.idealRatio) || 1);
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
    reserverInterrupteur(hauteur) {
        if (!(hauteur > 0) || Math.abs(hauteur-this.hauteurInterrupteur) < .5) return;
        this.hauteurInterrupteur = hauteur;
        this.signature = null;
        this.texture.markAsDirty?.();
    }
    definirLignes(grille, hauteurs) {
        const total = hauteurs.reduce((a,b)=>a+b,0);
        hauteurs.forEach((h,i)=>{
            const d = grille.getRowDefinition(i), v = h/total;
            if (d.isPixel || Math.abs(d.value-v)>1e-6) grille.setRowDefinition(i,v,false);
        });
    }
    aligner(mode, disponible, largeur) {
        const reste = Math.max(0,disponible-largeur);
        return mode === 1 ? reste : mode === 2 ? reste/2 : 0;
    }
    actualiser() {
        if (!this.ctx || !this.zoneTaille || !this.zonePolices || this.panneau.isVisible === false) return;
        const panel = this.panneau._currentMeasure;
        const parent = this.panneau.parent?._measureForChildren ?? this.panneau.parent?._currentMeasure;
        const disponible = parent?.width || this.texture.getSize?.().width;
        if (!(panel?.width > 0 && panel.height > 0 && disponible > 0)) return;
        const c = this.trouver;
        const m = Object.fromEntries(this.textes.map(t => [t.name, this.mesurer(t)]));
        // La mesure du bouton Réinitialiser ne doit jamais bloquer le panneau.
        if (this.noms.some(n => n !== "AccesReintBtnTxt" && !m[n])) return;
        const E = this.espacements;
        const ratio = Number(this.texture.idealRatio) || 1;
        const espace = E.commandes*ratio;
        const marge = E.marge*ratio;
        const ecartCommandes = E.tailleCommandes*ratio;
        const scroll = c("AccessMainScroll");
        const barre = Math.max(0, Number(scroll?.barSize) || 0) * ratio + 2*espace;
        const croix = c("AccesFermBtn");
        const largeurCroix = Math.max(this.base("AccesFermBtn","width",50), Number(croix?.widthInPixels) || 0);
        const moinsMesure = this.mesurer(c("AcMinusBtnTxt")), plusMesure = this.mesurer(c("AcPlusBtnTxt"));
        const coteCommande = n => Math.max(this.base(n,"width",50), this.base(n,"height",50), ...(n === "AcMinusBtn" ? [moinsMesure?.largeur || 0, moinsMesure?.hauteur || 0] : [plusMesure?.largeur || 0, plusMesure?.hauteur || 0]));
        const largeurMoins = coteCommande("AcMinusBtn"), largeurPlus = coteCommande("AcPlusBtn");
        const valeur = Math.max(this.base("AcValTxt","width",70), m.AcValTxt.largeur, this.mesurer(c("AcValTxt"), `${PALIERS_TEXTE.at(-1)} %`)?.largeur || 0);
        const groupe = largeurMoins + largeurPlus + valeur + 2*espace;
        const libelles = ["AcScrToGrTopTxtTop","AcScrToGrTopTxtMid"];
        const largeurLibelles = m.AcScrToGrTopTxtMid.largeur;
        const police = this.nomsPolice;
        const largeursPolice = police.map(n => Math.max(this.base(n,"width",80),(this.mesurer(c(n)?.textBlock ?? c(`${n}RectTxt`))?.largeur || 0)+2*(Number(c(n)?.thickness)||0)*ratio));
        const hauteurPolice = police.map(n => Math.max(this.base(n,"height",60),this.mesurer(c(n)?.textBlock ?? c(`${n}RectTxt`))?.hauteur || 0));
        const switchTxt = this.mesurer(c("AcEspaTextTxt"));
        const largeurSwitch = switchTxt ? switchTxt.largeur + switchTxt.taille*2.35 + E.interrupteur*ratio + 2*espace + marge : 0;
        const ref = this.a.largeur;
        const proportionnelle = ref.endsWith("%") ? parseFloat(ref)*disponible/100 : parseFloat(ref)*ratio;
        // Symétriser la marge de référence du panneau sans déplacer les menus classiques.
        if (this.policesHorizontales) {
            const gauche = this.panneau.horizontalAlignment === BABYLON.GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
            const ref = this.a.decalagePanneau;
            if (ref) { const v = Math.abs(parseFloat(ref)); const u = ref.endsWith("%") ? "%" : "px";
                const cible = `${gauche ? v : -v}${u}`; if (this.panneau.left !== cible) this.panneau.left = cible; }
        }
        const decalage = Math.abs(Number(this.panneau.leftInPixels) || 0);
        const maximum = Math.max(1, Math.min(disponible*(this.a.configuration.largeurMaxRatio ?? .98), disponible-2*decalage-2));
        const sections = this.mesurerSections(ratio);
        const largeur = calculerLargeurAccess({ proportionnelle, maximum, minimums: [
            (m.AccesTitle.largeur + marge + largeurCroix + 4*espace)/.96,
            largeurLibelles + groupe + ecartCommandes + 2*marge + 2*espace + barre,
            m.AcScrToGrTopTxtTop.largeur + 4*espace + barre,
            m.AcPoliCaraTxt.largeur + marge + barre + 2*espace,
            (this.policesHorizontales ? 4 : 2)*Math.max(...largeursPolice) + (this.policesHorizontales ? 3 : 1)*E.colonnesPolice*ratio + (this.policesHorizontales ? 4*ratio : 0) + 2*marge + 2*espace + barre,
            largeurSwitch + marge + barre + 2*espace,
            sections.largeur + 2*marge + barre + 2*espace,
            m.AccesReintBtnTxt ? (m.AccesReintBtnTxt.largeur + 2*espace)/.95 : 0
        ].map(v=>v+2*(Number(this.panneau.thickness)||0)*ratio)});
        // Signature indépendante de la largeur actuelle : pas de boucle de croissance.
        const signature = JSON.stringify([ratio,disponible,panel.height,decalage,largeur.cible,largeur.requise,
            Object.values(m).map(x=>x ? [x.largeur,x.hauteur,x.taille] : null),
            this.textes.map(t=>[t.text,t.fontFamily,t.fontStyle,t.fontWeight,t.metadata?.trackingGrasRatio]),
            largeursPolice,hauteurPolice,groupe,largeurSwitch,this.hauteurInterrupteur, c("AccesReintBtn")?.isVisible, sections.signature]);
        if (signature === this.signature) return;
        this.signature = signature;
        this.fixer(this.panneau,"width",largeur.cible);
        const w = Math.max(1, largeur.cible - 2*espace - 2*(Number(this.panneau.thickness)||0)*ratio);
        const titreLargeur = Math.max(1, w - this.decalages.AccesTitle*ratio - largeurCroix - 2*espace);
        const hTitre = this.ajusterTexte(c("AccesTitle"),m.AccesTitle,titreLargeur);
        this.fixer(c("AccesTitle"),"left",this.decalages.AccesTitle*ratio);
        const disponibleCorps = Math.max(1, w-barre, this.policesHorizontales ? largeur.requise-barre-2*espace-2*(Number(this.panneau.thickness)||0)*ratio : 0);
        if (this.policesHorizontales) {
            const contenu = this.a.contenu;
            if (largeur.limiteAtteinte) this.fixer(contenu,"width",disponibleCorps+barre);
            else if (contenu.width !== "100%") contenu.width = "100%";
        }
        const largeurUtile = Math.max(1, disponibleCorps-2*marge);
        const enLigne = largeurLibelles + groupe + ecartCommandes <= largeurUtile;
        const largeurGauche = enLigne ? largeurLibelles : largeurUtile;
        const xTaille = marge + this.aligner(this.alignements.taille,largeurUtile,enLigne ? largeurLibelles+ecartCommandes+groupe : largeurUtile);
        const hValeur = Math.max(m.AcValTxt.hauteur,this.base("AcValTxt","height",40));
        const hMoins = largeurMoins, hPlus = largeurPlus;
        this.fixer(c("AcMinusBtn"),"width",largeurMoins); this.fixer(c("AcMinusBtn"),"height",hMoins);
        this.fixer(c("AcPlusBtn"),"width",largeurPlus); this.fixer(c("AcPlusBtn"),"height",hPlus);
        const hBoutons = Math.max(hMoins,hPlus,hValeur);
        const groupeSurDeuxLignes = groupe > largeurUtile;
        const groupeSurTroisLignes = groupeSurDeuxLignes && largeurMoins+largeurPlus+espace > largeurUtile;
        const hauteurGroupe = groupeSurTroisLignes ? hMoins+hPlus+hValeur+2*espace : groupeSurDeuxLignes ? hBoutons+hValeur+espace : hBoutons;
        let haut = marge;
        const titre = c(libelles[0]);
        const hEntete = this.ajusterTexte(titre,m[libelles[0]],largeurUtile);
        this.fixer(titre,"left",marge); this.fixer(titre,"top",haut);
        haut += hEntete+E.titreTaille*ratio;
        const t = c(libelles[1]);
        const h = this.ajusterTexte(t,m[libelles[1]],largeurGauche);
        this.fixer(t,"left",xTaille);
        this.fixer(t,"top",enLigne ? haut+Math.max(0,(hauteurGroupe-h)/2) : haut);
        const hautGroupe = enLigne ? haut+Math.max(0,(h-hauteurGroupe)/2) : haut+h+ecartCommandes;
        haut += (enLigne ? Math.max(h,hauteurGroupe) : h+ecartCommandes+hauteurGroupe) + E.taillePolice*ratio;
        const xGroupe = enLigne ? xTaille+largeurLibelles+ecartCommandes : marge+this.aligner(this.alignements.taille,largeurUtile,Math.min(groupe,largeurUtile));
        this.fixer(c("AcMinusBtn"),"left",xGroupe);
        this.fixer(c("AcMinusBtn"),"top",hautGroupe+(groupeSurTroisLignes ? 0 : (hBoutons-hMoins)/2));
        this.fixer(c("AcPlusBtn"),"left",groupeSurTroisLignes ? xGroupe : groupeSurDeuxLignes ? xGroupe+largeurMoins+espace : xGroupe+largeurMoins+valeur+2*espace);
        this.fixer(c("AcPlusBtn"),"top",groupeSurTroisLignes ? hautGroupe+hMoins+espace : hautGroupe+(hBoutons-hPlus)/2);
        this.fixer(c("AcValTxt"),"width",Math.min(valeur,largeurUtile));
        this.fixer(c("AcValTxt"),"height",hValeur);
        this.fixer(c("AcValTxt"),"left",groupeSurDeuxLignes ? xGroupe : xGroupe+largeurMoins+espace);
        this.fixer(c("AcValTxt"),"top",groupeSurTroisLignes ? hautGroupe+hMoins+hPlus+2*espace : groupeSurDeuxLignes ? hautGroupe+hBoutons+espace : hautGroupe+(hBoutons-hValeur)/2);
        const libellePolice = c("AcPoliCaraTxt");
        const xLibellePolice = this.decalages.AcPoliCaraTxt*ratio;
        const hLibellePolice = this.ajusterTexte(libellePolice,m.AcPoliCaraTxt,Math.max(1,disponibleCorps-xLibellePolice-marge));
        this.fixer(libellePolice,"left",xLibellePolice); this.fixer(libellePolice,"top",0);
        const ecartColonnes = E.colonnesPolice*ratio, ecartRangees = E.rangeesPolice*ratio;
        const largeurCellule = Math.max(...largeursPolice), hauteurCellule = Math.max(...hauteurPolice);
        const nbColonnes = this.policesHorizontales ? 4 : 2*largeurCellule+ecartColonnes <= largeurUtile ? 2 : 1;
        const nbRangees = Math.ceil(police.length/nbColonnes);
        // La grille GUI reste en place. En largeur extrême, passer à une colonne.
        if (nbColonnes !== this.colonnesPolice) {
            for (const n of police) this.zonePolices.removeControl(c(n));
            while (this.zonePolices.rowCount > nbRangees) this.zonePolices.removeRowDefinition(this.zonePolices.rowCount-1);
            while (this.zonePolices.columnCount > nbColonnes) this.zonePolices.removeColumnDefinition(this.zonePolices.columnCount-1);
            while (this.zonePolices.rowCount < nbRangees) this.zonePolices.addRowDefinition(1,false);
            while (this.zonePolices.columnCount < nbColonnes) this.zonePolices.addColumnDefinition(1,false);
            police.forEach((n,i)=>this.zonePolices.addControl(c(n),Math.floor(i/nbColonnes),i%nbColonnes));
            this.colonnesPolice = nbColonnes;
        }
        const largeurZone = nbColonnes*largeurCellule+(nbColonnes-1)*ecartColonnes;
        const hApercus = nbRangees*hauteurCellule+(nbRangees-1)*ecartRangees;
        const G = BABYLON.GUI.Control;
        police.forEach((n,i)=>{
            const b=c(n);
            b.horizontalAlignment=G.HORIZONTAL_ALIGNMENT_LEFT;
            b.verticalAlignment=this.policesHorizontales ? G.VERTICAL_ALIGNMENT_CENTER : G.VERTICAL_ALIGNMENT_TOP;
            this.fixer(b,"width",this.policesHorizontales ? largeurCellule : largeursPolice[i]); this.fixer(b,"height",this.policesHorizontales ? hauteurCellule : hauteurPolice[i]);
            this.fixer(b,"left",0); this.fixer(b,"top",0);
        });
        if (!this.policesHorizontales) {
        for (let i=0;i<nbColonnes;i++) {
            const v=(largeurCellule+(i<nbColonnes-1?ecartColonnes:0))/largeurZone;
            const d=this.zonePolices.getColumnDefinition(i);
            if(d.isPixel||Math.abs(d.value-v)>1e-6)this.zonePolices.setColumnDefinition(i,v,false);
        }
        this.definirLignes(this.zonePolices,Array.from({length:nbRangees},(_,i)=>hauteurCellule+(i<nbRangees-1?ecartRangees:0)));
        }
        this.fixer(this.zonePolices,"left",marge+this.aligner(this.alignements.polices,largeurUtile,largeurZone));
        this.fixer(this.zonePolices,"top",hLibellePolice+E.policeApercus*ratio);
        // Le StackPanel horizontal conserve son espacement natif. Sa boîte
        // dispose de toute la largeur utile et d'une réserve d'arrondi ; ne pas
        // rogner les enfants à la limite du StackPanel (le ScrollViewer reste clipé).
        if(this.policesHorizontales) {
            this.zonePolices.clipChildren=false;
            this.zonePolices.clipContent=false;
        }
        this.fixer(this.zonePolices,"width",this.policesHorizontales ? Math.max(largeurZone+4*ratio,largeurUtile) : largeurZone);
        this.fixer(this.zonePolices,"height",hApercus);
        const hPolice = hLibellePolice+E.policeApercus*ratio+hApercus+E.policeEspacement*ratio;
        const ligne = c("AcEspaTextStaPan");
        const hSwitch = Math.max(switchTxt?.hauteur || 0, this.hauteurInterrupteur, (switchTxt?.taille || 0)*1.3)+Math.max(E.bas,4)*ratio;
        this.fixer(ligne,"left",this.decalages.AcEspaTextStaPan*ratio); this.fixer(ligne,"top",0);
        this.fixer(ligne,"width",Math.max(1,disponibleCorps-this.decalages.AcEspaTextStaPan*ratio-marge)); this.fixer(ligne,"height",hSwitch);
        this.definirLignes(this.section,[haut,hPolice,hSwitch]);
        const hSection = haut+hPolice+hSwitch;
        const autresHauteurs = this.placerSections(sections, largeurUtile, marge, ratio);
        const hReset = m.AccesReintBtnTxt ? this.ajusterTexte(c("AccesReintBtnTxt"),m.AccesReintBtnTxt,Math.max(1,largeur.cible*.95-2*espace)) + 2*espace : 0;
        // Réserver le scroll d'origine sans répartir l'excédent dans TEXTE.
        const hauteursCorps = this.a.reserverDisposition({
            hauteurTitre: Math.max(hTitre,Number(croix?.heightInPixels)||0)+2*espace,
            hauteurReset:hReset, hauteurCorps:hSection, hauteurPanneau:panel.height,
            calculerCorps: base => autresHauteurs.length ? [hSection,...autresHauteurs] : repartirHauteursAccess(hSection,base,this.a.lignesContenu,ratio)
        });
        if (hauteursCorps) this.definirLignes(this.a.contenu,hauteursCorps);
        this.interrupteur?.()?.invaliderMesures?.();
        this.diagnostic = { ...largeur, largeurLibelles, largeurGroupe:groupe, hauteurTitre:hTitre,
            retourLigneCommandes: !enLigne, retourLignePolices: nbColonnes === 1, manquePlaceBoutons: Math.max(largeurMoins,largeurPlus,valeur,...largeursPolice) > largeurUtile };
        this.texture.markAsDirty?.();
    }
}
