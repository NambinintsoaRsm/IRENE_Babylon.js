import { estPourcentageTexteValide } from "./PourcentageTexte.js";
/**
 * @file Objet de valeur des préférences de l'interface utilisateur.
 *
 * Rôle : regrouper police, taille, gras, thème, position du menu et épaisseurs de
 * bordures sans dépendre de Babylon GUI.
 *
 * Utilisation : les Use Cases remplacent l'instance courante par copierAvec() ;
 * ServiceTexteGUI et ServiceStyleInterfaceGUI traduisent ensuite ces paramètres.
 */
import { estPositionMenuValide } from "./PositionMenu.js";
import { estThemeInterfaceValide } from "./ThemeInterface.js";
import { estNiveauPoliceValide, NIVEAU_POLICE_MIN, NIVEAU_POLICE_MAX } from "./NiveauPolice.js";

// Préférences réinitialisables depuis le panneau d’accessibilité.
export const ACCESSIBILITE_PAR_DEFAUT = Object.freeze({
    police: "Arial",
    pourcentageTexte: 100,
    gras: false,
    espacementTexte: false,
    grandCurseur: false,
    theme: "blanc",
    positionMenu: "droite",
    tailleBorduresMenu: 1,
    tailleBorduresBoutons: 1
});

// Alias historique pour les consommateurs de la configuration typographique.
export const TYPOGRAPHIE_PAR_DEFAUT = Object.freeze({
    police: ACCESSIBILITE_PAR_DEFAUT.police,
    pourcentageTexte: ACCESSIBILITE_PAR_DEFAUT.pourcentageTexte,
    gras: ACCESSIBILITE_PAR_DEFAUT.gras,
    espacementTexte: ACCESSIBILITE_PAR_DEFAUT.espacementTexte,
    grandCurseur: ACCESSIBILITE_PAR_DEFAUT.grandCurseur
});

/** Une seule liste pour la détection et la réinitialisation. */
export function accessibiliteModifiee(parametres) {
    return Object.entries(TYPOGRAPHIE_PAR_DEFAUT).some(([cle, valeur]) =>
        !Object.is(parametres[cle], valeur));
}

export class ParametresInterface {
    constructor({
                    police = TYPOGRAPHIE_PAR_DEFAUT.police,
                    taillePolice = 1,
                    pourcentageTexte = TYPOGRAPHIE_PAR_DEFAUT.pourcentageTexte,
                    gras = TYPOGRAPHIE_PAR_DEFAUT.gras,
                    espacementTexte = TYPOGRAPHIE_PAR_DEFAUT.espacementTexte,
                    grandCurseur = ACCESSIBILITE_PAR_DEFAUT.grandCurseur,
                    theme = ACCESSIBILITE_PAR_DEFAUT.theme,
                    positionMenu = ACCESSIBILITE_PAR_DEFAUT.positionMenu,
                    tailleBorduresMenu = ACCESSIBILITE_PAR_DEFAUT.tailleBorduresMenu,
                    tailleBorduresBoutons = ACCESSIBILITE_PAR_DEFAUT.tailleBorduresBoutons
                } = {}) {
        this.police = police;
        this.taillePolice = taillePolice;
        this.pourcentageTexte = pourcentageTexte;
        this.gras = gras;
        this.espacementTexte = espacementTexte;
        this.grandCurseur = grandCurseur;
        this.theme = theme;
        this.positionMenu = positionMenu;
        this.tailleBorduresMenu = tailleBorduresMenu;
        this.tailleBorduresBoutons = tailleBorduresBoutons;

        this.valider();
    }

    valider() {
        if (typeof this.police !== "string" || this.police.trim() === "") {
            throw new Error("La police d'interface est invalide.");
        }

        // Niveau entier défini par la politique métier commune.
        if (!estNiveauPoliceValide(this.taillePolice)) {
            throw new Error(`Le niveau de taille de police doit être compris entre ${NIVEAU_POLICE_MIN} et ${NIVEAU_POLICE_MAX}.`);
        }

        if (!estPourcentageTexteValide(this.pourcentageTexte)) throw new RangeError("Pourcentage de texte invalide");

        if (typeof this.espacementTexte !== "boolean") throw new Error("Espacement du texte invalide.");

        if (typeof this.grandCurseur !== "boolean") throw new Error("Grand curseur invalide.");

        if (typeof this.gras !== "boolean") {
            throw new Error("Le paramètre gras doit être un booléen.");
        }

        if (!estThemeInterfaceValide(this.theme)) {
            throw new Error(`Le thème d'interface '${this.theme}' est invalide.`);
        }

        if (!estPositionMenuValide(this.positionMenu)) {
            throw new Error(`La position du menu '${this.positionMenu}' est invalide.`);
        }

        if (!Number.isFinite(this.tailleBorduresMenu) || this.tailleBorduresMenu < 0) {
            throw new Error("La taille des bordures du menu est invalide.");
        }

        if (!Number.isFinite(this.tailleBorduresBoutons) || this.tailleBorduresBoutons < 0) {
            throw new Error("La taille des bordures des boutons est invalide.");
        }
    }

    copierAvec(nouveauxParametres = {}) {
        return new ParametresInterface({
            police: nouveauxParametres.police ?? this.police,
            taillePolice: nouveauxParametres.taillePolice ?? this.taillePolice,
            pourcentageTexte: nouveauxParametres.pourcentageTexte ?? this.pourcentageTexte,
            gras: nouveauxParametres.gras ?? this.gras,
            espacementTexte: nouveauxParametres.espacementTexte ?? this.espacementTexte,
            grandCurseur: nouveauxParametres.grandCurseur ?? this.grandCurseur,
            theme: nouveauxParametres.theme ?? this.theme,
            positionMenu: nouveauxParametres.positionMenu ?? this.positionMenu,
            tailleBorduresMenu: nouveauxParametres.tailleBorduresMenu ?? this.tailleBorduresMenu,
            tailleBorduresBoutons: nouveauxParametres.tailleBorduresBoutons ?? this.tailleBorduresBoutons
        });
    }
}