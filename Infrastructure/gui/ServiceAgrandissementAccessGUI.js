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
        this.grille = texture.getControlByName("AccesGrid");
        this.contenu = texture.getControlByName("AccesScroMainGrid");
        this.hauteurContenu = lireDimension(this.contenu, "height");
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
    largeurPour(facteur) {
        const v = parseFloat(this.largeur);
        if (!Number.isFinite(v)) return this.largeur;
        const limite = this.configuration.largeurMaxRatio ?? .98;
        if (this.largeur.endsWith("%")) return `${Math.min(v * facteur, limite * 100)}%`;
        const ratio = Number(this.texture.idealRatio) || 1;
        const disponible = Number(this.texture.getSize?.().width) / ratio;
        return `${Math.min(v * facteur, Number.isFinite(disponible) && disponible > 0 ? disponible * limite : Infinity)}px`;
    }
    appliquer(facteur) {
        this.facteur = facteur;
        const largeur = facteur === 1 ? this.largeur : this.largeurPour(facteur);
        if (lireDimension(this.panneau, "width") !== largeur) this.panneau.width = largeur;
        for (const {c, props} of this.references) {
            for (const [p, v] of Object.entries(props)) {
                // Le centrage possède son top : mettre à jour sa référence, pas son résultat.
                if (p === "top" && c.metadata?.centrageBoutonTopOriginalPx !== undefined) {
                    c.metadata.centrageBoutonTopOriginalPx = parseFloat(v) * facteur;
                }
                const cible = facteur === 1 ? v : `${parseFloat(v) * facteur}px`;
                if (lireDimension(c, p) !== cible) c[p] = cible;
            }
        }
        let ratioVue = 1;
        if (this.lignes?.length === 3 && this.lignes.every(d => !d.pixels && Number.isFinite(d.valeur))) {
            const [a,b,c] = this.lignes.map(d => d.valeur);
            const total = a+b+c;
            if (total > 0 && b > 0 && a+c > 0) {
                const f = Math.min(facteur, .45 * total / (a+c));
                const valeurs = facteur === 1 ? [a,b,c] : [a*f,total-(a+c)*f,c*f];
                valeurs.forEach((v,i) => {
                    if (Math.abs(this.grille.getRowDefinition(i).value-v) > 1e-8) this.grille.setRowDefinition(i,v,false);
                });
                ratioVue = b / valeurs[1];
            }
        }
        if (this.contenu && this.hauteurContenu) {
            const facteurHauteur = facteur * (this.hauteurContenu.endsWith("%") ? ratioVue : 1);
            const hauteur = facteur === 1 ? this.hauteurContenu : `${parseFloat(this.hauteurContenu)*facteurHauteur}${this.hauteurContenu.endsWith("%") ? "%" : "px"}`;
            this.contenu.metadata = { ...this.contenu.metadata, hauteurAgrandissementBase: hauteur };
            if (lireDimension(this.contenu, "height") !== hauteur) this.contenu.height = hauteur;
        }
        this.texture.markAsDirty?.();
    }
    changer(facteur, animer = false, terminer = () => {}) {
        if (this.animation != null) cancelAnimationFrame(this.animation);
        this.animation = null;
        const depart = this.facteur;
        if (!animer || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || !this.configuration.dureeMs || depart === facteur || typeof requestAnimationFrame !== "function") {
            this.appliquer(facteur); terminer(); return;
        }
        let debut;
        const etape = instant => {
            debut ??= instant;
            const t = Math.min(1, (instant-debut)/this.configuration.dureeMs);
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
