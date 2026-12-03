/** Adaptateur sans accès au stockage du navigateur. */
export class StockageProfilNeutre {
    sauvegarder() { return null; }
    sauvegarderDepuisEtat() { return null; }
    charger() { return null; }
    existe() { return false; }
    supprimer() { return false; }
    localStorageDisponible() { return false; }
}
