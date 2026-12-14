import { ACCESSIBILITE_PAR_DEFAUT } from "./ParametresInterface.js";
import { FOND_SCENE_PAR_DEFAUT } from "../apparence/ParametresApparence.js";

/** Comparaison des seules preferences exposees dans le panneau. */
export function accessibiliteGlobaleModifiee(interfaceParametres, apparenceParametres) {
    return Object.entries(ACCESSIBILITE_PAR_DEFAUT).some(([cle, valeur]) =>
        !Object.is(interfaceParametres[cle], valeur)) ||
        apparenceParametres.fondScene !== FOND_SCENE_PAR_DEFAUT;
}
