import { configurationBorduresGUI } from "../../Configuration/configurationBorduresGUI.js";
import { PositionMenu } from "../../Domain/interface/PositionMenu.js";

/** Séparateur décoratif, enfant du menu : suit son déplacement et son repli. */
export class ServiceBordureLateraleGUI {
    synchroniser(etat, couleur, niveau = etat.interface.parametres.tailleBorduresMenu) {
        const menu = etat.gui.controles?.MainMenuRect ?? etat.gui.advancedTexture?.getControlByName("MainMenuRect");
        if (!menu) return;
        const { Rectangle, Control } = BABYLON.GUI;
        const nom = configurationBorduresGUI.separationMenu;
        let ligne = menu.children.find(c => c.name === nom);
        if (!ligne) {
            ligne = new Rectangle(nom);
            ligne.thickness = 0;
            ligne.height = "100%";
            ligne.isHitTestVisible = false;
            ligne.isPointerBlocker = false;
            ligne.zIndex = 100;
            menu.addControl(ligne);
        }
        menu.thickness = 0;
        const base = configurationBorduresGUI.bases.MainMenuRect;
        ligne.width = `${base + Math.max(0, (Number(niveau) || 1) - 1)}px`;
        ligne.background = couleur;
        ligne.horizontalAlignment = etat.interface.parametres.positionMenu === PositionMenu.GAUCHE
            ? Control.HORIZONTAL_ALIGNMENT_RIGHT : Control.HORIZONTAL_ALIGNMENT_LEFT;
    }
}
