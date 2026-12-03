import { StockageProfilNeutre } from "./StockageProfilNeutre.js";

/** Sélection dynamique de l'adaptateur selon la politique injectée. */
export class StockageProfilConfigurable {
    constructor(stockage, politique, modeEcriture = "sauvegardeManuelleActive") {
        this.stockage = stockage;
        this.neutre = new StockageProfilNeutre();
        this.politique = politique;
        this.modeEcriture = modeEcriture;
    }
    autorise(mode) { return this.politique.persistanceActive === true && this.politique[mode] === true; }
    adaptateur(mode) { return this.autorise(mode) ? this.stockage : this.neutre; }
    sauvegarderDepuisEtat(etat) { return this.adaptateur(this.modeEcriture).sauvegarderDepuisEtat(etat); }
    sauvegarder(profil) { return this.adaptateur(this.modeEcriture).sauvegarder(profil); }
    charger() { return this.adaptateur("restaurationAuDemarrageActive").charger(); }
    existe() { return this.adaptateur("restaurationAuDemarrageActive").existe(); }
    supprimer() { return this.adaptateur("sauvegardeManuelleActive").supprimer(); }
}
