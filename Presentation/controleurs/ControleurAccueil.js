import { ServiceTexteAvecIconeGUI } from "../../Infrastructure/gui/ServiceTexteAvecIconeGUI.js";
import { constantesAccueil } from "../../Configuration/constantesAccueil.js";
import { configurationIconesGUI } from "../../Configuration/configurationIconesGUI.js";
import { obtenirThemeInterface } from "../../Configuration/constantesInterface.js";
import { ServiceIconesGUI } from "../../Infrastructure/gui/ServiceIconesGUI.js";
import { ServiceStyleInterfaceGUI } from "../../Infrastructure/gui/ServiceStyleInterfaceGUI.js";

/** Pilote exclusivement le panneau intégré à la texture GUI principale. */
export class ControleurAccueil {
    constructor({ etatApplication, serviceBlocagePointeurGUI, advancedTexture = null,
        configuration = constantesAccueil, ouvrirAccessibilite = null } = {}) {
        this.etatApplication = etatApplication;
        this.serviceBlocagePointeurGUI = serviceBlocagePointeurGUI;
        this.advancedTexture = advancedTexture ?? etatApplication?.gui?.advancedTexture;
        this.configuration = configuration;
        this.ouvrirAccessibilite = ouvrirAccessibilite;
        this.serviceTexteAvecIcone = null;
        this.panneauAccueil = null;
        this.panneauImportation = null;
        this.boutonFermerImportation = null;
        this.iconeFermetureImportation = null;
        this.etape = null;
        this.boutonFermer = null;
        this.boutonNePlusAfficher = null;
        this.estOuvert = false;
        this.nePlusAfficher = false;
        this.abonnements = [];
        this.gestionnaireClavier = null;
        this.installe = false;
        this.serviceIconesGUI = new ServiceIconesGUI();
        this.serviceStyleInterfaceGUI = new ServiceStyleInterfaceGUI();
        this.iconeFermeture = null;
        this.conteneurIconeAccessibilite = null;
        this.iconeAccessibilite = null;
        this.couleurIconeAccessibilite = null;
    }

    static doitAfficherAuDemarrage(configuration = constantesAccueil) {
        try {
            return globalThis.localStorage?.getItem?.(configuration.cleNePlusAfficher) !== "true";
        } catch { return true; }
    }

    obtenir(nom) {
        return this.advancedTexture?.getControlByName?.(nom) ?? null;
    }

    descendants(controle) {
        if (!controle) return [];
        return [controle, ...(controle.children ?? []).flatMap(enfant => this.descendants(enfant))];
    }

    estBouton(controle) {
        return controle?.className === "Button" || controle?.getClassName?.() === "Button";
    }

    ancetreBouton(controle) {
        for (let courant = controle; courant && courant !== this.panneauAccueil; courant = courant.parent) {
            if (this.estBouton(courant)) return courant;
        }
        return null;
    }

