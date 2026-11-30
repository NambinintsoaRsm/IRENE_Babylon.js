import { constantesAccueil } from "../../Configuration/constantesAccueil.js";
import { ServiceStyleInterfaceGUI } from "../../Infrastructure/gui/ServiceStyleInterfaceGUI.js";

/** Pilote le panneau d'accueil intégré, sans posséder la texture GUI. */
export class ControleurAccueil {
    constructor({ etatApplication, serviceBlocagePointeurGUI,
        advancedTexture = null, configuration = constantesAccueil } = {}) {
        this.etatApplication = etatApplication;
        this.serviceBlocagePointeurGUI = serviceBlocagePointeurGUI;
        this.advancedTexture = advancedTexture ?? etatApplication?.gui?.advancedTexture;
        this.configuration = configuration;
        this.serviceStyleInterfaceGUI = new ServiceStyleInterfaceGUI();
        this.panneauAccueil = null;
        this.boutonFermer = null;
        this.observateurFermeture = null;
        this.gestionnaireClavier = null;
        this.interactionsInitiales = new Map();
        this.estOuvert = false;
        this.detruit = false;
    }

    installer() {
        if (this.detruit || this.observateurFermeture) return false;
        this.panneauAccueil = this.advancedTexture?.getControlByName?.("BienvRect") ?? null;
        if (!this.panneauAccueil) {
            this.definirEtatAccueilOuvert(false);
            return false;
        }
        this.boutonFermer = this.advancedTexture.getControlByName("BienvFermBtn");
        const texte = this.advancedTexture.getControlByName("BienvFermBtnIco");
        if (!this.boutonFermer?.onPointerClickObservable) {
            this.fermer();
            return false;
        }
        if (texte) {
            texte.isHitTestVisible = false;
            texte.isPointerBlocker = false;
            this.serviceStyleInterfaceGUI.ajusterIconeFermeture(this.boutonFermer, texte);
        }
        this.boutonFermer.isPointerBlocker = true;
        this.observateurFermeture = this.boutonFermer.onPointerClickObservable.add(() => this.fermer());
        // Le nouveau panneau ne contient plus de case « ne plus afficher ».
        // On conserve néanmoins la préférence enregistrée par les versions précédentes.
        let masquer = false;
        try {
            masquer = globalThis.localStorage?.getItem?.(this.configuration.cleNePlusAfficher) === "true";
        } catch { /* stockage indisponible */ }
        if (masquer) this.fermer();
        else this.ouvrir();
        return true;
    }

    ouvrir() {
        if (this.detruit || this.estOuvert || !this.panneauAccueil) return;
        const panneau = this.panneauAccueil;
        panneau.zIndex = this.configuration.zIndexAccueil;
        panneau.isVisible = true;
        panneau.isEnabled = true;
        panneau.isHitTestVisible = true;
        panneau.isPointerBlocker = true;
        // Ne jamais désactiver la racine partagée : l'accueil en dépend lui aussi.
        for (const controle of this.advancedTexture.rootContainer?.children ?? []) {
            if (controle === panneau) continue;
            this.interactionsInitiales.set(controle, controle.isHitTestVisible);
            controle.isHitTestVisible = false;
        }
        this.estOuvert = true;
        this.definirEtatAccueilOuvert(true);
        this.serviceBlocagePointeurGUI?.definirVerrouForce?.(true);
        if (typeof window !== "undefined") {
            this.gestionnaireClavier = (evenement) => {
                if (evenement.code === "Space" || evenement.key === " ") {
                    evenement.preventDefault?.();
                    evenement.stopImmediatePropagation?.();
                }
            };
            window.addEventListener("keydown", this.gestionnaireClavier, true);
        }
        this.advancedTexture.markAsDirty?.();
    }

    fermer() {
        if (this.panneauAccueil) {
            this.panneauAccueil.isVisible = false;
            this.panneauAccueil.isEnabled = false;
            this.panneauAccueil.isHitTestVisible = false;
        }
        for (const [controle, actif] of this.interactionsInitiales) {
            controle.isHitTestVisible = actif;
        }
        this.interactionsInitiales.clear();
        if (this.gestionnaireClavier && typeof window !== "undefined") {
            window.removeEventListener("keydown", this.gestionnaireClavier, true);
            this.gestionnaireClavier = null;
        }
        this.estOuvert = false;
        this.definirEtatAccueilOuvert(false);
        this.serviceBlocagePointeurGUI?.definirVerrouForce?.(false);
        this.advancedTexture?.markAsDirty?.();
    }

    detruire() {
        if (this.detruit) return;
        this.fermer();
        if (this.observateurFermeture) {
            this.boutonFermer?.onPointerClickObservable?.remove?.(this.observateurFermeture);
        }
        this.observateurFermeture = null;
        this.advancedTexture = null;
        this.detruit = true;
    }

    definirEtatAccueilOuvert(ouvert) {
        if (this.etatApplication?.interface) {
            this.etatApplication.interface.accueilOuvert = Boolean(ouvert);
        }

        if (ouvert) {
            this.placerIndicateurChargementDerriereAccueil();
        } else {
            this.restaurerIndicateurChargementAuPremierPlan();
        }
    }

    placerIndicateurChargementDerriereAccueil() {
        if (typeof document === "undefined") return;

        const indicateur = document.getElementById("anna-indicateur-chargement-modele");
        if (!indicateur) return;

        if (!indicateur.dataset.annaZIndexNormal) {
            indicateur.dataset.annaZIndexNormal = indicateur.style.zIndex || "9000";
        }

        indicateur.style.zIndex = "-1";
        indicateur.setAttribute("aria-hidden", "true");
    }

    restaurerIndicateurChargementAuPremierPlan() {
        if (typeof document === "undefined") return;

        const indicateur = document.getElementById("anna-indicateur-chargement-modele");
        if (!indicateur) return;

        indicateur.style.zIndex = indicateur.dataset.annaZIndexNormal || "9000";

        const actif = indicateur.dataset?.annaChargementActif === "true";
        if (actif) {
            indicateur.style.display = "flex";
            indicateur.style.visibility = "visible";
            indicateur.style.opacity = "0.96";
            indicateur.setAttribute("aria-hidden", "false");
        }
    }

}
