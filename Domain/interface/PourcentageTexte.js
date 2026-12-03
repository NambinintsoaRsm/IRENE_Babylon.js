/** Politique métier, indépendante du rendu. */
export const PALIERS_TEXTE = Object.freeze([100, 110, 125, 150, 175, 200]);
export function estPourcentageTexteValide(valeur) {
    return PALIERS_TEXTE.includes(valeur);
}
export function prochainPourcentageTexte(valeur, direction) {
    if (!estPourcentageTexteValide(valeur) || ![-1, 1].includes(direction)) throw new RangeError("Palier invalide");
    return PALIERS_TEXTE[Math.max(0, Math.min(PALIERS_TEXTE.length - 1, PALIERS_TEXTE.indexOf(valeur) + direction))];
}