    installer() {
        if (this.installe) return true;
        this.panneauAccueil = this.obtenir(configurationIconesGUI.cibles.accueil);
        if (!this.panneauAccueil) {
            console.warn("[Accueil] Panneau intégré BienvRect introuvable dans guiTexture.json.");
            this.definirEtatAccueilOuvert(false);
            return false;
        }

        const controles = this.descendants(this.panneauAccueil);
        // Le nom du pictogramme est déclaré dans constantesInterface.js.
        // Son bouton parent sert de secours si le nom du bouton diffère.
        const icone = controles.find(c => c.name === configurationIconesGUI.croixAccueil.nom);
        this.iconeFermeture = icone ?? null;
        this.conteneurIconeAccessibilite = controles.find(c => c.name === configurationIconesGUI.cibles.accueilIcone) ?? null;
        this.boutonFermer = controles.find(c => c.name === "BienvFermBtn" && this.estBouton(c))
            ?? this.ancetreBouton(icone)
            ?? controles.find(c => this.estBouton(c) && /ferm|close|quitt/i.test(c.name ?? ""))
            ?? null;
        this.boutonNePlusAfficher = controles.find(c => this.estBouton(c)
            && /neplus|plusaff|check|coche/i.test(c.name ?? "")) ?? null;

        if (this.boutonFermer) {
            this.boutonFermer.isEnabled = true;
            this.boutonFermer.isHitTestVisible = true;
            this.boutonFermer.isPointerBlocker = true;
            this.iconeFermeture ??= this.descendants(this.boutonFermer).find(c =>
                c !== this.boutonFermer && /^(?:x|×|✕)$/i.test(String(c.text ?? "").trim())) ?? null;
            this.preparerCroixAccueil();
            this.brancherClic(this.boutonFermer, () => this.fermer());
        } else {
            console.warn("[Accueil] Bouton de fermeture non reconnu. Échap permet de fermer le panneau.");
        }

        this.panneauImportation = this.obtenir("ImpoRect");
        const controlesImportation = this.descendants(this.panneauImportation);
        this.boutonFermerImportation = controlesImportation.find(c => c.name === "ImpoFermBtn" && this.estBouton(c)) ?? null;
        this.iconeFermetureImportation = controlesImportation.find(c => c.name === "ImpoFermBtnIco") ?? null;
        if (this.boutonFermerImportation) {
            this.boutonFermerImportation.isEnabled = true;
            this.boutonFermerImportation.isHitTestVisible = true;
            this.boutonFermerImportation.isPointerBlocker = true;
            this.brancherClic(this.boutonFermerImportation, () => this.fermerImportation());
        }
        this.synchroniserIconeAccessibilite();
        const description = controles.find(c => /personnalisez/i.test(String(c.metadata?.texteOriginal ?? c.text ?? ""))
            && /couleurs/i.test(String(c.metadata?.texteOriginal ?? c.text ?? "")) && c.onLinesReadyObservable);
        const cible = this.ancetreBouton(this.conteneurIconeAccessibilite) ?? this.conteneurIconeAccessibilite;
        this.serviceTexteAvecIcone = new ServiceTexteAvecIconeGUI({ texture: this.advancedTexture,
            panneau: this.panneauAccueil, texte: description, icone: cible,
            ouvrirAccessibilite: this.ouvrirAccessibilite,
            autoriserDebordementGlyphes: this.configuration.autoriserDebordementGlyphes === true });
        if (!this.serviceTexteAvecIcone.installer()) console.warn("[Accueil] Texte avec icône non installé", this.serviceTexteAvecIcone.etat());
        this.etatApplication.services?.texteResponsive?.planifierAjustement?.(80);
        this.nePlusAfficher = !ControleurAccueil.doitAfficherAuDemarrage(this.configuration);
        if (this.boutonNePlusAfficher) {
            this.brancherClic(this.boutonNePlusAfficher, () => this.basculerNePlusAfficher());
            this.mettreAJourCoche();
        }

        this.gestionnaireClavier = (evenement) => {
            if (!this.estOuvert) return;
            if (evenement.key === "Escape") {
                evenement.preventDefault?.();
                evenement.stopImmediatePropagation?.();
                this.fermer();
            } else if (evenement.code === "Space" || evenement.key === " ") {
                evenement.preventDefault?.();
                evenement.stopImmediatePropagation?.();
            }
        };
        globalThis.window?.addEventListener?.("keydown", this.gestionnaireClavier, true);
        this.installe = true;
        if (this.nePlusAfficher) this.terminerAccueil();
        else this.ouvrir();
        return true;
    }

    preparerCroixAccueil() {
        if (!this.boutonFermer || !this.iconeFermeture) return;
        this.serviceStyleInterfaceGUI.ajusterIconeFermeture(this.boutonFermer, this.iconeFermeture);
    }

    synchroniserIconeAccessibilite() {
        const cible = this.conteneurIconeAccessibilite;
        if (!cible || !globalThis.BABYLON?.GUI) return;
        const theme = obtenirThemeInterface(this.etatApplication?.interface?.parametres?.theme);
        const couleurBrute = String(theme?.boutonTexte ?? "#000000");
        const couleur = /^#[0-9a-f]{6}/i.test(couleurBrute) ? couleurBrute.slice(0, 7) : "#000000";
        const regle = configurationIconesGUI.accueilAccessibilite;
        const precedente = this.iconeAccessibilite;
        const icone = this.serviceIconesGUI.installerAccessibiliteVectorielle(
            cible, regle.nom, couleur, { categorie: "accueilAccessibilite" });
        if (!icone) return;

        this.iconeAccessibilite = icone;
        let change = precedente !== icone || this.couleurIconeAccessibilite !== couleur;
        this.couleurIconeAccessibilite = couleur;
        // Le conteneur BienvIco reste seul responsable de la zone cliquable.
        const proprietes = { isVisible: true, notRenderable: false, alpha: 1,
            isHitTestVisible: false, isPointerBlocker: false };
        for (const [cle, valeur] of Object.entries(proprietes)) {
            if (icone[cle] !== valeur) { icone[cle] = valeur; change = true; }
        }
        if (change) {
            icone._markAsDirty?.();
            cible._markAsDirty?.();
            this.advancedTexture?.markAsDirty?.();
        }
    }

    brancherClic(controle, action) {
        const observable = controle?.onPointerClickObservable;
        if (!observable?.add) return;
        this.abonnements.push({ observable, jeton: observable.add(action) });
    }

