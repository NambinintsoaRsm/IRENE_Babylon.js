/**
 * Liste des noms de boutons qui conservent leur épaisseur de bordure d'origine.
 * Cela concerne les "menus déroulants" et le bouton de replie.
 * Ajouter ici les noms tels qu'ils figurent dans guiTexture.json ou les noms des contrôles s'ils sont définis autre part.
 */
export const configurationBorduresGUI = Object.freeze({
    // Épaisseurs de référence au niveau 1.
    // Les autres contrôles conservent leur base JSON.
    bases: Object.freeze({
        MainMenuRect: 2,
        BienvRect: 2,
        ImpoRect: 2,
        FlecheMenuRect: 2,
        BienvFermBtn: 2,
        ImpoFermBtn: 2,
        FermEspBtn: 2,
        AccesFermBtn: 2,
        FlecheMenuBtn: 0,
        LoupeBtn: 1,
        ImpBtn: 1,
        AppBtn: 1,
        FermBtn: 0
    }),

    separationMenu: "MainMenuSeparationInterieure",

    sansBordure: Object.freeze([
        "AccessMainScroll",
        // Le catalogue ne porte pas de cadre : seules les cartes sont délimitées.
        "ImpoCatalogueScroll",
        "MainMenuRect",
        "MainMenuSeparationInterieure"
    ]),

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

    // Ces rectangles conservent leur épaisseur issue du JSON.
    rectanglesExclus: Object.freeze([
        "BienvIco"
    ])
});
