/** Fondu local ; la ligne est libérée à la fin de la disparition. */
export class ServiceVisibiliteReinitialiserGUI {
    constructor({ bouton, dureeMs = 200 }) {
        Object.assign(this, { bouton, dureeMs });
        this.cible = null;
        this.animation = null;
        // Le fond est déjà animé par ControleurAccess. Ne pas laisser les
        // animations natives Babylon modifier l'alpha du fondu.
        bouton.pointerEnterAnimation = () => {};
        bouton.pointerOutAnimation = () => {};
    }

    synchroniser(visible, animer = true) {
        if (visible === this.cible) return;
        const initial = this.cible === null;
        this.cible = visible;
        if (this.animation != null) cancelAnimationFrame(this.animation);
        this.animation = null;
        const b = this.bouton;
        const depart = b.isVisible ? b.alpha : 0;
        const fin = visible ? 1 : 0;
        const terminer = () => {
            b.alpha = fin;
            b.isVisible = visible;
            b.isHitTestVisible = visible;
            b.isEnabled = visible;
            this.animation = null;
        };
        // Garder la ligne pendant le fondu uniquement.
        b.alpha = depart;
        b.isVisible = true;
        b.isHitTestVisible = false;
        // Pendant le fondu, conserver le style normal (pas le style désactivé).
        b.isEnabled = true;
        if (initial || !animer || !this.dureeMs || depart === fin ||
            globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
            typeof requestAnimationFrame !== "function") {
            terminer();
            return;
        }
        let debut;
        const etape = instant => {
            debut ??= instant;
            const t = Math.min(1, (instant - debut) / this.dureeMs);
            b.alpha = depart + (fin - depart) * t;
            if (t < 1) this.animation = requestAnimationFrame(etape);
            else terminer();
        };
        this.animation = requestAnimationFrame(etape);
    }
}
