import { lireReferencePx } from "../../Configuration/configurationDispositionAccessGUI.js";
import { graphemesTexte, mesurerTexteAvecEspacement } from "../../Domain/interface/EspacementGrasProportionnel.js";

// Une seule mesure pour le positionnement et la découpe : même tracking que le rendu.
export function decouperTexteEnLigne(texte, largeur, mesurer) {
    const lignes = [];
    let ligne = "";
    for (const mot of String(texte).trim().split(/\s+/).filter(Boolean)) {
        const candidat = ligne ? `${ligne} ${mot}` : mot;
        if (mesurer(candidat) <= largeur) { ligne = candidat; continue; }
        if (ligne) { lignes.push(ligne); ligne = ""; }
        for (const glyphe of graphemesTexte(mot)) {
            if (ligne && mesurer(ligne + glyphe) > largeur) { lignes.push(ligne); ligne = ""; }
            ligne += glyphe;
        }
    }
    if (ligne) lignes.push(ligne);
    return lignes;
}

export function calculerDispositionEnLigne({ texte, largeur, taille, mesurer, hauteurLigne, ascPolice, metriques, regle, reserve = 0, decalageY = 0, reference = null }) {
    const largeurBouton = reference?.largeur ?? taille * regle.largeurRatio;
    const hauteurBouton = reference?.hauteur ?? taille * regle.hauteurRatio;
    const ecart = regle.espacementRenduPx ?? taille * regle.espacementRatio;
    const largeurTexte = mesurer(texte) + reserve * 2;
    // La position native est prioritaire tant que le libellé et le bouton tiennent.
    const positionReference = reference ? Math.min(Math.max(0, reference.gauche), Math.max(0, largeur - largeurBouton)) : 0;
    const gaucheEnLigne = Math.max(positionReference, largeurTexte + ecart);
    const enLigne = gaucheEnLigne + largeurBouton <= largeur;
    const largeurLibelle = enLigne ? largeurTexte : largeur;
    const lignes = enLigne ? [texte] : decouperTexteEnLigne(texte, Math.max(1, largeur - reserve * 2), mesurer);
    const hauteurTexte = Math.max(hauteurLigne, lignes.length * hauteurLigne) + reserve * 2;
    const m = metriques(lignes.at(-1) ?? "");
    const centre = reserve + ascPolice + Math.max(0, lignes.length - 1) * hauteurLigne
        + ((m.actualBoundingBoxDescent ?? 0) - (m.actualBoundingBoxAscent ?? taille * .75)) / 2;
    const hautBouton = enLigne ? centre - hauteurBouton / 2 + decalageY : hauteurTexte + ecart;
    const decalage = Math.max(0, -hautBouton);
    const hauteur = Math.max(decalage + hauteurTexte, decalage + hautBouton + hauteurBouton);
    return { enLigne, lignes, largeurLibelle, hauteurTexte, largeurBouton, hauteurBouton,
        gaucheBouton: enLigne ? gaucheEnLigne : positionReference, hautBouton: hautBouton + decalage,
        hautTexte: decalage + reserve, hauteur, ecart, centreOptique: centre + decalage };
}

// Adaptateur de layout uniquement : le bouton existant garde ses observateurs et son état.
export class ServicePositionnementEnLigneGUI {
    constructor({ texture, ligne, texte, controle, regle, assurerHauteur }) {
        Object.assign(this, { texture, ligne, texte, controle, regle, assurerHauteur });
        this.reglages = {};
        this.alignementReference = ligne?.horizontalAlignment ?? 0;
        // Capturer avant tout déplacement : un StackPanel horizontal place le bouton
        // après la largeur du libellé et son espacement, indépendamment de left.
        const largeur = lireReferencePx(controle, "width", NaN);
        const hauteur = lireReferencePx(controle, "height", NaN);
        const largeurLibelle = lireReferencePx(texte, "width", NaN);
        const gauche = ligne?.isVertical === false && Number.isFinite(largeurLibelle)
            ? largeurLibelle + lireReferencePx(ligne, "spacing", 0)
            : lireReferencePx(controle, "left", NaN);
        this.reference = largeur > 0 && hauteur > 0 && Number.isFinite(gauche)
            ? { largeur, hauteur, gauche, largeurLibelle } : null;
    }

