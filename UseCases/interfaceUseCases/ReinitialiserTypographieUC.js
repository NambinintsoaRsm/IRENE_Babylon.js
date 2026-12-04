import { TYPOGRAPHIE_PAR_DEFAUT } from "../../Domain/interface/ParametresInterface.js";

/** Réinitialise uniquement les trois préférences typographiques du panneau. */
export class ReinitialiserTypographieUC {
    constructor(etatApplication) {
        this.etatApplication = etatApplication;
    }

    executer() {
        const interfaceUtilisateur = this.etatApplication.interface;
        const parametres = interfaceUtilisateur.parametres.copierAvec(TYPOGRAPHIE_PAR_DEFAUT);
        interfaceUtilisateur.parametres = parametres;
        return parametres;
    }
}
