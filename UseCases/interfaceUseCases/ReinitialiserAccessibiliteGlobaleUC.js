import { ACCESSIBILITE_PAR_DEFAUT } from "../../Domain/interface/ParametresInterface.js";
import { FOND_SCENE_PAR_DEFAUT } from "../../Domain/apparence/ParametresApparence.js";

/** Prepare les deux objets de valeur avant de modifier l'etat application. */
export class ReinitialiserAccessibiliteGlobaleUC {
    constructor(etatApplication) { this.etatApplication = etatApplication; }
    executer() {
        const { interface: interfaceUtilisateur, apparence } = this.etatApplication;
        const parametres = interfaceUtilisateur.parametres.copierAvec(ACCESSIBILITE_PAR_DEFAUT);
        const parametresApparence = apparence.parametres.copierAvec({ fondScene: FOND_SCENE_PAR_DEFAUT });
        interfaceUtilisateur.parametres = parametres;
        apparence.parametres = parametresApparence;
        return parametres;
    }
}
