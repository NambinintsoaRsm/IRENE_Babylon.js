import { mesurerTexteAvecEspacement } from "../../Domain/interface/EspacementGrasProportionnel.js";

// La réservation est exprimée en pixels de rendu, proportionnels à la police.
export function reservationIconeEnLigne(regle, taille) {
    if (!regle || !Number.isFinite(taille) || taille <= 0) return 0;
    return taille * (regle.tailleRatio + regle.espacementRatio);
}

export function termineParMotIcone(texte, regle) {
    return Boolean(regle && String(texte).trim().split(/\s+/).at(-1)?.toLowerCase() === regle.mot);
}

/** Découpe sans séparer le dernier mot du pictogramme qui lui est associé. */
export function disposerLignesAvecIcone({ texte, largeur, mesurer, reservation, regle }) {
    const mots = String(texte).trim().split(/\s+/).filter(Boolean);
    const lignes = [];
    let ligne = "";
    for (let i = 0; i < mots.length; i++) {
        const candidat = ligne ? `${ligne} ${mots[i]}` : mots[i];
        const extra = i === mots.length - 1 && termineParMotIcone(candidat, regle) ? reservation : 0;
        if (ligne && mesurer(candidat) + extra > largeur) {
            lignes.push({ text: ligne, width: mesurer(ligne) });
            ligne = mots[i];
        } else ligne = candidat;
    }
    if (ligne) {
        const largeurTexte = mesurer(ligne);
        lignes.push({ text: ligne, width: largeurTexte + (termineParMotIcone(ligne, regle) ? reservation : 0), largeurTexte });
    }
    return lignes;
}

/** Adaptateur de mise en page d'un TextBlock et d'un contrôle GUI cliquable. */
export class ServiceTexteAvecIconeGUI {
    constructor({ texture, panneau, texte, icone, ouvrirAccessibilite, regle = {}, autoriserDebordementGlyphes = false }) {
        this.texture = texture;
        this.panneau = panneau;
        this.texte = texte;
        this.icone = icone;
        this.ouvrirAccessibilite = ouvrirAccessibilite;
        this.autoriserDebordementGlyphes = autoriserDebordementGlyphes === true;
        this.decoupageOriginal = null;
        this.regle = { mot: "avec", tailleRatio: 1.05, espacementRatio: 0.25, ...regle };
        this.diagnostic = { actif: false, raison: "non installé" };
    }

    installer() {
        const t = this.texte, i = this.icone, p = this.panneau;
        if (!t || !i || !p?.addControl || typeof t._breakLines !== "function" || !t.onLinesReadyObservable?.add) {
            this.diagnostic.raison = "contrôles ou API Babylon introuvables";
            return false;
        }
        if (this.diagnostic.actif) return true;
        const source = String(t.metadata?.texteOriginal ?? t.text ?? "").replace(/\s+/g, " ").trim().replace(/[.!?;:]$/, "");
        if (!source) return false;
        const phrase = termineParMotIcone(source, this.regle) ? source : `${source} ${this.regle.mot}`;
        t.metadata = { ...t.metadata, texteOriginal: phrase, responsiveTexteOriginal: phrase,
            iconeEnLigne: this.regle, lignesMaxAutoFit: 3, conserverRetoursLigneAutoFit: false,
            espacesCompactsAutoFit: false, nePasAutoFit: false };
        this.preparerDebordementGlyphes();
        delete t.metadata.signatureAutoFit;
        t.text = phrase;
        t.textWrapping = BABYLON.GUI.TextWrapping.WordWrap;
        t.resizeToFit = false;
        t.lineSpacing = "0px";
        // Déplacer le contrôle existant, jamais recréer son pictogramme ni ses abonnements.
        this.parentOriginal = i.parent;
        if (i.parent !== p) {
            i.parent?.removeControl?.(i);
            p.addControl(i);
        }
        i.horizontalAlignment = BABYLON.GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        i.verticalAlignment = BABYLON.GUI.Control.VERTICAL_ALIGNMENT_TOP;
        i.zIndex = Math.max(Number(i.zIndex) || 0, Number(t.zIndex) + 1 || 1);
        i.isEnabled = true;
        i.isHitTestVisible = true;
        i.isPointerBlocker = true;
        if (typeof this.ouvrirAccessibilite === "function") {
            this.clic = i.onPointerClickObservable?.add?.(this.ouvrirAccessibilite);
        }
        const service = this;
        this.ancienneDecoupe = t._breakLines;
        t._breakLines = function (largeur, hauteur, contexte) {
            if (!(largeur > 0) || !contexte?.measureText) {
                return service.ancienneDecoupe.call(this, largeur, hauteur, contexte);
            }
            const taille = Number(this.fontSizeInPixels) || parseFloat(this.fontSize) || 18;
            const ratio = Number(this.metadata?.trackingGrasRatio) || 0;
            const mesurer = texte => mesurerTexteAvecEspacement(contexte, texte, ratio, taille);
            // Repartir du texte complet : les coupures de ligne de l'AutoFit ne
            // doivent pas figer la position du dernier mot après un resize.
            const lignes = disposerLignesAvecIcone({ texte: phrase, largeur, mesurer,
                reservation: reservationIconeEnLigne(service.regle, taille), regle: service.regle });
            const derniere = lignes.at(-1);
            if (derniere) {
                const metriques = contexte.measureText(derniere.text);
                service.mesures = { taille, asc: Number(metriques.actualBoundingBoxAscent) || taille * .75,
                    desc: Number(metriques.actualBoundingBoxDescent) || 0 };
            }
            return lignes;
        };
        this.jeton = t.onLinesReadyObservable.add(() => this.positionner());
        this.diagnostic = { actif: true, raison: "en attente du premier layout", texte: t.name, icone: i.name };
        t._markAsDirty?.();
        this.texture?.markAsDirty?.();
        return true;
    }

