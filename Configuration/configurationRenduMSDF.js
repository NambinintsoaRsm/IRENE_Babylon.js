// Lot 7.6 : tous les TextBlock compatibles de la texture GUI.
// 'canvas' = désactivé ; 'msdf' = automatique avec diagnostic ; 'auto' = repli silencieux.
export const configurationRenduMSDF = Object.freeze({
    mode: 'msdf',
    dossierAtlas: new URL('../assets/fonts/msdf/', import.meta.url).href,
    // Le gras est une dilatation du même atlas Regular. false permet de revenir au gras Canvas.
    activerGras: true,
    seuilNormal: 0.50,
    seuilGras: 0.44,
    // Exceptions explicites de rendu, et non liste des textes à activer.
    // Les flèches et croix sont également exclues via constantesInterface.
    textesCanvas: Object.freeze([
        'LoupeBtnTxt', 'AccesBtnTxt', 'ImpDropBtnTxt', 'AppDropBtnTxt', 'ImpoFermBtnIco'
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
        reutiliserGlyphesPendantEspacement: true,
        maximumOctetsGlyphes: 8 * 1024 * 1024,
        ratioMaximumReutilisation: 1.4,
        conserverTamponWebGL: true,
        maximumMesures: 384,
        diagnostic: false
    }),
    cache: Object.freeze({ maximumEntrees: 256, maximumOctets: 32 * 1024 * 1024 })
});
