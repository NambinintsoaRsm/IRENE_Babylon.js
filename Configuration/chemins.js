/**
 * @file Chemins applicatifs réellement consommés par le JavaScript ANNA.
 *
 * Ce fichier sert de point unique pour les ressources chargées dynamiquement.
 * Pour remplacer une interface Babylon GUI, modifier uniquement `gui.principale` ci-dessous.
 */
export const chemins = Object.freeze({
    /** Destination du bouton de fermeture après confirmation. */
    navigation: Object.freeze({
        fermetureApplication: "https://www.u-picardie.fr/phileas/"
    }),

    /**
     * === INTERFACES ANNA ===
     * Le JSON unique contient également le panneau d’accueil.
     */
    gui: Object.freeze({
        principale: "assets/gui/guiTexture.json"
    }),

    /** Racine parcourue par le mécanisme de détection des modèles 3D. */
    modeles: Object.freeze({
        dossier: "assets/modeles/"
    })
});
