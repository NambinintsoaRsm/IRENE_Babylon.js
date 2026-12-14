/** Politique métier, indépendante du rendu. */
export const PALIERS_TEXTE = Object.freeze([100, 110, 120, 130, 140, 150, 160]);
export function estPourcentageTexteValide(valeur) {
    return PALIERS_TEXTE.includes(valeur);
}
export function prochainPourcentageTexte(valeur, direction) {
    if (!estPourcentageTexteValide(valeur) || ![-1, 1].includes(direction)) throw new RangeError("Palier invalide");
    return PALIERS_TEXTE[Math.max(0, Math.min(PALIERS_TEXTE.length - 1, PALIERS_TEXTE.indexOf(valeur) + direction))];
}

/** Taille maximale en pixels de référence, hors pictogrammes. */
export const TAILLE_TEXTE_MAX_PX = 60;
export function tailleTexteAgrandie(tailleReference, facteur) {
    if (!Number.isFinite(tailleReference) || tailleReference <= 0 || !Number.isFinite(facteur) || facteur <= 0) throw new RangeError("Taille ou facteur invalide");
    return Math.min(TAILLE_TEXTE_MAX_PX, tailleReference * facteur);
}
