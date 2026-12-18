import { mesurerDebordementMSDF } from "./msdf/ServiceRenduMSDFGUI.js";
import { constantesInterface } from "../../Configuration/constantesInterface.js";
import { mesurerTexteAvecEspacement, ratioEspacementGras } from "../../Domain/interface/EspacementGrasProportionnel.js";

// Les trois grilles existantes restent propriétaires de la disposition interne.
const BOUTONS = [
    ["ImpBtn", "ImpBtnGrid", "ImpBtnTxt", "ImpDropBtnTxt"],
    ["AppBtn", "AppBtnGrid", "AppBtnTxt", "AppDropBtnTxt"],
    ["LoupeBtn", "LoupeBtnGrid", "LoupeBtnText", "LoupeRect"]
];
const nombre = (v, defaut = 0) => Number.isFinite(parseFloat(v)) ? parseFloat(v) : defaut;
const proportion = v => typeof v === "string" && v.endsWith("%") ? nombre(v) / 100 : NaN;

/** Toutes les dimensions reçues sont en pixels de texture, jamais en pixels CSS. */
export function calculerLargeurMainMenu({ largeurParent, reference, reserveOnglet, bordureMenu, boutons }) {
    const requise = Math.max(reference, ...boutons.map(b =>
        bordureMenu + (Math.max(b.texte / b.partTexte, b.icone / b.partIcone) + b.bordure) / b.partBouton
    ));
    const maximum = Math.max(1, largeurParent - reserveOnglet);
    // Garder le menu et son onglet dans la texture, même sur une petite fenêtre.
    return { requise, cible: Math.min(requise, maximum), limiteAtteinte: requise > maximum };
}

/** Calcul en pixels de texture ; les hauteurs nécessaires ne sont jamais réduites. */
export function calculerHauteurMainMenu({ hauteurs, disponible, espacementReference, defaut = false }) {
    const somme = hauteurs.reduce((a, b) => a + b, 0);
    const intervalles = Math.max(0, hauteurs.length - 1);
    const espacement = defaut || !intervalles ? espacementReference
        : Math.min(espacementReference, Math.max(0, (disponible - somme) / intervalles));
    const contenu = somme + intervalles * espacement;
    return { hauteurs, espacement, contenu, disponible, limiteAtteinte: contenu > disponible + .01 };
}

