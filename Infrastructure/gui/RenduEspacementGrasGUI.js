import { configurationRenduMSDF } from "../../Configuration/configurationRenduMSDF.js";
import {
    graphemesTexte,
    mesurerTexteAvecEspacement
} from "../../Domain/interface/EspacementGrasProportionnel.js";
import { estTexteEligibleMSDF, essayerRenduMSDF } from "./msdf/ServiceRenduMSDFGUI.js";

// Le crochet de secours couvre aussi les TextBlock ajoutés après l'application
// des paramètres (ex. noms de modèles). Il est limité aux textures enregistrées.
// Aucun parcours supplémentaire de l'arbre GUI à chaque frame.
const texturesMSDF = new WeakSet();
const prototypesInstalles = new WeakSet();
export function installerRenduMSDFTexture(texture) {
    if (configurationRenduMSDF.mode === "canvas") return false;
    const proto = globalThis.BABYLON?.GUI?.TextBlock?.prototype;
    if (!texture || !proto || typeof proto._drawText !== "function") return false;
    if (texturesMSDF.has(texture)) return true;
    if (!prototypesInstalles.has(proto)) {
        const dessinNatif = proto._drawText;
        proto._drawText = function (texte, largeur, y, contexte) {
            // Le rendu personnalisé d'une instance a déjà tenté le MSDF : ne
            // pas refaire la tentative lors de son repli vers le dessin natif.
            if (texturesMSDF.has(this.host) && this.metadata?.renduTrackingGrasInstalle !== true
                && essayerRenduMSDF(this, texte, largeur, y, contexte)) return;
            return dessinNatif.call(this, texte, largeur, y, contexte);
        };
        prototypesInstalles.add(proto);
    }
    texturesMSDF.add(texture);
    texture.onDisposeObservable?.addOnce?.(() => texturesMSDF.delete(texture));
    return true;
}

/**
 * Adaptateur Babylon GUI : ne remplace _drawText que pour l'instance activée.
 * API interne Babylon (expérimental) : à revalider après mise à jour du moteur.
 */
export function configurerRenduEspacementGras(textBlock, ratio) {
    if (!textBlock) return;
    textBlock.metadata = textBlock.metadata || {};
    const meta = textBlock.metadata;
    const valeur = Number.isFinite(Number(ratio)) ? Math.max(0, Number(ratio)) : 0;
    meta.trackingGrasRatio = valeur;

    if (valeur <= 0 && !estTexteEligibleMSDF(textBlock)) {
        if (Object.prototype.hasOwnProperty.call(textBlock, "_drawText")
            && meta.renduTrackingGrasInstalle === true) {
            if (meta.trackingGrasAvaitMethodePropre) {
                textBlock._drawText = meta.trackingGrasMethodePrecedente;
            } else {
                delete textBlock._drawText;
            }
            delete meta.trackingGrasMethodePrecedente;
            delete meta.trackingGrasAvaitMethodePropre;
        }
        meta.renduTrackingGrasInstalle = false;
        textBlock._markAsDirty?.();
        return;
    }

    if (meta.renduTrackingGrasInstalle === true) {
        textBlock._markAsDirty?.();
        return;
    }

    meta.trackingGrasAvaitMethodePropre = Object.prototype.hasOwnProperty.call(textBlock, "_drawText");
    if (meta.trackingGrasAvaitMethodePropre) {
        meta.trackingGrasMethodePrecedente = textBlock._drawText;
    }

    const dessinOriginal = textBlock._drawText;
    textBlock._drawText = function (texte, largeurOriginale, y, contexte) {
        if (essayerRenduMSDF(this, texte, largeurOriginale, y, contexte)) return;
        const ratioActif = Number(this.metadata?.trackingGrasRatio) || 0;
        if (ratioActif <= 0 && typeof dessinOriginal === "function") {
            return dessinOriginal.call(this, texte, largeurOriginale, y, contexte);
        }
        const taille = Number(this.fontSizeInPixels) || parseFloat(this.fontSize) || 24;
        const glyphes = graphemesTexte(texte);
        if (!glyphes.length) return;

        // Le calcul utilise exactement les mêmes métriques que l'AutoFit.
        const largeur = mesurerTexteAvecEspacement(contexte, texte, ratioActif, taille);
        const ecart = taille * ratioActif;
        const alignement = this.textHorizontalAlignment;
        const gauche = BABYLON.GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        const droite = BABYLON.GUI.Control.HORIZONTAL_ALIGNMENT_RIGHT;
        const largeurControle = Number(this._currentMeasure?.width) || 0;
        let x = Number(this._currentMeasure?.left) || 0;
        // Pour le texte avec icône, la largeur de ligne inclut sa réservation.
        const largeurAlignement = this.metadata?.iconeEnLigne && Number.isFinite(largeurOriginale)
            ? largeurOriginale : largeur;
        if (alignement === droite) x += largeurControle - largeurAlignement;
        else if (alignement !== gauche) x += (largeurControle - largeurAlignement) / 2;

        contexte.save();
        contexte.textAlign = "left";
        contexte.lineJoin = "round";
        if (this.shadowBlur || this.shadowOffsetX || this.shadowOffsetY) {
            contexte.shadowColor = this.shadowColor;
            contexte.shadowBlur = this.shadowBlur;
            const echelle = Number(this.host?.idealRatio) || 1;
            contexte.shadowOffsetX = this.shadowOffsetX * echelle;
            contexte.shadowOffsetY = this.shadowOffsetY * echelle;
        }
        const origine = x;
        for (const glyphe of glyphes) {
            if (this.outlineWidth > 0) contexte.strokeText(glyphe, x, y);
            contexte.fillText(glyphe, x, y);
            x += contexte.measureText(glyphe).width + ecart;
        }
        // Préserver également le soulignement / barré natifs si utilisés.
        if (this.underline || this.lineThrough) {
            const largeurTrait = Math.max(1, Math.round(taille * 0.05));
            contexte.lineWidth = largeurTrait;
            contexte.strokeStyle = contexte.fillStyle;
            if (this.underline) {
                contexte.beginPath();
                contexte.moveTo(origine, y + 3);
                contexte.lineTo(origine + largeur, y + 3);
                contexte.stroke();
            }
            if (this.lineThrough) {
                contexte.beginPath();
                contexte.moveTo(origine, y - taille / 3);
                contexte.lineTo(origine + largeur, y - taille / 3);
                contexte.stroke();
            }
        }
        contexte.restore();
    };
    meta.renduTrackingGrasInstalle = true;
    textBlock._markAsDirty?.();
}
