import { tailleTexteAgrandie } from "../../Domain/interface/PourcentageTexte.js";
import { ServiceDispositionAccessGUI } from "./ServiceDispositionAccessGUI.js";
import { commencerAnimationMSDF, terminerAnimationMSDF, noterImageAnimationMSDF } from "./msdf/ServiceRenduMSDFGUI.js";

/** Les getters Babylon peuvent inclure idealRatio. Lire les unités de référence. */
function lireDimension(c, p) {
    const unite = c?.[`_${p}`];
    if (Number.isFinite(unite?.value) && typeof unite.isPixel === "boolean") {
        return unite.isPixel ? `${unite.value}px` : `${unite.value * 100}%`;
    }
    return c?.[p];
}

/** Redimensionnement local, toujours à partir des dimensions de référence. */
export class ServiceAgrandissementAccessGUI {
    constructor({ panneau, texture, configuration }) {
        Object.assign(this, { panneau, texture, configuration });
        this.facteur = 1;
        this.references = [];
        this.largeur = lireDimension(panneau, "width");
        this.decalagePanneau = lireDimension(panneau,"left");
        this.grille = texture.getControlByName("AccesGrid");
        this.contenu = texture.getControlByName("AccesScroMainGrid");
        this.hauteurContenu = lireDimension(this.contenu, "height");
        this.hauteurScroll = lireDimension(texture.getControlByName("AccessMainScroll"), "height");
        this.lignesContenu = Array.from({length:this.contenu?.rowCount ?? 0},(_,i)=>this.contenu.getRowDefinition(i).value);
        this.lignes = this.grille && Array.from({length: this.grille.rowCount}, (_, i) => {
            const d = this.grille.getRowDefinition?.(i) ?? {};
            return { valeur: d.value, pixels: d.isPixel };
        });
        const parcourir = c => {
            // Le service de disposition en ligne est propriétaire de ces dimensions.
            if (["AcEspaTextTxt", "AcEspaTextBtn"].includes(c.name)) return;
            if (c !== panneau && c !== this.contenu) {
                const props = {};
                for (const p of ["width", "height", "left", "top", "paddingLeft", "paddingRight", "paddingTop", "paddingBottom"]) {
                    const v = p === "top" && Number.isFinite(c.metadata?.centrageBoutonTopOriginalPx)
                        ? `${c.metadata.centrageBoutonTopOriginalPx}px` : lireDimension(c, p);
                    if (typeof v === "string" && /^-?(?:\d+(?:\.\d+)?|\.\d+)px$/.test(v)) props[p] = v;
                }
                this.references.push({ c, props });
            }
            for (const enfant of c.children ?? []) parcourir(enfant);
        };
        parcourir(panneau);
    }
    installerDisposition(interrupteur) {
        if (typeof document === "undefined" || this.disposition) return;
        this.disposition = new ServiceDispositionAccessGUI({ agrandissement: this, interrupteur });
        this.disposition.installer();
    }
    reserverDisposition({hauteurTitre, hauteurReset, hauteurCorps, hauteurPanneau, contenuExact = false, calculerCorps}) {
        if (!this.lignes || this.lignes.length !== 3 || this.lignes.some(d => d.pixels || !Number.isFinite(d.valeur)) || !this.contenu || !this.hauteurContenu || !(hauteurPanneau > 0)) return;
        const [a,b,c] = this.lignes.map(d => d.valeur);
        const total = a+b+c;
        if (!(total > 0 && b > 0)) return;
        const haut = Math.max(a/total, hauteurTitre/hauteurPanneau);
        const bas = this.texture.getControlByName("AccesReintBtn")?.isVisible === false
            ? 0 : Math.max(c/total, hauteurReset/.7/hauteurPanneau);
        // Conserver au moins 20 % de la hauteur pour le ScrollViewer.
        const limite = Math.max(1,(haut+bas)/.8);
        const lignes = [haut/limite,1-(haut+bas)/limite,bas/limite];
        lignes.forEach((v,i)=>{if(Math.abs(this.grille.getRowDefinition(i).value-v)>1e-6)this.grille.setRowDefinition(i,v,false);});
        const ratio = this.contenu._height?.ignoreAdaptiveScaling ? 1 : Number(this.texture.idealRatio)||1;
        const ref = this.hauteurContenu;
        const hauteurScroll = this.hauteurScroll?.endsWith("%") ? hauteurPanneau*lignes[1]*parseFloat(this.hauteurScroll)/100 : parseFloat(this.hauteurScroll)*ratio;
        const vue = hauteurScroll > 0 ? hauteurScroll : hauteurPanneau*lignes[1];
        const base = ref.endsWith("%") ? vue*parseFloat(ref)/100 : parseFloat(ref)*ratio;
        const hauteurs = calculerCorps?.(base);
        const hauteur = hauteurs ? hauteurs.reduce((a,b)=>a+b,0) : contenuExact ? hauteurCorps : Math.max(base,hauteurCorps);
        const cible = `${(hauteur/ratio).toFixed(3)}px`;
        if(this.contenu.metadata?.hauteurAgrandissementBase !== cible) {
            this.contenu.metadata = {...this.contenu.metadata,hauteurAgrandissementBase:cible};
            this.contenu.height = cible;
        }
        return hauteurs;
    }
    // La géométrie suit les mesures, non le pourcentage. Les références JSON
    // restent les dimensions minimales et les marges ne sont jamais multipliées.
    appliquer(facteur) {
        this.facteur = facteur;
        const disposition = this.disposition;
        if (!disposition?.diagnostic && lireDimension(this.panneau, "width") !== this.largeur) this.panneau.width = this.largeur;
        const parcourir = c => {
            // Animation locale du texte en unités de référence. Le service
            // texte resynchronise toutes les métadonnées à la fin de la transition.
            const base = c.metadata?.tailleReferenceZoomPx;
            if (Number.isFinite(base) && base > 0 && c.metadata?.tailleAccessibiliteNavigateurPx == null) {
                const cible = `${tailleTexteAgrandie(base, facteur)}px`;
                if (lireDimension(c,"fontSize") !== cible) c.fontSize = cible;
            }
            for (const enfant of c.children ?? []) parcourir(enfant);
        };
        parcourir(this.panneau);
        disposition?.actualiser();
        this.texture.markAsDirty?.();
    }
    changer(facteur, animer = false, terminer = () => {}) {
        if (this.animation != null) cancelAnimationFrame(this.animation);
        this.animation = null;
        const depart = this.facteur;
        if (!animer || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || !this.configuration.dureeMs || depart === facteur || typeof requestAnimationFrame !== "function") {
            terminerAnimationMSDF(this.texture);this.appliquer(facteur); terminer(); return;
        }
        commencerAnimationMSDF(this.texture);
        let debut;
        const etape = instant => {
            debut ??= instant;
            noterImageAnimationMSDF(this.texture,instant);
            const t = Math.min(1, (instant-debut)/this.configuration.dureeMs);
            if(t===1)terminerAnimationMSDF(this.texture);
            this.appliquer(t === 1 ? facteur : depart+(facteur-depart)*(1-(1-t)**3));
            if (t < 1) this.animation = requestAnimationFrame(etape);
            else { this.animation = null; terminer(); }
        };
        this.animation = requestAnimationFrame(etape);
    }
    signalerLimite(bouton) {
        if (!bouton || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || !this.configuration.dureeLimiteMs || typeof requestAnimationFrame !== "function") return;
        if (this.limiteAnimation != null) cancelAnimationFrame(this.limiteAnimation);
        if (this.limiteOriginal) Object.assign(this.limiteOriginal.bouton, this.limiteOriginal.echelle);
        const echelle = {scaleX: bouton.scaleX, scaleY: bouton.scaleY};
        this.limiteOriginal = {bouton, echelle};
        let debut;
        const etape = instant => {
            debut ??= instant;
            const t = Math.min(1,(instant-debut)/this.configuration.dureeLimiteMs);
            const f = 1-(this.configuration.amplitudeLimite ?? .06)*Math.sin(Math.PI*t);
            bouton.scaleX = echelle.scaleX*f; bouton.scaleY = echelle.scaleY*f;
            if (t < 1) this.limiteAnimation = requestAnimationFrame(etape);
            else { Object.assign(bouton,echelle); this.limiteAnimation = null; this.limiteOriginal = null; }
        };
        this.limiteAnimation = requestAnimationFrame(etape);
    }
}