/** Phases 3.2–3.4 : largeur et hauteur des trois boutons, sans changer leur parent. */
export class ServiceDispositionMainMenuGUI {
    constructor({ etatApplication, serviceAnimationGUI, serviceStyleInterfaceGUI }) {
        this.style = serviceStyleInterfaceGUI;
        this.etat = etatApplication;
        this.animationMenu = serviceAnimationGUI;
        this.texture = etatApplication.gui.advancedTexture;
        this.ctx = document.createElement("canvas").getContext("2d");
        this.menu = this.texture.getControlByName("MainMenuRect");
        this.onglet = this.texture.getControlByName("FlecheMenuRect");
        const chercher = (racine, nom) => {
            if (!racine) return null;
            if (racine.name === nom) return racine;
            for (const enfant of racine.children ?? []) {
                const resultat = chercher(enfant, nom);
                if (resultat) return resultat;
            }
            return null;
        };
        this.boutons = BOUTONS.map(([b,g,t,i]) => {
            const bouton = chercher(this.menu, b);
            const grille = chercher(bouton, g);
            return { bouton, grille, texte: chercher(grille,t), icone: chercher(grille,i) };
        })
            .filter(({bouton,grille,texte,icone}) => bouton && grille && texte && icone && this.appartientAuMenu(bouton));
        // Les noms existent aussi dans le menu destiné à disparaître : chercher
        // exclusivement sous MainMenuRect. Les références sont capturées avant le zoom.
        this.pile = chercher(this.menu, "MainStaPan");
        // main.js instancie ce service juste après le chargement du JSON,
        // avant initialiserMenu() et ajusterDispositionMenuPrincipal().
        // Ne jamais recapturer cette référence après un zoom ou un resize.
        this.basePile = this.pile ? Object.freeze({
            alignement: this.pile.verticalAlignment,
            top: this.lireValeurReference(this.pile, "top"),
            hauteur: this.lireValeurReference(this.pile, "height")
        }) : null;
        this.pied = chercher(this.menu, "BotGrid");
        this.quitter = chercher(this.menu, "FermBtn");
        this.grilleQuitter = chercher(this.quitter, "FermBtnGrid");
        this.texteQuitter = chercher(this.grilleQuitter, "FermBtnTxt");
        this.croixQuitter = chercher(this.grilleQuitter, "FermBtnIco");
        this.catalogueVignettes = chercher(this.menu, "ImpoCatalogueScroll");
        // Ces libellés sont dimensionnés par la disposition du menu, même à
        // 100 %. L’AutoFit ne doit jamais réduire leur taille de lecture.
        for (const texte of [...this.boutons.map(b => b.texte), this.texteQuitter]) {
            if (!texte) continue;
            texte.metadata ??= {};
            texte.metadata.nePasAutoFit = true;
        }
        // Dans le JSON, la croix est dans un Rectangle de la première cellule.
        this.carreQuitter = this.croixQuitter?.parent;
        this.acces = chercher(this.pied, "AccesBtn");
        this.triangleOnglet = chercher(this.onglet, "FlecheMenuBtnTxt");
        this.referencesIcones = this.boutons.map(({icone}) => this.referenceIcone(icone));
        this.referenceAcces = this.referenceIcone(this.acces);
        this.rayonAccesReference = nombre(this.acces?.cornerRadius, 50);
        this.referenceOnglet = this.referenceIcone(this.onglet);
        this.referenceTriangle = this.referenceIcone(this.triangleOnglet);
        // Le triangle est piloté par la disposition, pas par la police de lecture.
        if (this.triangleOnglet && this.referenceTriangle.valeurs.every(v => v > 0)) {
            this.triangleOnglet.metadata ??= {};
            this.triangleOnglet.metadata.nePasModifierTailleTexte = true;
            this.triangleOnglet.metadata.nePasAutoFit = true;
        }
        this.referenceQuitter = this.referenceIcone(this.quitter);
        this.referenceHauteurQuitter = proportion(this.quitter?.height);
        this.referencePied = proportion(this.pied?.height);
        this.colonnesQuitter = [0,1].map(i => Number(this.grilleQuitter?.getColumnDefinition?.(i)?.value));
        this.geometrieSupplementaireActive = false;
        this.referencesHauteurs = this.boutons.map(({ bouton }) => this.lireHauteurReference(bouton));
        this.espacementReference = Number(this.pile?.spacing);
        this.surResize = () => this.planifierResize();
        this.surPolices = () => this.actualiser(this.parametres);
        window.addEventListener("resize", this.surResize, { passive: true });
        document.fonts?.addEventListener?.("loadingdone", this.surPolices);
        etatApplication.scenes?.sceneGUI?.onDisposeObservable?.add?.(() => this.detruire());
    }
    appartientAuMenu(c) {
        for (; c; c = c.parent) if (c === this.menu) return true;
        return false;
    }
    detruire() {
        window.removeEventListener("resize", this.surResize);
        document.fonts?.removeEventListener?.("loadingdone", this.surPolices);
        clearTimeout(this.timerResize);
        this.annulerAnimation();
    }
    planifierResize() {
        clearTimeout(this.timerResize);
        this.timerResize = setTimeout(() => this.actualiser(this.parametres, { animer: false }), 80);
    }
    pixels(c, prop) {
        const valeur = c?.[`${prop}InPixels`];
        if (Number.isFinite(valeur)) return Math.max(0, valeur);
        return Math.max(0, nombre(c?.[prop]) * (Number(this.texture.idealRatio) || 1));
    }
    bordures(c) {
        return 2 * Math.max(0, nombre(c?.thickness));
    }
    ratio(prop, c) {
        return c?.[`_${prop}`]?.ignoreAdaptiveScaling ? 1 : (Number(this.texture.idealRatio) || 1);
    }
    lireHauteurReference(c) {
        // Le getter height peut déjà inclure idealRatio : lire la valeur de
        // référence Babylon, puis écrire uniquement via le setter public.
        if (c?._height?.isPixel && Number.isFinite(c._height.value)) return c._height.value;
        if (!String(c?.height).endsWith("px")) return NaN;
        return nombre(c.height, NaN) / this.ratio("height", c);
    }
    dimensionVerticale(c, prop, parent) {
        const part = proportion(c?.[prop]);
        if (Number.isFinite(part)) return parent * part;
        const u = c?.[`_${prop}`];
        if (u?.isPixel && Number.isFinite(u.value)) return u.value * this.ratio(prop, c);
        return nombre(c?.[`${prop}InPixels`], nombre(c?.[prop]));
    }
    lireReference(c, prop) {
        const u = c?.[`_${prop}`];
        if (u?.isPixel && Number.isFinite(u.value)) return u.value;
        if (!String(c?.[prop]).endsWith("px")) return NaN;
        return nombre(c[prop], NaN) / this.ratio(prop,c);
    }
    lireValeurReference(c, prop) {
        const v = this.lireReference(c, prop);
        return Number.isFinite(v) ? `${v}px` : c[prop];
    }
    restaurerDispositionPileReference() {
        if (!this.pile || !this.basePile) return;
        this.pile.height = this.basePile.hauteur;
        this.pile.top = this.basePile.top;
        this.pile.verticalAlignment = this.basePile.alignement;
    }
    referenceIcone(c) {
        const texte = c?.getClassName?.() === "TextBlock";
        const props = texte ? ["fontSize"] : ["width", "height"];
        return { c, props, valeurs: props.map(p => this.lireReference(c,p)) };
    }
    pixelsReference(ref, prop, facteur = 1) {
        const i = ref?.props.indexOf(prop) ?? -1;
        return i >= 0 ? ref.valeurs[i] * this.ratio(prop,ref.c) * facteur : 0;
    }
    /** Origine verticale dans le référentiel du parent, en pixels de texture. */
    positionVerticale(c, hauteur, parent) {
        const offset = this.dimensionVerticale(c, "top", parent);
        return (c.verticalAlignment === 0 ? 0 : c.verticalAlignment === 1 ? parent-hauteur : (parent-hauteur)/2) + offset;
    }
    preparerIcones(parametres, defaut, largeurParent, facteurCible = null) {
        const viewport = Number(this.texture.getSize?.()?.height);
        if (!(viewport > 0) || !this.quitter || !this.grilleQuitter || !this.texteQuitter || !this.carreQuitter || !this.croixQuitter
            || !this.grilleQuitter.setColumnDefinition || !this.colonnesQuitter.every(v => v > 0)
            || !(this.referenceHauteurQuitter > 0 && this.referencePied > 0)) return null;
        const refs = [...this.referencesIcones, this.referenceAcces, this.referenceOnglet, this.referenceTriangle];
        if (refs.some(r => !r.c || !r.valeurs.every(v => v > 0))) return null;
        const facteur = facteurCible ?? Math.max(1, Math.min(2, (Number(parametres.pourcentageTexte) || 100) / 100));
        const interieur = Math.max(1, this.dimensionVerticale(this.menu,"height",viewport)-this.bordures(this.menu));
        const ratio = this.ratio("height",this.menu);
        const hBase = interieur * this.referenceHauteurQuitter;
        const lBase = this.pixelsReference(this.referenceQuitter,"width");
        const partBase = this.colonnesQuitter[0]/(this.colonnesQuitter[0]+this.colonnesQuitter[1]);
        const coteBase = Math.min(hBase,lBase*partBase);
        // Le carré de fermeture suit le libellé, pas le pourcentage global.
        const tailleQuitter = Number(this.texteQuitter.fontSizeInPixels) || 0;
        const esp = parametres.espacementTexte === true;
        const gap = 12*ratio;
        const hauteurTexteQuitter = this.mesurerHauteurTexte(this.texteQuitter);
        const largeurTexteQuitter = this.mesurerTexte(this.texteQuitter, esp);
        // Même avec les préférences par défaut, adapter la géométrie si le
        // référentiel de texture ou les métriques de la police ne suffisent pas.
        defaut = defaut && hBase >= hauteurTexteQuitter
            && lBase * (1-partBase) >= largeurTexteQuitter + gap;
        const cote = defaut ? coteBase : Math.max(coteBase, Math.ceil(tailleQuitter * 1.15));
        const hauteurQuitter = defaut ? hBase : Math.max(cote,hauteurTexteQuitter,hBase);
        const largeurQuitter = defaut ? lBase : Math.max(lBase,cote+gap+largeurTexteQuitter);
        // Réserve des colonnes du pied (la cellule AccesBtn occupe 30 %).
        // Le pied ne grandit que si la taille de l'icône dépasse sa hauteur initiale.
        const facteurAcces = Math.min(facteur, Math.max(1, interieur*.25 / this.pixelsReference(this.referenceAcces,"height")));
        const hauteurPied = Math.max(interieur*this.referencePied,
            this.pixelsReference(this.referenceAcces,"height",facteurAcces)+16*ratio);
        // L'onglet n'est pas un libellé de lecture : croissance modérée, sans
        // monopoliser la zone centrale. Ne jamais le réduire sous sa taille initiale.
        const facteurOnglet = 1;
        const largeurOnglet = this.pixelsReference(this.referenceOnglet,"width",facteurOnglet);
        const reserveQuitter = (largeurQuitter+this.bordures(this.menu))/(1-Math.abs(proportion(this.quitter.left)||0));
        const reserveAcces = this.pixelsReference(this.referenceAcces,"width",facteurAcces)/.28+this.bordures(this.menu);
        // La référence du JSON est indépendante de la géométrie animée.
        // Les pourcentages se recalculent naturellement avec le viewport.
        if (!this.basePile) return null;
        const base = this.basePile;
        const convertir = (valeur, prop) => Number.isFinite(proportion(valeur))
            ? proportion(valeur)*interieur : nombre(valeur)*this.ratio(prop,this.pile);
        const hauteurPileBase = convertir(base.hauteur,"height");
        const offsetBase = convertir(base.top,"top");
        const topPileBase = (base.alignement === 0 ? 0 : base.alignement === 1 ? interieur-hauteurPileBase : (interieur-hauteurPileBase)/2) + offsetBase;
        const topQuitter = this.positionVerticale(this.quitter,hauteurQuitter,interieur);
        // Le pied reste ancré en bas. La pile occupe uniquement la zone entre
        // le bas de Quitter et le haut du pied, avec des marges fixes.
        const topPile = defaut ? topPileBase : Math.max(0,topPileBase,topQuitter+hauteurQuitter+20*ratio);
        const hautPied = this.positionVerticale(this.pied,defaut ? interieur*this.referencePied : hauteurPied,interieur);
        const hauteurPile = defaut ? hauteurPileBase : Math.max(0,hautPied-topPile-8*ratio);
        return { facteur, facteurAcces, facteurOnglet, largeurOnglet, reserveQuitter, reserveAcces,
            hauteurQuitter, largeurQuitter, cote, partQuitter: defaut ? partBase : (cote+gap)/largeurQuitter,
            hauteurPied: defaut ? interieur*this.referencePied : hauteurPied, topPile, hauteurPile,
            topQuitter, hautPied, interieur, defaut };
    }
    mesurerHauteurTexte(t, pictogramme = false, tailleCible = null) {
        const taille = tailleCible ?? Number(t.fontSizeInPixels);
        if (!(taille > 0) || !this.ctx) return 0;
        const famille = String(t.fontFamily || "Arial");
        this.ctx.font = `${t.fontStyle || "normal"} ${t.fontWeight || "400"} ${taille}px ${famille.includes(",") || /^["']/.test(famille) ? famille : `"${famille}"`}`;
        this.ctx.textBaseline = "alphabetic";
        const chaine = String(t.metadata?.texteOriginal ?? t.text ?? "");
        const m = this.ctx.measureText(chaine);
        const msdf = pictogramme ? null : mesurerDebordementMSDF(t, chaine, this.ctx, { taille });
        const hauteur = Math.max(taille * 1.15, (msdf?.ascent||0)+(msdf?.descent||0),
            (m.fontBoundingBoxAscent || 0) + (m.fontBoundingBoxDescent || 0),
            (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0));
        // Réserve pour accents, contour et déplacement du centrage optique.
        const centrage = constantesInterface.centrageOptiqueBoutons;
        const reserveCentrage = pictogramme || centrage?.actif === false ? 0 : Math.min(nombre(centrage?.decalageMaxPx, 8), taille * .25);
        const marge = Math.max(4, taille * .08, nombre(t.outlineWidth)) + reserveCentrage;
        return Math.ceil(hauteur + 2 * marge + this.pixels(t,"paddingTop") + this.pixels(t,"paddingBottom"));
    }
    calculerDispositionVerticale(defaut, icones = null) {
        if (!this.pile || !this.pied || !Number.isFinite(this.espacementReference)
            || this.referencesHauteurs.some(h => !(h > 0))
            || this.boutons.some(({bouton}) => bouton.parent !== this.pile)
            || this.pile.children?.some(c => c.isVisible !== false && !c.notRenderable && !this.boutons.some(b => b.bouton === c))) return null;
        const viewport = Number(this.texture.getSize?.()?.height);
        if (!(viewport > 0)) return null;
        const hauteurMenu = this.dimensionVerticale(this.menu, "height", viewport);
        const interieur = Math.max(0, hauteurMenu - this.bordures(this.menu));
        const hauteurPile = this.dimensionVerticale(this.pile, "height", interieur);
        const hautPile = this.positionVerticale(this.pile, hauteurPile, interieur);
        const hautPied = this.positionVerticale(this.pied, this.dimensionVerticale(this.pied, "height", interieur), interieur);
        const disponible = Math.max(0, (icones ? Math.min(icones.hauteurPile, icones.hautPied - icones.topPile - 8 * this.ratio("height", this.menu)) : Math.min(hauteurPile, hautPied - hautPile - 8 * this.ratio("height", this.menu)))
            - this.pixels(this.pile,"paddingTop") - this.pixels(this.pile,"paddingBottom"));
        const ratios = this.boutons.map(({bouton}) => this.ratio("height", bouton));
        const besoins = this.boutons.map(({bouton,grille,texte,icone},i) => {
            const reference = this.referencesHauteurs[i] * ratios[i];
            const partGrille = proportion(grille.height), partTexte = proportion(texte.height);
            if (!(partGrille > 0 && partTexte > 0)) return reference;
            const texteNecessaire = this.mesurerHauteurTexte(texte) / partTexte;
            // Réserver la taille cible des pictogrammes, sans réduire le texte.
            const iconeNecessaire = icone.getClassName?.() === "TextBlock"
                ? this.mesurerHauteurTexte(icone, true, icones ? this.pixelsReference(this.referencesIcones[i],"fontSize",icones.facteur) : null)
                : icones ? this.pixelsReference(this.referencesIcones[i],"height",icones.facteur) : this.pixels(icone,"height");
            const margeBouton = this.bordures(bouton) + this.pixels(bouton,"paddingTop") + this.pixels(bouton,"paddingBottom");
            return Math.max(reference, Math.ceil(Math.max(texteNecessaire, iconeNecessaire + 20 * ratios[i]) / partGrille + margeBouton));
        });
        const hauteurCommune = Math.max(...besoins);
        const hauteurs = besoins.map(() => hauteurCommune);
        const ratioEspacement = Number(this.texture.idealRatio) || 1;
        const resultat = calculerHauteurMainMenu({ hauteurs, disponible,
            espacementReference: this.espacementReference * ratioEspacement, defaut });
        return { ...resultat, cibles: hauteurs.map((h,i) => h / ratios[i]),
            espacementCible: resultat.espacement / ratioEspacement };
    }
    mesurerTexte(t, espacement, pictogramme = false, tailleCible = null, texteCible = null) {
        const taille = tailleCible ?? Number(t.fontSizeInPixels);
        if (!(taille > 0) || !this.ctx) return 0;
        const famille = String(t.fontFamily || "Arial");
        this.ctx.font = `${t.fontStyle || "normal"} ${t.fontWeight || "400"} ${taille}px ${famille.includes(",") || /^["']/.test(famille) ? famille : `"${famille}"`}`;
        this.ctx.textAlign = "left";
        const tracking = pictogramme ? 0 : (Number(t.metadata?.ratioEspacementBase) || 0) + (espacement ? ratioEspacementGras(constantesInterface.espacementSupplementaire) : 0);
        const chaine = String(texteCible ?? t.metadata?.texteOriginal ?? t.text ?? "");
        const textes = pictogramme ? [chaine, "▶", "▼"] : [chaine];
        const margeBase = Math.max(3, taille * .08, nombre(t.outlineWidth));
        const largeur = Math.max(...textes.map(chaine => {
            const mesure = this.ctx.measureText(chaine);
            const msdf = pictogramme ? null : mesurerDebordementMSDF(t, chaine, this.ctx, { taille, tracking });
            const avance = mesurerTexteAvecEspacement(this.ctx, chaine, tracking, taille);
            const marge = Math.max(margeBase,msdf?.gauche||0,msdf?.droite||0);
            return Math.max(avance, (mesure.actualBoundingBoxLeft || 0) + (mesure.actualBoundingBoxRight || 0)) + 2*marge;
        }));
        return Math.ceil(largeur + this.pixels(t,"paddingLeft") + this.pixels(t,"paddingRight"));
    }
    mesurerBouton({bouton,grille,texte,icone}, espacement, ref = null, facteur = 1) {
        const defs = [grille.getColumnDefinition?.(0), grille.getColumnDefinition?.(1)];
        const total = defs.reduce((s,d) => s + (Number(d?.value) || 0), 0);
        // Ne pas deviner la disposition d'une grille différente du JSON actuel.
        if (!(total > 0) || defs.some(d => !d || d.isPixel || !(d.value > 0))) return null;
        const partBouton = proportion(bouton.width);
        const partGrille = proportion(grille.width);
        const partLibelle = proportion(texte.width);
        const decalage = Math.abs(proportion(texte.left) || 0);
        if (!(partBouton > 0 && partGrille > 0 && partLibelle > 0 && decalage < partLibelle)) return null;
        return {
            texte: this.mesurerTexte(texte, espacement) / (partLibelle - decalage),
            icone: icone.getClassName?.() === "TextBlock" ? this.mesurerTexte(icone, false, true, ref ? this.pixelsReference(ref,"fontSize",facteur) : null) + 20 * this.ratio("fontSize",icone) : (ref ? this.pixelsReference(ref,"width",facteur) : this.pixels(icone,"width")) + 20 * this.ratio("width",icone),
            partTexte: defs[0].value / total * partGrille,
            partIcone: defs[1].value / total * partGrille,
            partBouton,
            bordure: this.bordures(bouton) + this.pixels(bouton,"paddingLeft") + this.pixels(bouton,"paddingRight")
        };
    }
    /** Réserve la largeur d'un mot entier par colonne, sans réduire la police.
     * Le catalogue reste un prototype statique ; les cartes se mesureront
     * également lorsqu'elles seront générées à partir du catalogue dynamique.
     */
    reserveLargeurCatalogue(espacement) {
        const scroll = this.catalogueVignettes;
        if (!scroll || scroll.isVisible === false || scroll.notRenderable === true) return 0;
        const grille = scroll.children?.find(c => c.name === "ImpoCatalogueGrid")
            ?? scroll.getDescendants?.().find(c => c.name === "ImpoCatalogueGrid");
        if (!grille) return 0;
        const colonnes = grille.columnCount ?? 2;
        const partScroll = proportion(scroll.width);
        const partGrille = proportion(grille.width);
        if (!(colonnes > 0 && partScroll > 0 && partGrille > 0)) return 0;
        let largeurCellule = 0;
        for (const carte of grille.children ?? []) {
            if (carte.isVisible === false) continue;
            const texte = carte.children?.find(c => c.metadata?.roleLibelleCatalogue === true);
            const partCarte = proportion(carte.width);
            const partTexte = proportion(texte?.width);
            if (!texte || !(partCarte > 0 && partTexte > 0)) continue;
            const mots = String(texte.metadata?.texteOriginal ?? texte.text ?? "").split(/\s+/).filter(Boolean);
            const largeur = Math.max(0, ...mots.map(mot => this.mesurerTexte(texte, espacement, false, null, mot)));
            largeurCellule = Math.max(largeurCellule, (largeur/partTexte + this.bordures(carte))/partCarte);
        }
        if (!largeurCellule) return 0;
        const barre = nombre(scroll.barSize) * Math.max(1, this.ratio("width",scroll));
        return (largeurCellule*colonnes/partGrille + barre + this.bordures(scroll))/partScroll + this.bordures(this.menu);
    }
    actualiser(parametres, { animer = true } = {}) {
        if (!parametres || !this.menu || !this.ctx || this.boutons.length !== BOUTONS.length) return;
        this.parametres = { ...parametres };
        const base = this.etat.gui.dimensionsInitiales?.menu?.largeur;
        const partReference = proportion(base);
        const largeurParent = Number(this.texture.getSize?.()?.width);
        if (!(partReference > 0 && largeurParent > 0)) return;
        const defaut = (parametres.pourcentageTexte ?? 100) === 100
            && (parametres.police ?? constantesInterface.policeDefaut) === constantesInterface.policeDefaut
            && parametres.espacementTexte !== true && parametres.gras !== true
            && (parametres.taillePolice ?? constantesInterface.taillePoliceDefaut) === constantesInterface.taillePoliceDefaut
            && this.etat.accessibilite?.actif !== true;
        // Les pictogrammes conservent leurs dimensions graphiques de référence.
        const facteurDemande = 1;
        const calculer = facteur => {
            const icones = this.preparerIcones(parametres,defaut,largeurParent,facteur);
            const mesures = this.boutons.map((b,i) => this.mesurerBouton(b,parametres.espacementTexte === true,icones ? this.referencesIcones[i] : null,icones?.facteur));
            if (mesures.some(m => !m || !(m.texte > 0))) return null;
            const resultat = calculerLargeurMainMenu({ largeurParent, reference: Math.max(largeurParent * partReference, icones ? Math.max(icones.reserveQuitter,icones.reserveAcces) : 0,
                    this.reserveLargeurCatalogue(parametres.espacementTexte === true)),
                reserveOnglet: icones?.largeurOnglet ?? this.pixels(this.onglet,"width"), bordureMenu: this.bordures(this.menu), boutons: mesures });
            const vertical = this.calculerDispositionVerticale(defaut,icones);
            return {icones,mesures,resultat,vertical};
        };
        let disposition = calculer(facteurDemande);
        if (!disposition) return;
        // Lorsque les dimensions ne suffisent plus, limiter uniquement la croissance
        // des pictogrammes. Ne jamais réduire la taille des libellés demandée.
        const depasse = d => d.resultat.limiteAtteinte || d.vertical?.limiteAtteinte;
        if (!defaut && disposition.icones && facteurDemande > 1 && depasse(disposition)) {
            let min = 1, max = facteurDemande;
            disposition = calculer(min) ?? disposition;
            if (!depasse(disposition)) {
                for (let i=0;i<8;i++) {
                    const milieu = (min+max)/2;
                    const essai = calculer(milieu);
                    if (!essai || depasse(essai)) max = milieu;
                    else { min = milieu; disposition = essai; }
                }
            }
        }
        const {icones,mesures,resultat,vertical} = disposition;
        for (const texte of [...this.boutons.map(b => b.texte), ...(icones ? [this.texteQuitter] : [])]) {
            texte.metadata ??= {};
            texte.metadata.largeurMainMenuDynamique = true;
            texte.metadata.nePasAutoFit = true;
            // Les paramètres texte sont appliqués avant ce service. Ne pas
            // réutiliser une signature de réduction d'un ancien AutoFit.
            delete texte.metadata.signatureAutoFit;
        }
        // Exactement la valeur du JSON au réglage par défaut.
        const cible = resultat.cible / largeurParent * 100;
        this.diagnostic = { ...resultat, reference: base, ciblePourcentage: cible, boutons: mesures, vertical, pictogrammes: icones ? {...icones, facteurDemande, limiteIcones: icones.facteur < facteurDemande || icones.facteurAcces < facteurDemande || icones.facteurOnglet < facteurDemande} : null };
        this.animerVers(cible, animer, vertical, icones);
    }
    annulerAnimation() {
        if (this.frame != null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }
    animerVers(cible, animer, vertical = null, icones = null) {
        if (!Number.isFinite(cible)) return;
        const depart = proportion(this.menu.width) * 100;
        if (!Number.isFinite(depart)) return;
        const cibleVerticale = vertical ? [...vertical.cibles, vertical.espacementCible] : [];
        const departVertical = vertical ? [...this.boutons.map(({bouton}) => this.lireHauteurReference(bouton)), Number(this.pile.spacing)] : [];
        const supplement = [];
        const ajouter = (c, prop, cible, depart = this.lireReference(c,prop)) => {
            if (c && Number.isFinite(cible) && Number.isFinite(depart)) supplement.push({depart,cible,appliquer: v => { const valeur = `${Math.round(Math.max(0,v)*1000)/1000}px`; if (c[prop] !== valeur) c[prop] = valeur; }});
        };
        const ajouterRef = (ref,facteur) => ref.props.forEach((p,i) => ajouter(ref.c,p,ref.valeurs[i]*facteur));
        const ajouterPixels = (c,p,v) => ajouter(c,p,v/this.ratio(p,c),this.dimensionVerticale(c,p,icones.interieur)/this.ratio(p,c));
        const gerer = icones && (!icones.defaut || this.geometrieSupplementaireActive);
        if (gerer) {
            this.geometrieSupplementaireActive = true;
            this.referencesIcones.forEach(r => ajouterRef(r,icones.facteur));
            ajouterRef(this.referenceAcces,icones.facteurAcces);
            // cornerRadius suit le diamètre dans les unités de référence GUI.
            // Babylon applique idealRatio au rayon comme à la largeur/hauteur.
            const rayonCible = this.rayonAccesReference * icones.facteurAcces;
            supplement.push({depart:nombre(this.acces.cornerRadius,this.rayonAccesReference),cible:rayonCible,
                appliquer: v => { this.acces.cornerRadius = v; }});
            ajouterRef(this.referenceOnglet,icones.facteurOnglet);
            ajouterRef(this.referenceTriangle,icones.facteurOnglet);
            ajouter(this.quitter,"width",icones.largeurQuitter/this.ratio("width",this.quitter));
            ajouterPixels(this.quitter,"height",icones.hauteurQuitter);
            ajouterPixels(this.pied,"height",icones.hauteurPied);
            const hauteurDepart = this.dimensionVerticale(this.pile,"height",icones.interieur);
            const topDepart = this.positionVerticale(this.pile,hauteurDepart,icones.interieur);
            ajouter(this.pile,"top",icones.topPile/this.ratio("top",this.pile),topDepart/this.ratio("top",this.pile));
            ajouterPixels(this.pile,"height",icones.hauteurPile);
            // La première colonne suit le carré ; la seconde reçoit tout le reste.
            const a = this.grilleQuitter.getColumnDefinition(0), b = this.grilleQuitter.getColumnDefinition(1);
            const departPart = a.value/(a.value+b.value);
            supplement.push({depart:departPart,cible:icones.partQuitter,appliquer: v => {
                this.grilleQuitter.setColumnDefinition(0,v,false);
                this.grilleQuitter.setColumnDefinition(1,1-v,false);
            }});
            const coteDepart = Math.min(this.pixels(this.carreQuitter,"width"),this.pixels(this.carreQuitter,"height"));
            const coteInitial = coteDepart > 0 ? coteDepart : icones.cote;
            ajouter(this.carreQuitter,"width",icones.cote/this.ratio("width",this.carreQuitter),coteInitial/this.ratio("width",this.carreQuitter));
            ajouter(this.carreQuitter,"height",icones.cote/this.ratio("height",this.carreQuitter),coteInitial/this.ratio("height",this.carreQuitter));
            const tailleX = this.lireReference(this.croixQuitter,"fontSize");
            const tailleXCible = Math.max(1,(icones.cote-this.bordures(this.carreQuitter))*.78/this.ratio("fontSize",this.croixQuitter));
            ajouter(this.croixQuitter,"fontSize",tailleXCible,Number.isFinite(tailleX)?tailleX:tailleXCible);
        }
        const cibleSupplement = supplement.map(s=>s.cible);
        const departSupplement = supplement.map(s=>s.depart);
        const memesValeurs = (a,b) => a?.length === b.length && b.every((v,i) => Math.abs(a[i]-v) < .001);
        if (animer && this.frame != null && Math.abs(this.cible - cible) < .001 && memesValeurs(this.cibleVerticale, cibleVerticale) && memesValeurs(this.cibleSupplement,cibleSupplement)) return;
        this.annulerAnimation();
        this.cible = cible;
        this.cibleVerticale = cibleVerticale;
        this.cibleSupplement = cibleSupplement;
        const appliquer = (v, progression) => {
            this.animationMenu.appliquerLargeurMenu(this.menu, this.onglet, v);
            if (gerer) this.pile.verticalAlignment = globalThis.BABYLON?.GUI?.Control?.VERTICAL_ALIGNMENT_TOP ?? 0;
            for (const s of supplement) s.appliquer(s.depart+(s.cible-s.depart)*progression);
            if (!vertical || departVertical.some(v => !Number.isFinite(v))) return;
            const valeurs = cibleVerticale.map((c,i) => departVertical[i] + (c-departVertical[i])*progression);
            // Le StackPanel reste seul responsable des positions top des boutons.
            this.boutons.forEach(({bouton},i) => {
                const h = Math.round(valeurs[i] * 1000) / 1000;
                if (Math.abs(this.lireHauteurReference(bouton)-h) > .0005) bouton.height = `${h}px`;
            });
            this.pile.spacing = valeurs.at(-1);
        };
        const finir = () => {
            appliquer(cible, 1);
            if (gerer) {
                if (icones.defaut) {
                    this.quitter.height = `${this.referenceHauteurQuitter*100}%`;
                    this.pied.height = `${this.referencePied*100}%`;
                    this.restaurerDispositionPileReference();
                    this.acces.cornerRadius = this.rayonAccesReference;
                    this.carreQuitter.width = this.carreQuitter.height = "100%";
                    this.grilleQuitter.setColumnDefinition(0,this.colonnesQuitter[0],false);
                    this.grilleQuitter.setColumnDefinition(1,this.colonnesQuitter[1],false);
                    this.geometrieSupplementaireActive = false;
                }
                this.style?.ajusterIconeFermeture(this.carreQuitter,this.croixQuitter);
            }
            // Au démarrage, aucune géométrie supplémentaire n'a encore été
            // appliquée. Restaurer aussi la pile dans ce cas, sans toucher aux icônes.
            if (icones?.defaut && !gerer) this.restaurerDispositionPileReference();
            this.etat.services?.texteResponsive?.planifierAjustement?.(0);
        };
        if (!animer || (Math.abs(depart - cible) < .001 && memesValeurs(departVertical, cibleVerticale) && memesValeurs(departSupplement,cibleSupplement)) || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || typeof requestAnimationFrame !== "function") {
            finir(); return;
        }
        const duree = constantesInterface.panneauAccessibilite.agrandissement.dureeMs ?? 200;
        if (duree <= 0) { finir(); return; }
        let debut;
        const etape = instant => {
            debut ??= instant;
            const t = Math.min(1,(instant-debut)/duree);
            const progression = 1-(1-t)**3;
            appliquer(depart + (cible-depart)*progression, progression);
            this.frame = t < 1 ? requestAnimationFrame(etape) : null;
            if (t >= 1) finir();
        };
        this.frame = requestAnimationFrame(etape);
    }
}
