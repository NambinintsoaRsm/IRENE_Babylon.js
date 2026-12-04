/**
 * Liste des noms de boutons qui conservent leur épaisseur de bordure d'origine.
 * Cela concerne les "menus déroulants" et le bouton de replie.
 * Ajouter ici les noms tels qu'ils figurent dans guiTexture.json ou les noms des contrôles s'ils sont définis autre part.
 */
export const configurationBorduresGUI = Object.freeze({
    // Base visuelle au niveau 1 ; les autres contrôles gardent leur base JSON
    // (au moins 1 pour les contrôles déjà soumis au réglage global).
    bases: Object.freeze({
        MainMenuRect: 3,
        BienvRect: 3,
        FlecheMenuRect: 3,
        BienvFermBtn: 4,
        FermEspBtn: 4,
        AccesFermBtn: 4,
        FlecheMenuBtn: 0,
        LoupeBtn: 1,
        ImpBtn: 1,
        AppBtn : 1,
        FermBtn : 0


    }),
    sansBordure: Object.freeze(["AccessMainScroll"]),
    boutonsExclus: Object.freeze([
        "FlecheMenuBtn",
        "FntFmBtn0",
        "FntFmBtn1",
        "FntFmBtn2",
        "FntFmBtn3",
        "LumTypBtn0",
        "LumTypBtn1",
        "LumTypBtn2",
        "OuvBtn",
        "EnrBtn",
        "PolBtn",
        "MenuBtn",
        "RegBtn",
        "ContBtn",
        "TextuBtn",
        "LumBtn"
    ]),
    // Les rectangles listés ici conservent leur épaisseur issue du JSON.
    rectanglesExclus: Object.freeze([
        "BienvIco"
    ])
});
