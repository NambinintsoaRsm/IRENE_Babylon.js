// Les thèmes fournissent des couleurs hexadécimales RGB ou RGBA.
function rgb(hex, secours) {
    const m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(hex ?? "");
    return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : secours;
}
function melanger(a, b, t) {
    return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Rendu réutilisable d’un interrupteur, sans dépendance métier. */
export class ServiceInterrupteurGUI {
    constructor(bouton, configuration) {
        this.bouton = bouton;
        this.configuration = configuration;
        this.position = 0;
        this.actif = false;
        const { Ellipse, Control } = BABYLON.GUI;
        this.curseur = new Ellipse(`${bouton.name}_Curseur`);
        this.curseur.thickness = 1;
        this.curseur.isHitTestVisible = false;
        this.curseur.isPointerBlocker = false;
        this.curseur.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_CENTER;
        this.curseur.verticalAlignment = Control.VERTICAL_ALIGNMENT_CENTER;
        bouton.addControl(this.curseur);
        this.observateur = bouton.onAfterDrawObservable?.add(() => this.disposer());
        bouton.pointerEnterAnimation = () => {};
        bouton.pointerOutAnimation = () => {};
        this.entree = bouton.onPointerEnterObservable?.add(() => { this.survole = true; this.actualiserCouleurs(); });
        this.sortie = bouton.onPointerOutObservable?.add(() => { this.survole = false; this.actualiserCouleurs(); });
        this.disposer();
    }
    actualiserCouleurs() {
        const avant = this.couleur ?? [0, 0, 0];
        const fond = this.fond ?? [255, 255, 255];
        const p = this.position;
        const fondCourant = fond.map((v,i) => v + (avant[i]-v)*p);
        const couleurFond = melanger(fondCourant, p < .5 ? avant : fond, this.survole ? .08 : 0);
        const couleurCurseur = melanger(avant, fond, p);
        // Le contour garde le curseur repérable au milieu de la transition.
        const contour = melanger(p < .5 ? avant : fond, p < .5 ? avant : fond, 0);
        if (this.bouton.background !== couleurFond) this.bouton.background = couleurFond;
        if (this.curseur.background !== couleurCurseur) this.curseur.background = couleurCurseur;
        if (this.curseur.color !== contour) this.curseur.color = contour;
    }
    disposer() {
        const b = this.bouton;
        const w = b.widthInPixels, h = b.heightInPixels;
        if (!(w > 0 && h > 0)) return;
        // Les mesures sont en pixels effectifs ; les valeurs GUI en pixels de référence.
        const ratio = Number(b.host?.idealRatio) || 1;
        const bord = Math.max(0, Number(b.thickness) || 0) * ratio;
        const diametre = Math.max(1, Math.min(h * this.configuration.diametreRatio, h - 2 * bord, w - 2 * bord));
        const course = Math.max(0, (w - diametre) / 2 - bord);
        const taille = `${diametre / ratio}px`;
        const gauche = `${(2 * this.position - 1) * course / ratio}px`;
        if (this.curseur.width !== taille) this.curseur.width = taille;
        if (this.curseur.height !== taille) this.curseur.height = taille;
        if (this.curseur.left !== gauche) this.curseur.left = gauche;
        const rayon = h / ratio / 2;
        if (b.cornerRadius !== rayon) b.cornerRadius = rayon;
    }
    synchroniser(actif, couleur, animer = false, fond = "#FFFFFF") {
        this.couleur = rgb(couleur, [0,0,0]);
        this.fond = rgb(fond, [255,255,255]);
        this.actualiserCouleurs();
        const cible = actif ? 1 : 0;
        if (this.actif === actif && this.animation != null) return;
        if (this.animation != null) cancelAnimationFrame(this.animation);
        this.animation = null;
        this.actif = actif;
        const depart = this.position;
        if (!animer || depart === cible || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || typeof requestAnimationFrame !== "function") {
            this.position = cible; this.actualiserCouleurs(); this.disposer(); return;
        }
        let debut;
        const etape = instant => {
            debut ??= instant;
            const t = Math.min(1, (instant - debut) / Math.max(1, this.configuration.dureeMs));
            this.position = depart + (cible - depart) * (1 - (1 - t) ** 3);
            this.actualiserCouleurs();
            this.disposer();
            this.animation = t < 1 ? requestAnimationFrame(etape) : null;
        };
        this.animation = requestAnimationFrame(etape);
    }
    detacher() {
        if (this.animation != null) cancelAnimationFrame(this.animation);
        this.bouton.onAfterDrawObservable?.remove(this.observateur);
        this.bouton.onPointerEnterObservable?.remove(this.entree);
        this.bouton.onPointerOutObservable?.remove(this.sortie);
        this.curseur.dispose();
    }
}
