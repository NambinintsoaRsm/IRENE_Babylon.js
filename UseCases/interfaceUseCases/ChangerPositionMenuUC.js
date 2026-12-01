import { estPositionMenuValide } from "../../Domain/interface/PositionMenu.js";

export class ChangerPositionMenuUC {
    constructor(etatApplication) {
        this.etatApplication = etatApplication;
    }

    executer(positionMenu) {
        if (!estPositionMenuValide(positionMenu)) {
            throw new Error(`La position du menu '${positionMenu}' est invalide.`);
        }

        const parametresActuels = this.etatApplication.interface.parametres;

        const nouveauxParametres = parametresActuels.copierAvec({
            positionMenu: positionMenu
        });

        this.etatApplication.interface.parametres = nouveauxParametres;

        // Le côté du menu n'est pas une adaptation temporaire d'accessibilité.
        // Conserver ce choix également dans les réglages normaux sauvegardés,
        // afin qu'il ne soit pas perdu lors de la désactivation ou du rechargement.
        const accessibilite = this.etatApplication.accessibilite;
        const sauvegarde = accessibilite?.sauvegardeAvantActivation;
        if (accessibilite?.actif === true && sauvegarde?.interface) {
            sauvegarde.interface = { ...sauvegarde.interface, positionMenu };
        }

        return nouveauxParametres;
    }
}