/** Fondu local, sans changement de grille ni de géométrie.
 * Le bouton reste dans le layout pour que Babylon puisse mesurer son texte relatif.
 */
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
            b.isHitTestVisible = visible;
            b.isEnabled = visible;
            this.animation = null;
        };
        // Toujours garder la ligne et le bouton dans le layout, même alpha=0.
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
