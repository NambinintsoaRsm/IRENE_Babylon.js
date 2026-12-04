/** Rendu d'une sélection exclusive ; l'état métier est fourni par le contrôleur. */
export class ServiceSelectionPoliceGUI {
    constructor(configuration, style) {
        this.configuration = configuration;
        this.style = style;
        this.options = new Map();
    }
    installer(chercher, choisir) {
        for (const option of this.configuration.options) {
            const bouton = chercher(option.bouton);
            const texte = chercher(option.texte);
            if (!bouton || !texte || this.options.has(bouton)) continue;
            texte.fontFamily = option.police;
            const item = { bouton, survol: false, police: option.police };
            this.options.set(bouton, item);
            // Neutraliser les animations natives de Babylon pour ne pas cumuler les échelles.
            bouton.pointerEnterAnimation = () => {};
            bouton.pointerOutAnimation = () => {};
            bouton.pointerDownAnimation = () => { bouton.scaleX = bouton.scaleY = this.configuration.echelleClic; };
            bouton.pointerUpAnimation = () => { bouton.scaleX = bouton.scaleY = 1; };
            bouton.onPointerEnterObservable?.add(() => { item.survol = true; this.actualiser(item, true); });
            bouton.onPointerOutObservable?.add(() => { item.survol = false; bouton.scaleX = bouton.scaleY = 1; this.actualiser(item, true); });
            bouton.onPointerClickObservable?.add(() => choisir(option.police));
            bouton.onDisposeObservable?.add(() => { this.annuler(item); this.options.delete(bouton); });
        }
    }
    synchroniser(police, theme, niveau, animer = false, forcer = false) {
        if (!theme) return;
        const change = this.police !== police || this.theme !== theme || this.niveau !== niveau;
        this.police = police; this.theme = theme; this.niveau = niveau;
        if (!change && !forcer) return;
        for (const item of this.options.values()) {
            // Un rafraîchissement du même état (fin de zoom, thème) ne doit
            // pas interrompre la transition de sélection déjà lancée.
            if (!change && item.animation != null) continue;
            this.actualiser(item, animer && change);
        }
    }
    actualiser(item, animer) {
        if (!this.theme) return;
        const { bouton } = item, c = this.configuration;
        const actif = item.police === this.police;
        const sombre = String(this.theme.boutonTexte).toUpperCase().startsWith('#FFFFFF');
        bouton.metadata = { ...bouton.metadata, policeSelectionnee: actif };
        this.style?.appliquerEpaisseurBordureBouton(bouton, this.niveau);
        const fond = actif ? (sombre ? c.fondSombre : c.fondClair)
            : item.survol ? (sombre ? c.survolSombre : c.survolClair) : this.theme.boutonFond;
        this.transition(item, fond, animer);
    }
    annuler(item) {
        if (item.animation != null) cancelAnimationFrame(item.animation);
        item.animation = null;
    }
    transition(item, fond, animer) {
        this.annuler(item);
        const bouton = item.bouton;
        const lire = v => /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v || '')
            ? [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)) : null;
        const a = lire(bouton.background), b = lire(fond);
        if (!animer || !a || !b || typeof requestAnimationFrame !== 'function' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            bouton.background = fond; return;
        }
        let debut;
        const etape = instant => {
            debut ??= instant;
            const t = Math.min(1, (instant - debut) / Math.max(1, this.configuration.dureeMs));
            bouton.background = t === 1 ? fond : '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
            item.animation = t < 1 ? requestAnimationFrame(etape) : null;
        };
        item.animation = requestAnimationFrame(etape);
    }
    quitter() {
        for (const item of this.options.values()) {
            item.survol = false;
            item.bouton.scaleX = item.bouton.scaleY = 1;
            this.actualiser(item, false);
        }
    }
}
