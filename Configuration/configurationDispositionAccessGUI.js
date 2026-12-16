// Valeurs de compatibilité pour les anciens exports. Le nouvel export GUI est prioritaire.
export const configurationDispositionAccessGUI = Object.freeze({
    marge: 12, titreTaille: 10, tailleCommandes: 12, commandes: 8,
    taillePolice: 30, policeApercus: 12, colonnesPolice: 12,
    rangeesPolice: 10, policeEspacement: 20, interrupteur: 12, bas: 12, nouveauxGroupes: 12, margeBouton: 10, facteurMaxSliders: 1.4, facteurMaxCouleurs: 1.4
});

// Les espacements de layout sont exprimés en px de référence, pas en %.
// Les paddings désignés sont consommés par le layout (pas appliqués deux fois).
const champs = {
    marge: ["AcScrToGrTopStPanLeft", "left"],
    titreTaille: ["AcScrToGrTopStPanLeft", "spacing"],
    tailleCommandes: ["AcScrToGrTopStPanRight", "paddingLeft"],
    commandes: ["AcScrToGrTopStPanRight", "spacing"],
    taillePolice: ["AcScrToGrTopGrid", "paddingBottom"],
    policeApercus: ["AcPoliCaraGrid", "paddingTop"],
    colonnesPolice: ["AcPoliCaraGrid", "paddingRight"],
    rangeesPolice: ["AcPoliCaraGrid", "paddingLeft"],
    policeEspacement: ["AcPoliCaraGrid", "paddingBottom"],
    interrupteur: ["AcEspaTextStaPan", "spacing"],
    bas: ["AcEspaTextStaPan", "paddingBottom"]
};
export function lireReferencePx(c, prop, defaut = 0) {
    const u = c?.[`_${prop}`];
    if (u?.isPixel === true && Number.isFinite(u.value)) return u.value;
    const v = c?.[prop];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && /^-?(?:\d+(?:\.\d+)?|\.\d+)px$/.test(v)) return parseFloat(v);
    return defaut;
}
export function lireDispositionAccessGUI(trouver) {
    const e = {...configurationDispositionAccessGUI};
    const consommes = [];
    const horizontal = trouver("AcPoliCaraStaPan");
    if (!horizontal && trouver("AccesRect")?.metadata?.dispositionAccessReference !== 1) return {espacements:e, consommes};
    for (const [cle, [nom,prop]] of Object.entries(champs)) {
        const c = trouver(nom);
        if (horizontal && nom === "AcPoliCaraGrid") continue;
        if (horizontal && prop.startsWith("padding") && lireReferencePx(c,prop,0) === 0) continue;
        e[cle] = Math.max(0,lireReferencePx(c,prop,e[cle]));
        if (c && prop.startsWith("padding")) consommes.push({c,prop});
    }
    if (horizontal) e.colonnesPolice = Math.max(0,lireReferencePx(horizontal,"spacing",20));
    return {espacements:e, consommes};
}

// Palette fonctionnelle du curseur de fond, indépendante du thème.
export const couleurCurseurFond = "#2045E8FF";

// Politique dynamique uniquement. Les dimensions et marges initiales restent dans le GUI.
export const adaptationDispositionAccessGUI = Object.freeze({
    coefficientMarges: 0, // 0 = fixe, 1 = proportionnel au texte
    coefficientEspacements: 0,
    ecartMinimalPx: 9,
    reserveCommandesPx: 6, // réserve à droite de la rangée − / % / + (px GUI)
    largeurMinSliderPx: 180
});
