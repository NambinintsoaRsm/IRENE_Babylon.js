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

/** Phases 3.2–3.3 : largeur et hauteur des trois boutons, sans changer leur parent. */
export class ServiceDispositionMainMenuGUI {
    constructor({ etatApplication, serviceAnimationGUI }) {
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
        this.pied = chercher(this.menu, "BotGrid");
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
    mesurerHauteurTexte(t, pictogramme = false) {
        const taille = Number(t.fontSizeInPixels);
        if (!(taille > 0) || !this.ctx) return 0;
        const famille = String(t.fontFamily || "Arial");
        this.ctx.font = `${t.fontStyle || "normal"} ${t.fontWeight || "400"} ${taille}px ${famille.includes(",") || /^["']/.test(famille) ? famille : `"${famille}"`}`;
        this.ctx.textBaseline = "alphabetic";
        const m = this.ctx.measureText(String(t.metadata?.texteOriginal ?? t.text ?? ""));
        const hauteur = Math.max(taille * 1.15,
            (m.fontBoundingBoxAscent || 0) + (m.fontBoundingBoxDescent || 0),
            (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0));
        // Réserve pour accents, contour et déplacement du centrage optique.
        const centrage = constantesInterface.centrageOptiqueBoutons;
        const reserveCentrage = pictogramme || centrage?.actif === false ? 0 : Math.min(nombre(centrage?.decalageMaxPx, 8), taille * .25);
        const marge = Math.max(4, taille * .08, nombre(t.outlineWidth)) + reserveCentrage;
        return Math.ceil(hauteur + 2 * marge + this.pixels(t,"paddingTop") + this.pixels(t,"paddingBottom"));
    }
    calculerDispositionVerticale(defaut) {
        if (!this.pile || !this.pied || !Number.isFinite(this.espacementReference)
            || this.referencesHauteurs.some(h => !(h > 0))
            || this.boutons.some(({bouton}) => bouton.parent !== this.pile)
            || this.pile.children?.some(c => c.isVisible !== false && !c.notRenderable && !this.boutons.some(b => b.bouton === c))) return null;
        const viewport = Number(this.texture.getSize?.()?.height);
        if (!(viewport > 0)) return null;
        const hauteurMenu = this.dimensionVerticale(this.menu, "height", viewport);
        const interieur = Math.max(0, hauteurMenu - this.bordures(this.menu));
        const hauteurPile = this.dimensionVerticale(this.pile, "height", interieur);
        const position = (c, h) => {
            const decalage = this.dimensionVerticale(c, "top", interieur);
            return (c.verticalAlignment === 0 ? 0 : c.verticalAlignment === 1 ? interieur - h : (interieur - h) / 2) + decalage;
        };
        const hautPile = position(this.pile, hauteurPile);
        const hautPied = position(this.pied, this.dimensionVerticale(this.pied, "height", interieur));
        const disponible = Math.max(0, Math.min(hauteurPile, hautPied - hautPile - 8 * this.ratio("height", this.menu))
            - this.pixels(this.pile,"paddingTop") - this.pixels(this.pile,"paddingBottom"));
        const ratios = this.boutons.map(({bouton}) => this.ratio("height", bouton));
        const hauteurs = this.boutons.map(({bouton,grille,texte,icone},i) => {
            const reference = this.referencesHauteurs[i] * ratios[i];
            if (defaut) return reference;
            const partGrille = proportion(grille.height), partTexte = proportion(texte.height);
            if (!(partGrille > 0 && partTexte > 0)) return reference;
            const texteNecessaire = this.mesurerHauteurTexte(texte) / partTexte;
            // Les pictogrammes conservent leur taille. Réserver leur espace actuel.
            const iconeNecessaire = icone.getClassName?.() === "TextBlock"
                ? this.mesurerHauteurTexte(icone, true) : this.pixels(icone,"height");
            const margeBouton = this.bordures(bouton) + this.pixels(bouton,"paddingTop") + this.pixels(bouton,"paddingBottom");
            return Math.max(reference, Math.ceil(Math.max(texteNecessaire, iconeNecessaire) / partGrille + margeBouton));
        });
        const ratioEspacement = Number(this.texture.idealRatio) || 1;
        const resultat = calculerHauteurMainMenu({ hauteurs, disponible,
            espacementReference: this.espacementReference * ratioEspacement, defaut });
        return { ...resultat, cibles: hauteurs.map((h,i) => h / ratios[i]),
            espacementCible: resultat.espacement / ratioEspacement };
    }
    mesurerTexte(t, espacement, pictogramme = false) {
        const taille = Number(t.fontSizeInPixels);
        if (!(taille > 0) || !this.ctx) return 0;
        const famille = String(t.fontFamily || "Arial");
        this.ctx.font = `${t.fontStyle || "normal"} ${t.fontWeight || "400"} ${taille}px ${famille.includes(",") || /^["']/.test(famille) ? famille : `"${famille}"`}`;
        this.ctx.textAlign = "left";
        const tracking = pictogramme ? 0 : (Number(t.metadata?.ratioEspacementBase) || 0) + (espacement ? ratioEspacementGras(constantesInterface.espacementSupplementaire) : 0);
        const chaine = String(t.metadata?.texteOriginal ?? t.text ?? "");
        const textes = pictogramme ? [chaine, "▶", "▼"] : [chaine];
        const largeur = Math.max(...textes.map(chaine => {
            const mesure = this.ctx.measureText(chaine);
            return Math.max(mesurerTexteAvecEspacement(this.ctx, chaine, tracking, taille), (mesure.actualBoundingBoxLeft || 0) + (mesure.actualBoundingBoxRight || 0));
        }));
        return Math.ceil(largeur + 2 * Math.max(3, taille * .08, nombre(t.outlineWidth)) + this.pixels(t,"paddingLeft") + this.pixels(t,"paddingRight"));
    }
    mesurerBouton({bouton,grille,texte,icone}, espacement) {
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
            icone: icone.getClassName?.() === "TextBlock" ? this.mesurerTexte(icone, false, true) : this.pixels(icone,"width") + 6,
            partTexte: defs[0].value / total * partGrille,
            partIcone: defs[1].value / total * partGrille,
            partBouton,
            bordure: this.bordures(bouton) + this.pixels(bouton,"paddingLeft") + this.pixels(bouton,"paddingRight")
        };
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
        const mesures = defaut ? [] : this.boutons.map(b => this.mesurerBouton(b,parametres.espacementTexte === true));
        if (mesures.some(m => !m || !(m.texte > 0))) return;
        for (const {texte} of this.boutons) {
            texte.metadata ??= {};
            texte.metadata.largeurMainMenuDynamique = !defaut;
            if (!defaut) {
                // Lors d'un passage depuis 100 %, l'AutoFit historique a pu réduire
                // la police. Les paramètres texte sont appliqués avant ce service.
                delete texte.metadata.signatureAutoFit;
            }
        }
        const resultat = calculerLargeurMainMenu({ largeurParent, reference: largeurParent * partReference,
            reserveOnglet: this.pixels(this.onglet,"width"), bordureMenu: this.bordures(this.menu), boutons: mesures });
        // Exactement la valeur du JSON au réglage par défaut.
        const cible = defaut ? partReference * 100 : resultat.cible / largeurParent * 100;
        const vertical = this.calculerDispositionVerticale(defaut);
        this.diagnostic = { ...resultat, reference: base, ciblePourcentage: cible, boutons: mesures, vertical };
        this.animerVers(cible, animer, vertical);
    }
    annulerAnimation() {
        if (this.frame != null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }
    animerVers(cible, animer, vertical = null) {
        if (!Number.isFinite(cible)) return;
        const depart = proportion(this.menu.width) * 100;
        if (!Number.isFinite(depart)) return;
        const cibleVerticale = vertical ? [...vertical.cibles, vertical.espacementCible] : [];
        const departVertical = vertical ? [...this.boutons.map(({bouton}) => this.lireHauteurReference(bouton)), Number(this.pile.spacing)] : [];
        const memesValeurs = (a,b) => a?.length === b.length && b.every((v,i) => Math.abs(a[i]-v) < .001);
        if (animer && this.frame != null && Math.abs(this.cible - cible) < .001 && memesValeurs(this.cibleVerticale, cibleVerticale)) return;
        this.annulerAnimation();
        this.cible = cible;
        this.cibleVerticale = cibleVerticale;
        const appliquer = (v, progression) => {
            this.animationMenu.appliquerLargeurMenu(this.menu, this.onglet, v);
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
            this.etat.services?.texteResponsive?.planifierAjustement?.(0);
        };
        if (!animer || (Math.abs(depart - cible) < .001 && memesValeurs(departVertical, cibleVerticale)) || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || typeof requestAnimationFrame !== "function") {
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
