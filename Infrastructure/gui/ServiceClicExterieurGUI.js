/** Intercepte un geste extérieur avant les observateurs du canvas Babylon. */
export class ServiceClicExterieurGUI {
    constructor({ canvas, texture, panneau, fermer, sceneGUI }) {
        this.gestes = new Map();
        let clicNeutralise = false;
        const surCanvas = e => e.target === canvas;
        const interieur = e => {
            const rect = canvas.getBoundingClientRect();
            const taille = texture.getSize();
            const m = panneau._currentMeasure;
            if (!rect.width || !rect.height || !m || !m.width || !m.height) return true;
            const x = (e.clientX - rect.left) * taille.width / rect.width;
            const y = (e.clientY - rect.top) * taille.height / rect.height;
            return x >= m.left && x <= m.left + m.width && y >= m.top && y <= m.top + m.height;
        };
        const bloquer = e => { e.preventDefault(); e.stopImmediatePropagation(); };
        const down = e => {
            clicNeutralise = false;
            if (!surCanvas(e) || !panneau.isVisible || e.button !== 0 || interieur(e)) return;
            this.gestes.set(e.pointerId, { x: e.clientX, y: e.clientY });
            bloquer(e);
        };
        const move = e => { if (this.gestes.has(e.pointerId)) bloquer(e); };
        const up = e => {
            const debut = this.gestes.get(e.pointerId);
            if (!debut) return;
            this.gestes.delete(e.pointerId);
            clicNeutralise = true;
            bloquer(e);
            if (panneau.isVisible && !interieur(e) && Math.hypot(e.clientX - debut.x, e.clientY - debut.y) <= 8) fermer();
        };
        const cancel = e => { if (this.gestes.delete(e.pointerId)) bloquer(e); };
        const click = e => {
            if (clicNeutralise && surCanvas(e)) { clicNeutralise = false; bloquer(e); }
        };
        const blur = () => { this.gestes.clear(); clicNeutralise = false; };
        const ecoutes = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, click, blur };
        for (const [type, fn] of Object.entries(ecoutes)) window.addEventListener(type, fn, { capture: true, passive: false });
        this.detruire = () => {
            for (const [type, fn] of Object.entries(ecoutes)) window.removeEventListener(type, fn, true);
            blur();
        };
        sceneGUI?.onDisposeObservable?.addOnce?.(this.detruire);
    }
}