    preparerDebordementGlyphes() {
        if (!this.autoriserDebordementGlyphes || this.decoupageOriginal) return;
        const t = this.texte, parent = t.parent, panneau = this.panneau;
        // Ne jamais relâcher le découpage du panneau extérieur ou de la racine.
        if (!parent || parent === panneau) return;
        let ancetre = parent.parent;
        while (ancetre && ancetre !== panneau) ancetre = ancetre.parent;
        if (ancetre !== panneau) return;
        this.decoupageOriginal = {
            parent, texte: t.clipContent, enfants: parent.clipChildren,
            contenu: parent.clipContent, metadata: t.metadata.autoriserDebordementGlyphes
        };
        t.metadata.autoriserDebordementGlyphes = true;
        t.clipContent = false;
        parent.clipChildren = false;
        parent.clipContent = false;
    }

    restaurerDecoupageGlyphes() {
        const original = this.decoupageOriginal;
        if (!original) return;
        const t = this.texte;
        t.clipContent = original.texte;
        original.parent.clipChildren = original.enfants;
        original.parent.clipContent = original.contenu;
        if (original.metadata === undefined) delete t.metadata.autoriserDebordementGlyphes;
        else t.metadata.autoriserDebordementGlyphes = original.metadata;
        delete t.metadata.signatureAutoFit;
        this.decoupageOriginal = null;
        t._markAsDirty?.();
        this.texture?.markAsDirty?.();
    }

    positionner() {
        const t = this.texte, i = this.icone, p = this.panneau;
        const m = t._currentMeasure, parent = p._measureForChildren ?? p._currentMeasure;
        const lignes = t.lines, f = t._fontOffset, g = this.mesures;
        if (!m || !parent || !lignes?.length || !f || !g || !m.width || !parent.width) return;
        const derniere = lignes.at(-1);
        if (!termineParMotIcone(derniere.text, this.regle)) return;
        const C = BABYLON.GUI.Control;
        const nombre = lignes.length;
        const espacement = Number(t.lineSpacingInPixels) || parseFloat(t.lineSpacing) || 0;
        const pas = f.height + espacement;
        let baseline = m.top + f.ascent;
        if (t.textVerticalAlignment === C.VERTICAL_ALIGNMENT_BOTTOM) baseline = m.top + m.height - f.descent - (nombre - 1) * pas;
        else if (t.textVerticalAlignment === C.VERTICAL_ALIGNMENT_CENTER) baseline += (m.height - f.height * nombre) / 2;
        baseline += (nombre - 1) * pas;
        let x = m.left;
        if (t.textHorizontalAlignment === C.HORIZONTAL_ALIGNMENT_RIGHT) x += m.width - derniere.width;
        else if (t.textHorizontalAlignment === C.HORIZONTAL_ALIGNMENT_CENTER) x += (m.width - derniere.width) / 2;
        const cote = g.taille * this.regle.tailleRatio;
        const gauche = x + derniere.largeurTexte + g.taille * this.regle.espacementRatio;
        const haut = baseline + (g.desc - g.asc) / 2 - cote / 2;
        const ratio = Number(this.texture.idealRatio) || 1;
        const definir = (propriete, interne, px) => {
            const unite = i[interne];
            const valeur = px / (unite?.ignoreAdaptiveScaling ? 1 : ratio);
            if (unite?.isPixel && Math.abs(Number(unite.value) - valeur) < 0.05) return;
            i[propriete] = `${valeur.toFixed(3)}px`;
        };
        definir("width", "_width", cote);
        definir("height", "_height", cote);
        definir("left", "_left", gauche - parent.left);
        definir("top", "_top", haut - parent.top);
        this.diagnostic = { ...this.diagnostic, raison: "position calculée", lignes: lignes.map(l => l.text),
            taillePolicePx: g.taille, tailleIconePx: cote, ecartPx: g.taille * this.regle.espacementRatio,
            x: gauche, y: haut, depasseTexte: lignes.some(l => l.width > m.width) || f.height * nombre > m.height,
            horsPanneau: gauche < parent.left || haut < parent.top || gauche + cote > parent.left + parent.width || haut + cote > parent.top + parent.height };
    }

    etat() { return { ...this.diagnostic }; }

    detruire() {
        this.restaurerDecoupageGlyphes();
        if (this.jeton) this.texte.onLinesReadyObservable.remove(this.jeton);
        if (this.clic) this.icone.onPointerClickObservable?.remove?.(this.clic);
        if (this.ancienneDecoupe) this.texte._breakLines = this.ancienneDecoupe;
    }
}
