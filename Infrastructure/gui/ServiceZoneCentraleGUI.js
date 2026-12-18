/** Zone de travail réservée aux menus latéraux classiques, jamais aux overlays. */
export function calculerZoneCentrale({ largeur, gauche, occupation }) {
    if (!(largeur > 0)) return { x: 0, width: 1, decalage: 0 };
    const reserve = Math.max(0, Math.min(.95, occupation / largeur || 0));
    return { x: gauche ? reserve : 0, width: 1 - reserve,
        decalage: (gauche ? 1 : -1) * reserve / 2 };
}

export class ServiceZoneCentraleGUI {
    constructor({ etatApplication, nomsMenus, nomsContenus = ["BienvRect", "ImpoRect"] }) {
        this.etat = etatApplication;
        this.texture = etatApplication.gui.advancedTexture;
        this.trouver = nom => this.texture.getControlByName(nom);
        this.menu = this.trouver("MainMenuRect");
        this.onglet = this.trouver("FlecheMenuRect");
        this.menus = nomsMenus.map(this.trouver).filter(Boolean);
        this.contenus = nomsContenus.map(this.trouver).filter(Boolean);
        this.camera = etatApplication.camera.cameraBabylon;
        this.viewportInitial = this.camera?.viewport?.clone?.();
    }

    dimension(c, propriete, largeur) {
        const v = String(c?.[propriete] ?? "0px");
        const n = parseFloat(v);
        if (!Number.isFinite(n)) return 0;
        return v.endsWith("%") ? n * largeur / 100 : n * (Number(this.texture.idealRatio) || 1);
    }

    actualiser() {
        const largeur = this.texture.getSize()?.width;
        if (!(largeur > 0) || !this.menu) return;
        const gauche = this.etat.interface.parametres.positionMenu === "gauche";
        const largeurMenu = this.dimension(this.menu, "width", largeur);
        const portion = this.menu.isVisible === false ? 0 : Math.max(0, largeurMenu - Math.abs(this.dimension(this.menu, "left", largeur)));
        // Le menu replié restitue la fenêtre entière ; l'onglet seul ne réserve pas de zone.
        const onglet = portion > .01 && this.onglet?.isVisible !== false ? this.dimension(this.onglet, "width", largeur) : 0;
        const secondaires = this.menus.filter(c => c.isVisible && !c.notRenderable)
            .map(c => Math.max(0, this.dimension(c, "width", largeur) + (gauche ? 1 : -1) * this.dimension(c, "left", largeur)));
        const zone = calculerZoneCentrale({ largeur, gauche, occupation: Math.max(portion + onglet, ...secondaires, 0) });
        this.zone = zone;
        // Ne pas modifier les dimensions ni la composition des panneaux centraux.
        const left = `${Number((zone.decalage * 100).toFixed(6))}%`;
        for (const c of this.contenus) {
            if (c.left !== left) c.left = left;
        }
        // La caméra GUI reste plein écran. La caméra 3D conserve cible, rayon et FOV.
        const v = this.camera?.viewport;
        const base = this.viewportInitial;
        if (v && base) {
            const x = base.x + zone.x * base.width;
            const w = zone.width * base.width;
            if (Math.abs(v.x - x) > 1e-7 || Math.abs(v.width - w) > 1e-7) {
                v.x = x; v.width = w;
            }
        }
    }
}
