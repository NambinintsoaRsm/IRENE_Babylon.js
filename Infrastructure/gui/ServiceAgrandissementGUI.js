/** Coordination des stratégies GUI. Le pourcentage appartient au Domain. */
export const RACINES_AGRANDIES = Object.freeze(["AccesRect", "MainMenuRect"]);

export function racineAgrandie(controle) {
    for (let c = controle; c; c = c.parent) {
        if (c.name === "MainMenuRectBack") return null;
        if (RACINES_AGRANDIES.includes(c.name)) return c;
    }
    return null;
}

// Les volets déroulants ne sont pas encore adaptés (phase suivante).
export function texteAgrandissementActif(texte) {
    const racine = racineAgrandie(texte);
    if (!racine) return false;
    if (racine.name === "AccesRect") return true;
    for (let c = texte; c && c !== racine; c = c.parent) {
        if (c.parent === racine && c.name === "FermBtn") return true;
        if (c.parent?.name === "MainStaPan") return c.getClassName?.() === "Button";
    }
    return false;
}

export class ServiceAgrandissementGUI {
    constructor() { this.strategies = new Map(); }
    enregistrer(nom, strategie) { this.strategies.set(nom, strategie); }
    appliquer(etat) {
        const facteur = (etat.interface.parametres.pourcentageTexte ?? 100) / 100;
        for (const strategie of this.strategies.values()) strategie.appliquer(facteur);
    }
}
