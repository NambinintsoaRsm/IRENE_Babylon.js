import { estPourcentageTexteValide } from "../../Domain/interface/PourcentageTexte.js";
export class ChangerPourcentageTexteUC {
    constructor(etatApplication) { this.etatApplication = etatApplication; }
    executer(pourcentage) {
        if (!estPourcentageTexteValide(pourcentage)) throw new RangeError("Pourcentage de texte invalide");
        const i = this.etatApplication.interface;
        i.parametres = i.parametres.copierAvec({ pourcentageTexte: pourcentage });
        return i.parametres;
    }
}
