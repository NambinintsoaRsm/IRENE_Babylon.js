/** Rendu réutilisable d’un interrupteur, sans dépendance métier. */
export class ServiceInterrupteurGUI {
    constructor(bouton, configuration) {
        this.bouton = bouton;
        this.configuration = configuration;
        this.position = 0;
        this.actif = false;
        const { Ellipse, Control } = BABYLON.GUI;
        this.curseur = new Ellipse(`${bouton.name}_Curseur`);
        this.curseur.thickness = 0;
        this.curseur.isHitTestVisible = false;
        this.curseur.isPointerBlocker = false;
        this.curseur.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_CENTER;
        this.curseur.verticalAlignment = Control.VERTICAL_ALIGNMENT_CENTER;
        bouton.addControl(this.curseur);
        this.observateur = bouton.onAfterDrawObservable?.add(() => this.disposer());
        this.disposer();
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
    synchroniser(actif, couleur, animer = false) {
        this.curseur.background = couleur;
        const cible = actif ? 1 : 0;
        if (this.actif === actif && this.animation != null) return;
        if (this.animation != null) cancelAnimationFrame(this.animation);
        this.animation = null;
        this.actif = actif;
        const depart = this.position;
        if (!animer || depart === cible || typeof requestAnimationFrame !== "function") {
            this.position = cible; this.disposer(); return;
        }
        let debut;
        const etape = instant => {
            debut ??= instant;
            const t = Math.min(1, (instant - debut) / Math.max(1, this.configuration.dureeMs));
            this.position = depart + (cible - depart) * t;
            this.disposer();
            this.animation = t < 1 ? requestAnimationFrame(etape) : null;
        };
        this.animation = requestAnimationFrame(etape);
    }
    detacher() {
        if (this.animation != null) cancelAnimationFrame(this.animation);
        this.bouton.onAfterDrawObservable?.remove(this.observateur);
        this.curseur.dispose();
    }
}