    afficherPanneau(panneau, visible) {
        if (!panneau) return;
        panneau.isVisible = visible;
        panneau.isHitTestVisible = visible;
        if (visible) {
            panneau.isEnabled = true;
            panneau.isPointerBlocker = true;
        }
    }

    ouvrir() {
        if (!this.panneauAccueil) return;
        this.afficherPanneau(this.panneauImportation, false);
        this.afficherPanneau(this.panneauAccueil, true);
        this.etape = "bienvenue";
        this.definirEtatAccueilOuvert(true);
        this.preparerCroixAccueil();
        this.synchroniserIconeAccessibilite();
        this.marquerGUI();
    }

    // Le même verrou d'accueil est maintenu pendant la transition : aucune
    // image 3D ni indicateur de chargement ne réapparaît entre les étapes.
    ouvrirImportation() {
        if (!this.panneauImportation || !this.boutonFermerImportation) {
            this.terminerAccueil();
            return;
        }
        this.afficherPanneau(this.panneauAccueil, false);
        this.afficherPanneau(this.panneauImportation, true);
        this.etape = "importation";
        this.definirEtatAccueilOuvert(true);
        this.serviceStyleInterfaceGUI.ajusterIconeFermeture(this.boutonFermerImportation, this.iconeFermetureImportation);
        this.marquerGUI();
    }

    fermer() {
        if (this.etape === "bienvenue") this.ouvrirImportation();
        else this.terminerAccueil();
    }

    fermerImportation() {
        if (this.etape === "importation") this.terminerAccueil();
    }

    terminerAccueil() {
        this.afficherPanneau(this.panneauAccueil, false);
        this.afficherPanneau(this.panneauImportation, false);
        this.etape = null;
        this.definirEtatAccueilOuvert(false);
        this.marquerGUI();
    }

    // Une fermeture effectuée par un autre contrôleur suit le même parcours.
    synchroniserDepuisPanneau() {
        const bienvenue = this.panneauAccueil?.isVisible === true;
        const importation = this.panneauImportation?.isVisible === true;
        if (bienvenue) {
            if (importation) this.afficherPanneau(this.panneauImportation, false);
            this.etape = "bienvenue";
            this.synchroniserIconeAccessibilite();
        } else if (this.etape === "bienvenue") {
            this.ouvrirImportation();
        } else if (importation) {
            this.etape = "importation";
        } else {
            this.etape = null;
        }
        const ouvert = this.etape !== null;
        if (ouvert !== this.estOuvert || this.etatApplication?.interface?.accueilOuvert !== ouvert) {
            this.definirEtatAccueilOuvert(ouvert);
        }
        return ouvert;
    }

    definirEtatAccueilOuvert(ouvert) {
        this.estOuvert = Boolean(ouvert);
        if (this.etatApplication?.interface) {
            this.etatApplication.interface.accueilOuvert = this.estOuvert;
        }
        // Le CSS masque également un indicateur HTML créé après l'ouverture.
        const html = globalThis.document?.documentElement;
        if (this.estOuvert) html?.setAttribute("data-anna-accueil-ouvert", "true");
        else html?.removeAttribute("data-anna-accueil-ouvert");
        this.serviceBlocagePointeurGUI?.definirVerrouForce?.(this.estOuvert);
    }

    basculerNePlusAfficher() {
        this.nePlusAfficher = !this.nePlusAfficher;
        try {
            globalThis.localStorage?.setItem?.(this.configuration.cleNePlusAfficher, String(this.nePlusAfficher));
        } catch { /* La préférence reste utilisable pendant la session. */ }
        this.mettreAJourCoche();
    }

    mettreAJourCoche() {
        if (!this.boutonNePlusAfficher) return;
        this.boutonNePlusAfficher.metadata = {
            ...this.boutonNePlusAfficher.metadata, coche: this.nePlusAfficher
        };
        const coche = this.descendants(this.boutonNePlusAfficher).find(c =>
            c !== this.boutonNePlusAfficher && (/coche|checkmark/i.test(c.name ?? "") || c.text === "✓"));
        if (coche) coche.isVisible = this.nePlusAfficher;
        this.marquerGUI();
    }

    marquerGUI() {
        this.panneauAccueil?._markAsDirty?.();
        this.panneauImportation?._markAsDirty?.();
        this.advancedTexture?.markAsDirty?.();
    }

    detruire() {
        this.terminerAccueil();
        this.serviceTexteAvecIcone?.detruire();
        for (const { observable, jeton } of this.abonnements) observable.remove?.(jeton);
        this.abonnements = [];
        if (this.gestionnaireClavier) {
            globalThis.window?.removeEventListener?.("keydown", this.gestionnaireClavier, true);
        }
        this.gestionnaireClavier = null;
        this.installe = false;
        // Ne jamais disposer advancedTexture : elle contient aussi les menus.
    }
}