    installer() {
        if (this.conteneur || !this.ligne?.addControl || !this.texte || !this.controle) return false;
        const G = BABYLON.GUI;
        this.contexte = document.createElement("canvas").getContext("2d");
        if (!this.contexte) return false;
        this.conteneur = new G.Container(`${this.ligne.name}_DispositionEnLigne`);
        this.conteneur.isHitTestVisible = true;
        this.conteneur.isPointerBlocker = false;
        this.conteneur.horizontalAlignment = G.Control.HORIZONTAL_ALIGNMENT_LEFT;
        this.conteneur.verticalAlignment = G.Control.VERTICAL_ALIGNMENT_CENTER;
        this.conteneur.width = "1px";
        this.conteneur.height = "1px";
        this.ligne.removeControl(this.texte);
        this.ligne.removeControl(this.controle);
        this.ligne.addControl(this.conteneur);
        for (const c of [this.texte, this.controle]) {
            this.conteneur.addControl(c);
            c.horizontalAlignment = G.Control.HORIZONTAL_ALIGNMENT_LEFT;
            c.verticalAlignment = G.Control.VERTICAL_ALIGNMENT_TOP;
        }
        this.texte.textVerticalAlignment = G.Control.VERTICAL_ALIGNMENT_TOP;
        this.texte.resizeToFit = false;
        // Le layout local possède le centrage, pas le service global des boutons.
        this.texte.metadata = { ...this.texte.metadata, nePasCentrerOptiquement: true, nePasAutoFit: true };
        this.texte.lineSpacing = "0px";
        // Le wrapping local utilise les mêmes largeurs que le tracking, pas celles du moteur natif.
        this.ancienneDecoupe = this.texte._breakLines;
        if (typeof this.ancienneDecoupe === "function") {
            this.texte._breakLines = (largeur, hauteur, contexte) => {
                if (!contexte?.measureText || !(largeur > 0) || !this.disposition) {
                    return this.ancienneDecoupe.call(this.texte, largeur, hauteur, contexte);
                }
                const taille = Number(this.texte.fontSizeInPixels);
                const ratio = Number(this.texte.metadata?.trackingGrasRatio) || 0;
                const mesurer = s => mesurerTexteAvecEspacement(contexte, s, ratio, taille);
                const lignes = this.disposition.enLigne ? [String(this.texte.text)] :
                    decouperTexteEnLigne(this.texte.text, Math.max(1, this.disposition.largeurLibelle - 2 * this.reserve), mesurer);
                return lignes.map(text => ({ text, width: mesurer(text) }));
            };
        }
        this.observateur = this.ligne.onAfterDrawObservable?.add(() => this.actualiser());
        this.invaliderMesures = () => {
            this.signature = null;
            this.texture?.markAsDirty?.();
        };
        document.fonts?.addEventListener?.("loadingdone", this.invaliderMesures);
        this.texture?.markAsDirty?.();
        return true;
    }

    definirPx(c, prop, px) {
        const u = c[`_${prop}`];
        const ratio = u?.ignoreAdaptiveScaling ? 1 : (Number(this.texture?.idealRatio) || 1);
        const valeur = px / ratio;
        if (u?.isPixel && Math.abs(u.value - valeur) < .02) return;
        const chaine = `${valeur.toFixed(3)}px`;
        if (c[prop] !== chaine) c[prop] = chaine;
    }

