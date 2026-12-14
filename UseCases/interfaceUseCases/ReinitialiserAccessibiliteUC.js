import { ACCESSIBILITE_PAR_DEFAUT } from "../../Domain/interface/ParametresInterface.js";

/** Réinitialise les préférences gérées par le panneau d’accessibilité. */
export class ReinitialiserAccessibiliteUC {
    constructor(etatApplication) { this.etatApplication = etatApplication; }
    executer() {
        const interfaceUtilisateur = this.etatApplication.interface;
        const parametres = interfaceUtilisateur.parametres.copierAvec(ACCESSIBILITE_PAR_DEFAUT);
        interfaceUtilisateur.parametres = parametres;
        return parametres;
    }
}
