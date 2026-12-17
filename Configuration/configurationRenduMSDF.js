// Lot 7.5 : panneau de bienvenue et ensemble des libellés du menu d’accessibilité.
// Les pictogrammes de fermeture et les autres menus restent en Canvas.
// 'canvas' = désactivé ; 'msdf' = pilote avec diagnostic ; 'auto' = repli silencieux.
export const configurationRenduMSDF = Object.freeze({
    mode: 'msdf',
    dossierAtlas: new URL('../assets/fonts/msdf/', import.meta.url).href,
    // Le gras est une dilatation du même atlas Regular. false permet de revenir au gras Canvas.
    activerGras: true,
    seuilNormal: 0.50,
    seuilGras: 0.44,
    textesPilotes: Object.freeze([
        'BienvMainTxtTop', 'BienvMainTxtBot', 'AccesTitle',
        'AcScrToGrTopTxtTop', 'AcScrCoGrTitle', 'MenuTailleBordTxt', 'AcScrBoGrTitle',
        'AcScrToGrTopTxtMid', 'AcPoliCaraTxt', 'AcEspaTextTxt', 'AcGrasTextTxt',
        'AcPoliCaraBtnRectTxt', 'AcPoliCaraBtn1RectTxt', 'AcPoliCaraBtn2RectTxt', 'AcPoliCaraBtn3RectTxt',
        'AcMinusBtnTxt', 'AcValTxt', 'AcPlusBtnTxt',
        'AcScrMiCoulMenGr', 'CoulFonTxt', 'BdTaiMenuTxt', 'BdTaiBoutonTxt',
        'PositionMenuTxt', 'GaucheBtnText', 'DroitBtnText', 'AcGrandCurTxt', 'AcLectVoTxt', 'AccesReintBtnTxt'
    ]),
    polices: Object.freeze({
        Arial: Object.freeze({ atlas: 'Arial.json', dilate: -0.10, dilateGras: 0, douceur: 1, nettete: 1, baselineEm: 0 }),
        Liberation: Object.freeze({ atlas: 'Liberation.json', dilate: -0.10, dilateGras: 0, douceur: 1, nettete: 1, baselineEm: 0 }),
        Luciole: Object.freeze({ atlas: 'Luciole.json', dilate: -0.12, dilateGras: 0, douceur: 1, nettete: 1, baselineEm: 0 }),
        Tiresias: Object.freeze({ atlas: 'Tiresias.json', dilate: -0.10, dilateGras: 0, douceur: 1, nettete: 1, baselineEm: 0 })
    }),
    // Désactivable pour une comparaison A/B avec le rendu exact à chaque image.
    performance: Object.freeze({
        reutiliserPendantAnimation: true,
        ratioMaximumReutilisation: 1.4,
        conserverTamponWebGL: true,
        maximumMesures: 384,
        diagnostic: false
    }),
    cache: Object.freeze({ maximumEntrees: 128, maximumOctets: 32 * 1024 * 1024 })
});