    actualiser() {
        const t = this.texte, l = this.ligne, c = this.controle;
        const m = l._currentMeasure;
        const taille = Number(t.fontSizeInPixels);
        if (!this.conteneur || !m || !(m.width > 0 && m.height > 0 && taille > 0)) return;
        const p = l.parent?._measureForChildren ?? l.parent?._currentMeasure;
        const limiteParent = p?.width > 0 && Number.isFinite(p.left) ? p.left + p.width - m.left : m.width;
        const largeur = Math.max(1, Math.min(m.width, limiteParent) - 2);
        const famille = String(t.fontFamily || "Arial").trim();
        const police = famille.includes(",") || /^[\"']/.test(famille) ? famille : `"${famille}"`;
        const ctx = this.contexte;
        ctx.font = `${t.fontStyle || "normal"} ${t.fontWeight || "400"} ${taille}px ${police}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        const texte = String(t.text ?? "");
        const tracking = Number(t.metadata?.trackingGrasRatio) || 0;
        const signature = JSON.stringify([texte, famille, t.fontStyle, t.fontWeight, taille, tracking,
            t.outlineWidth, t._fontOffset?.height, t._fontOffset?.ascent, largeur, m.height,
            this.texture?.idealRatio, this.reglages]);
        if (signature === this.signature) return;
        this.signature = signature;
        const mesurer = s => mesurerTexteAvecEspacement(ctx, s, tracking, taille);
        const metriques = s => {
            if (!(tracking > 0)) return ctx.measureText(s);
            let x = 0, haut = 0, bas = 0, gauche = 0, droite = 0;
            for (const g of graphemesTexte(s)) {
                const mg = ctx.measureText(g);
                haut = Math.max(haut, mg.actualBoundingBoxAscent ?? 0);
                bas = Math.max(bas, mg.actualBoundingBoxDescent ?? 0);
                gauche = Math.max(gauche, (mg.actualBoundingBoxLeft ?? 0) - x);
                droite = Math.max(droite, x + (mg.actualBoundingBoxRight ?? mg.width));
                x += mg.width + tracking * taille;
            }
            const base = ctx.measureText(s);
            return { actualBoundingBoxAscent: haut, actualBoundingBoxDescent: bas,
                actualBoundingBoxLeft: gauche, actualBoundingBoxRight: droite,
                fontBoundingBoxAscent: base.fontBoundingBoxAscent, fontBoundingBoxDescent: base.fontBoundingBoxDescent };
        };
        const mesure = metriques(texte);
        const ascPolice = Number(t._fontOffset?.ascent) || mesure.fontBoundingBoxAscent || taille;
        const hauteurLigne = Number(t._fontOffset?.height) || (mesure.fontBoundingBoxAscent + mesure.fontBoundingBoxDescent) || taille * 1.2;
        const ratio = Number(this.texture?.idealRatio) || 1;
        const margeDemandee = this.reglages.marge == null
            ? Math.max((this.regle.margeMinPx ?? 2) * ratio, taille * (this.regle.margeRatio ?? .08))
            : this.reglages.marge * ratio;
        this.reserve = Math.ceil(Math.max(margeDemandee, Number(t.outlineWidth) || 0,
            mesure.actualBoundingBoxLeft ?? 0, (mesure.actualBoundingBoxRight ?? 0) - mesurer(texte))) + 1;
        const decalageY = (this.reglages.decalageY ?? this.regle.decalageOptiqueYPx ?? 0) * ratio;
        const d = calculerDispositionEnLigne({ texte, largeur, taille, mesurer, hauteurLigne,
            ascPolice, metriques, regle: { ...this.regle, espacementRenduPx: this.regle.espacementPx == null ? undefined : this.regle.espacementPx*ratio }, reserve: this.reserve, decalageY,
            reference: this.reference && Object.fromEntries(Object.entries(this.reference).map(([k, v]) => [k, v * ratio])) });
        const ancienne = this.disposition;
        this.disposition = d;
        // Réserver la place avant le rendu suivant. Ne jamais réduire la police.
        this.assurerHauteur?.(d.hauteur + this.reserve * 2);
        const h = Math.max(1, d.hauteur);
        this.definirPx(this.conteneur, "width", largeur);
        this.definirPx(this.conteneur, "height", h);
        // La réserve de mesure reste disponible, mais ne constitue pas un retrait visuel.
        // Seul le débordement réel de l'encre (et du contour) exige une marge à gauche.
        const retraitEncre = Math.min(this.reserve, Math.ceil(Math.max(0,
            (mesure.actualBoundingBoxLeft ?? 0) + Math.max(0, Number(t.outlineWidth) || 0))));
        this.definirPx(t, "width", Math.max(1, d.largeurLibelle - retraitEncre));
        this.definirPx(t, "height", d.hauteurTexte - this.reserve);
        const largeurGroupe = d.enLigne ? d.gaucheBouton + d.largeurBouton : Math.max(d.largeurLibelle,d.gaucheBouton + d.largeurBouton);
        const reste = Math.max(0,largeur-largeurGroupe);
        const x = this.alignementReference === 1 ? reste : this.alignementReference === 2 ? reste/2 : 0;
        this.definirPx(t, "left", x+retraitEncre);
        this.definirPx(t, "top", d.hautTexte);
        const wrapping = d.enLigne ? BABYLON.GUI.TextWrapping.Clip : BABYLON.GUI.TextWrapping.WordWrap;
        if (t.textWrapping !== wrapping) t.textWrapping = wrapping;
        this.definirPx(c, "width", d.largeurBouton);
        this.definirPx(c, "height", d.hauteurBouton);
        this.definirPx(c, "left", x+d.gaucheBouton);
        this.definirPx(c, "top", d.hautBouton);
        if (!ancienne || ancienne.lignes.join("\n") !== d.lignes.join("\n")) t._markAsDirty?.();
        this.diagnostic = { ...d, taillePolicePx: taille, largeurDisponiblePx: largeur, hauteurDisponiblePx: m.height, famille, tracking, ascPolice, hauteurLigne, reservePx: this.reserve, decalageYPx: decalageY, metriques: { ascent: mesure.actualBoundingBoxAscent, descent: mesure.actualBoundingBoxDescent, left: mesure.actualBoundingBoxLeft, right: mesure.actualBoundingBoxRight }, reglages: { ...this.reglages } };
    }

    regler(nom, valeur) {
        if (!Number.isFinite(valeur) || (nom === "marge" && valeur < 0)) throw new TypeError("Valeur numérique invalide");
        this.reglages[nom] = valeur;
        this.invaliderMesures?.();
        return valeur;
    }

    reset() { this.reglages = {}; this.invaliderMesures?.(); }

    etat() { return this.diagnostic ? { ...this.diagnostic } : null; }
}

/** Réserve une hauteur supplémentaire dans deux grilles imbriquées d'un ScrollViewer.
 * Les autres lignes conservent leurs dimensions de référence. Restaure les proportions
 * d'origine quand le contenu tient de nouveau. Aucun changement dans le JSON.
 */
export function creerReservationHauteurScroll({ scroll, grille, section, indexSection, indexLigne, texture }) {
    if (!scroll || !grille?.setRowDefinition || !section?.setRowDefinition
        || !grille.getRowDefinition || !section.getRowDefinition) return () => {};
    const lire = g => Array.from({ length: g.rowCount }, (_, i) => {
        const d = g.getRowDefinition(i);
        return { valeur: d?.value, pixels: d?.isPixel };
    });
    const ext = lire(grille), int = lire(section);
    if (!ext[indexSection] || !int[indexLigne] || [...ext, ...int].some(r => r.pixels || !Number.isFinite(r.valeur))) return () => {};
    const hauteurOriginale = grille.height;
    const sommeExt = ext.reduce((s, r) => s + r.valeur, 0);
    const sommeInt = int.reduce((s, r) => s + r.valeur, 0);
    if (!(sommeExt > 0 && sommeInt > 0)) return () => {};
    const proportionSection = ext[indexSection].valeur / sommeExt;
    const proportionLigne = int[indexLigne].valeur / sommeInt;
    let ratioBase, derniereSignature = "", extraPrecedent = 0;
    const definir = (g, defs, hauteurs, total) => defs.forEach((r, i) => {
        const v = hauteurs ? hauteurs[i] / total : r.valeur;
        const courant = g.getRowDefinition(i);
        if (courant.isPixel || Math.abs(courant.value - v) > .00001) g.setRowDefinition(i, v, false);
    });
    return hauteurRequise => {
        const vue = scroll._currentMeasure?.height;
        const hg = grille._currentMeasure?.height;
        if (!(vue > 0 && hg > 0)) return;
        ratioBase ??= hg / vue;
        const hauteurBase = grille.metadata?.hauteurAgrandissementBase ?? hauteurOriginale;
        const valeurBase = parseFloat(hauteurBase);
        const ratioPixels = grille._height?.ignoreAdaptiveScaling ? 1 : (Number(texture?.idealRatio) || 1);
        const base = grille.metadata?.hauteurAgrandissementBase && Number.isFinite(valeurBase) ? (hauteurBase.endsWith("%") ? vue * valeurBase / 100 : valeurBase * ratioPixels) : vue * ratioBase;
        const baseSection = base * proportionSection;
        const extra = Math.max(0, Math.ceil(hauteurRequise - baseSection * proportionLigne));
        // Ne pas toucher aux grilles quand la géométrie d'origine suffit.
        if (!extra && !extraPrecedent) return;
        const signature = `${base.toFixed(2)}:${extra}`;
        if (signature === derniereSignature && (!extra || grille.height !== hauteurBase)) return;
        derniereSignature = signature;
        extraPrecedent = extra;
        if (!extra) {
            grille.height = hauteurBase;
            definir(grille, ext); definir(section, int);
        } else {
            const hExt = ext.map((r, i) => base * r.valeur / sommeExt + (i === indexSection ? extra : 0));
            const hInt = int.map((r, i) => baseSection * r.valeur / sommeInt + (i === indexLigne ? extra : 0));
            const ratio = grille._height?.ignoreAdaptiveScaling ? 1 : (Number(texture?.idealRatio) || 1);
            grille.height = `${((base + extra) / ratio).toFixed(3)}px`;
            definir(grille, ext, hExt, base + extra);
            definir(section, int, hInt, baseSection + extra);
        }
        texture?.markAsDirty?.();
    };
}
