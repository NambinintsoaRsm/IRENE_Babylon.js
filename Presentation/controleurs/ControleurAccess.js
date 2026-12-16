import { ServiceClicExterieurGUI } from "../../Infrastructure/gui/ServiceClicExterieurGUI.js";
import { lireDispositionAccessGUI } from "../../Configuration/configurationDispositionAccessGUI.js";
import { accessibiliteGlobaleModifiee } from "../../Domain/interface/PolitiqueReinitialisationAccessibilite.js";
import { ServiceVisibiliteReinitialiserGUI } from "../../Infrastructure/gui/ServiceVisibiliteReinitialiserGUI.js";
import { PALIERS_TEXTE, prochainPourcentageTexte } from "../../Domain/interface/PourcentageTexte.js";
import { ServiceAgrandissementAccessGUI } from "../../Infrastructure/gui/ServiceAgrandissementAccessGUI.js";
import { configurationIconesGUI } from "../../Configuration/configurationIconesGUI.js";
import { ServiceIconesGUI } from "../../Infrastructure/gui/ServiceIconesGUI.js";
/**
 * @file Contrôleur de présentation du panneau Accessibilité.
 *
 * Rôle : relier le bouton flottant, la fenêtre et la case d'activation au Use Case
 * ToggleAccessUC, puis synchroniser immédiatement l'état visuel de la GUI.
 *
 * Utilisation : main.js appelle brancherDepuisNomsGUI() après le chargement complet
 * de la GUI. Les préférences elles-mêmes restent gérées dans ToggleAccessUC.
 */
import { ServiceSelectionPoliceGUI } from "../../Infrastructure/gui/ServiceSelectionPoliceGUI.js";
import { ServicePositionnementEnLigneGUI } from "../../Infrastructure/gui/ServicePositionnementEnLigneGUI.js";
import { ServiceInterrupteurGUI } from "../../Infrastructure/gui/ServiceInterrupteurGUI.js";
import { constantesInterface, obtenirThemeInterface } from "../../Configuration/constantesInterface.js";

/**
 * Contrôleur du panneau Accessibilité.
 *
 * Le bouton flottant AccesBtn ne modifie pas directement les réglages :
 * il ouvre la fenêtre AccesRect. L'activation/désactivation se fait dans
 * la fenêtre via AccessCheckBtn.
 */
export class ControleurAccess {
    constructor({ etatApplication, changerPourcentageTexteUC, reinitialiserAccessibiliteUC, synchroniserPreferencesRestaurees, toggleAccessUC, changerEspacementTexteUC, changerGrandCurseurUC, changerGrasUC, synchroniserAncienGras, serviceCurseurGUI, serviceStyleInterfaceGUI, changerPoliceUC, chargerPolice, synchroniserAncienMenuPolice }) {
        this.etatApplication = etatApplication;
        this.changerPourcentageTexteUC = changerPourcentageTexteUC;
        this.reinitialiserAccessibiliteUC = reinitialiserAccessibiliteUC;
        this.synchroniserPreferencesRestaurees = synchroniserPreferencesRestaurees;
        this.toggleAccessUC = toggleAccessUC;
        this.changerEspacementTexteUC = changerEspacementTexteUC;
        this.changerGrandCurseurUC = changerGrandCurseurUC;
        this.changerGrasUC = changerGrasUC;
        this.synchroniserAncienGras = synchroniserAncienGras;
        this.serviceCurseurGUI = serviceCurseurGUI;
        this.changerPoliceUC = changerPoliceUC;
        this.chargerPolice = chargerPolice;
        this.synchroniserAncienMenuPolice = synchroniserAncienMenuPolice;
        this.selectionPolice = new ServiceSelectionPoliceGUI(constantesInterface.panneauAccessibilite.choixPolice, serviceStyleInterfaceGUI);
        this.numeroChoixPolice = 0;
        this.serviceStyleInterfaceGUI = serviceStyleInterfaceGUI;
        this.serviceIconesGUI = new ServiceIconesGUI();
        this.bouton = null;
        this.panneau = null;
        this.boutonRetour = null;
        this.caseBtn = null;
        this.caseTxt = null;
        this.texteBouton = null;
        this.titre = null;
        this.iconeBouton = null;
        this._dernierClicMs = 0;
        this._observateurThemeIcone = null;
        this._compteurSurveillanceIcone = 0;
        this._themeObserve = null;
    }

    brancherDepuisNomsGUI(noms = {}) {
        this.bouton = this.trouverBoutonAccessibilite(noms.bouton ?? "AccesBtn");
        if (this.bouton && this.etatApplication.gui?.controles) {
            // Alias canonique utilisé par les autres contrôleurs du menu.
            this.etatApplication.gui.controles.AccesBtn = this.bouton;
        }

        this.texteBouton = this.trouverEnfantParNom(this.bouton, noms.texte ?? "AccesBtnTxt")
            ?? this.trouverPremierTextBlock(this.bouton);

        this.panneau = this.obtenir(noms.panneau) ?? this.obtenir("AccesRect");
        this.boutonRetour = this.trouverEnfantParNom(this.panneau, noms.retour ?? "AccesFermBtn")
            ?? this.trouverEnfantParNom(this.panneau, "AccesFermBtn")
            ?? this.trouverEnfantParNom(this.panneau, "AccesRetourBtn");
        // Le GUI Editor peut exporter le panneau ouvert : le démarrage doit
        // toujours partir d'un panneau fermé, avant le suivi du menu principal.
        this.fermerPanneau();
        this.clicExterieur?.detruire();
        if (this.panneau && this.etatApplication.canvas && this.etatApplication.gui.advancedTexture) {
            this.clicExterieur = new ServiceClicExterieurGUI({
                canvas: this.etatApplication.canvas,
                texture: this.etatApplication.gui.advancedTexture,
                panneau: this.panneau,
                fermer: () => this.fermerPanneau(),
                sceneGUI: this.etatApplication.scenes?.sceneGUI
            });
        }
        this.caseBtn = this.obtenir(noms.caseBtn) ?? this.obtenir("AccessCheckBtn");
        this.caseTxt = this.obtenir(noms.caseTxt) ?? this.obtenir("AccessCheckBtnTxt") ?? this.trouverPremierTextBlock(this.caseBtn);
        this.titre = this.obtenir(noms.titre) ?? this.obtenir("AccesTitle");

        if (!this.bouton) {
            console.warn("[Accessibilité] Bouton introuvable. Nom attendu : AccesBtn.");
            return;
        }

        this.preparerBoutonIcone();
        this.preparerCaseActivation();
        this.preparerTitreAccessibilite();
        this.preparerAgrandissement();
        this.preparerNouveauxControles();
        this.agrandissement?.installerDisposition(() => this.positionnementEspacement);
        this.mettreAJourCase(this.etatApplication.accessibilite?.actif === true);
        this.installerSynchronisationCouleurDynamique();
        this.planifierAjustementTitreInitial();

        const ouvrir = () => this.ouvrirPanneauDepuisBouton();

        this.bouton.onPointerClickObservable?.clear?.();
        this.bouton.onPointerClickObservable?.add?.(ouvrir);

        // Sécurité : selon les contrôles superposés du GUI, certains navigateurs
        // déclenchent plus sûrement le pointerUp que le click sur les boutons ronds.
        this.bouton.onPointerUpObservable?.clear?.();
        this.bouton.onPointerUpObservable?.add?.(ouvrir);

        this.boutonRetour?.onPointerClickObservable?.clear?.();
        this.boutonRetour?.onPointerClickObservable?.add?.(() => {
            this.fermerPanneau();
        });

        this.caseBtn?.onPointerClickObservable?.clear?.();
        this.caseBtn?.onPointerClickObservable?.add?.(() => {
            const resultat = this.toggleAccessUC?.executer?.({ sauvegarderProfil: true });

            // La mise à jour doit être immédiate : sans cela, certains textes
            // ne reprenaient la taille accessibilité qu'après un rafraîchissement.
            this.synchroniserEtatVisuel();
            this.forcerRafraichissementTexteApresToggle();

            console.log("[Accessibilité]", resultat);
        });
    }

    preparerAgrandissement() {
        if (!this.panneau || this.agrandissement) return;
        const texture = this.etatApplication.gui.advancedTexture;
        this.agrandissement = new ServiceAgrandissementAccessGUI({ panneau: this.panneau, texture,
            configuration: constantesInterface.panneauAccessibilite.agrandissement });
        this.moins = this.trouverEnfantParNom(this.panneau, "AcMinusBtn");
        this.plus = this.trouverEnfantParNom(this.panneau, "AcPlusBtn");
        this.valeurPourcentage = this.trouverEnfantParNom(this.panneau, "AcValTxt");
        for (const [bouton, direction] of [[this.moins,-1],[this.plus,1]]) {
            if (bouton) {
                // L’opacité représente la limite métier et non le survol natif.
                bouton.pointerEnterAnimation = () => {};
                bouton.pointerOutAnimation = () => {};
            }
            bouton?.onPointerClickObservable?.add(() => {
                const avant = this.etatApplication.interface.parametres.pourcentageTexte ?? 100;
                const cible = prochainPourcentageTexte(avant,direction);
                if (cible === avant) this.agrandissement.signalerLimite(bouton);
                else this.reglerPourcentage(cible, true);
            });
        }
        const reset = this.trouverEnfantParNom(this.panneau, "AccesReintBtn");
        reset?.onPointerClickObservable?.add(() => {
            if (accessibiliteGlobaleModifiee(this.etatApplication.interface.parametres, this.etatApplication.apparence.parametres)) {
                this.reinitialiserAccessibilite();
            }
        });
        this.pourcentageAffiche = 100;
    }

    reinitialiserAccessibilite() {
        // Invalider un choix de police dont le chargement est encore en cours,
        // même si la police métier était déjà Arial avant le clic.
        ++this.numeroChoixPolice;
        const avant = this.etatApplication.interface.parametres;
        const p = this.reinitialiserAccessibiliteUC.executer();
        const serviceTexte = this.etatApplication.services?.texteGUI;
        const zoomEnCours = this.agrandissement && (
            this.pourcentageAffiche !== p.pourcentageTexte || this.agrandissement.animation != null
        );
        // Conserver le moment historique d'application de la taille : fin du
        // zoom du panneau. Police et espacement peuvent déjà se mettre à jour.
        if (zoomEnCours) serviceTexte?.figerPourcentageVisuel?.(avant.pourcentageTexte);
        else serviceTexte?.libererPourcentageVisuel?.();

        this.synchroniserPreferencesRestaurees?.();
        this.synchroniserAncienMenuPolice?.();
        this.synchroniserChoixPolice(true, true);
        this.synchroniserInterrupteur(true);
        this.forcerRafraichissementTexteApresToggle();
        this.synchroniserPourcentage(true);
        this.synchroniserVisibiliteReinitialiser();
        return p;
    }

    reglerPourcentage(pourcentage, animer = false) {
        this.changerPourcentageTexteUC.executer(pourcentage);
        this.synchroniserPourcentage(animer);
        this.synchroniserVisibiliteReinitialiser();
        return pourcentage;
    }

    synchroniserPourcentage(animer = false) {
        if (!this.agrandissement) return;
        const p = this.etatApplication.interface.parametres.pourcentageTexte ?? 100;
        const libelle = `${p} %`;
        if (this.valeurPourcentage) {
            const t = this.valeurPourcentage;
            t.metadata = { ...t.metadata, texteDynamique: true, texteOriginal: libelle, responsiveTexteOriginal: libelle };
            if (t.text !== libelle) t.text = libelle;
        }
        for (const [bouton, limite] of [[this.moins, p === PALIERS_TEXTE[0]], [this.plus, p === PALIERS_TEXTE.at(-1)]]) {
            if (!bouton) continue;
            bouton.metadata = { ...bouton.metadata, limiteAgrandissement: limite };
            bouton.alpha = limite ? .45 : 1;
            // Garder les clics possibles pour le retour visuel aux limites.
        }
        if (this.pourcentageAffiche === p) return;
        this.pourcentageAffiche = p;
        this.agrandissement.changer(p/100, animer, () => {
            this.etatApplication.services?.texteGUI?.libererPourcentageVisuel?.();
            this.forcerRafraichissementTexteApresToggle();
            this.positionnementEspacement?.invaliderMesures?.();
            this.planifierAjustementTitreInitial();
            this.synchroniserNouveauxControles();
        });
    }

    diagnosticAgrandissement() {
        const textes = [];
        const parcourir = c => {
            if (!c) return;
            if (c instanceof BABYLON.GUI.TextBlock && c.isVisible !== false && String(c.text ?? "").trim()) {
                textes.push({ nom: c.name, reference: c.metadata?.fontSizeOriginal,
                    demandee: c.metadata?.fontSizeDemandeeAutoFit,
                    appliquee: c.fontSize, pixelsRendu: c.fontSizeInPixels });
            }
            for (const enfant of c.children ?? []) parcourir(enfant);
        };
        parcourir(this.panneau);
        return { pourcentage: this.etatApplication.interface.parametres.pourcentageTexte,
            facteurGeometrie: this.agrandissement?.facteur, largeurReference: this.agrandissement?.largeur,
            largeur: this.panneau?.width, largeurPixels: this.panneau?.widthInPixels,
            hauteurContenu: this.agrandissement?.contenu?.height, disposition: this.agrandissement?.disposition?.diagnostic, textes };
    }

    preparerNouveauxControles() {
        const chercher = nom => this.trouverEnfantParNom(this.panneau, nom);
        this.selectionPolice.installer(chercher, async police => {
            const numero = ++this.numeroChoixPolice;
            const avant = this.etatApplication.interface.parametres.police;
            try {
                await this.chargerPolice?.(police);
                if (numero !== this.numeroChoixPolice || avant !== this.etatApplication.interface.parametres.police) return;
                this.changerPoliceUC.executer(police);
                this.synchroniserAncienMenuPolice?.();
                this.forcerRafraichissementTexteApresToggle();
                this.synchroniserChoixPolice(true);
                this.synchroniserVisibiliteReinitialiser();
            } catch (erreur) { console.warn("[Accessibilité] Police non appliquée", erreur); }
        });
        // Précharger les quatre aperçus, sans changer le réglage utilisateur.
        if (!this.apercusPrecharges) {
            this.apercusPrecharges = true;
            Promise.allSettled(constantesInterface.panneauAccessibilite.choixPolice.options.map(o => this.chargerPolice?.(o.police)))
                .then(() => this.forcerRafraichissementTexteApresToggle());
        }
        this.croixPanneau = chercher(configurationIconesGUI.croixAccessibilite.nom);
        this.boutonReinitialiser = chercher("AccesReintBtn");
        if (this.boutonReinitialiser && !this.visibiliteReinitialiser) {
            this.visibiliteReinitialiser = new ServiceVisibiliteReinitialiserGUI({
                bouton: this.boutonReinitialiser,
                dureeMs: constantesInterface.panneauAccessibilite.agrandissement.dureeMs
            });
        }
        const bouton = chercher("AcEspaTextBtn");
        if (bouton && !this.interrupteurEspacement) {
            const texte = chercher("AcEspaTextBtnTxt");
            if (texte) {
                texte.text = "";
                texte.isVisible = false;
                texte.isHitTestVisible = false;
                texte.metadata = { ...texte.metadata, texteOriginal: "", nePasAutoFit: true, nePasAccessibilite: true };
            }
            this.interrupteurEspacement = new ServiceInterrupteurGUI(bouton, constantesInterface.panneauAccessibilite.interrupteur);
            const libelle = chercher("AcEspaTextTxt");
            const ligne = chercher("AcEspaTextStaPan");
            if (libelle && ligne) {
                const texture = this.etatApplication.gui?.advancedTexture;
                const assurerHauteur = hauteur => this.agrandissement?.disposition?.reserverInterrupteur(hauteur);
                this.positionnementEspacement = new ServicePositionnementEnLigneGUI({
                    texture, ligne, texte: libelle, controle: bouton, assurerHauteur,
                    regle: { ...constantesInterface.panneauAccessibilite.interrupteur, espacementPx: lireDispositionAccessGUI(chercher).espacements.interrupteur } });
                if (this.positionnementEspacement.installer()) {
                    const service = this.positionnementEspacement;
                    window.testInterrupteur = {
                        etat: () => { const etat = service.etat(); console.log(etat); return etat; },
                        decalageY: valeur => service.regler("decalageY", valeur),
                        marge: valeur => service.regler("marge", valeur),
                        reset: () => service.reset()
                    };
                }
            }
            bouton.onPointerClickObservable?.add(() => {
                const actif = this.etatApplication.interface.parametres.espacementTexte !== true;
                this.changerEspacementTexteUC.executer(actif);
                this.synchroniserInterrupteur(true);
                this.forcerRafraichissementTexteApresToggle();
                this.synchroniserVisibiliteReinitialiser();
            });
        }
        // Les autres interrupteurs utilisent le même rendu que l’espacement.
        for (const [nom, cle] of [["AcGrasTextBtn", "interrupteurGras"], ["AcGrandCurBtn", "interrupteurGrandCurseur"], ["AcLectVoBtn", "interrupteurLectureVocale"]]) {
            const controle = chercher(nom);
            if (!controle || this[cle]) continue;
            const texte = chercher(`${nom}Txt`);
            if (texte) {
                texte.text = "";
                texte.isVisible = false;
                texte.isHitTestVisible = false;
                texte.metadata = { ...texte.metadata, texteOriginal: "", nePasAutoFit: true, nePasAccessibilite: true };
            }
            this[cle] = new ServiceInterrupteurGUI(controle, constantesInterface.panneauAccessibilite.interrupteur);
            if (nom === "AcGrasTextBtn") {
                controle.onPointerClickObservable?.add(() => {
                    this.changerGrasUC.executer(this.etatApplication.interface.parametres.gras !== true);
                    this.synchroniserAncienGras?.();
                    this.synchroniserInterrupteur(true);
                    this.forcerRafraichissementTexteApresToggle();
                    this.synchroniserVisibiliteReinitialiser();
                });
            } else if (nom === "AcGrandCurBtn") {
                controle.onPointerClickObservable?.add(() => {
                    this.changerGrandCurseurUC.executer(this.etatApplication.interface.parametres.grandCurseur !== true);
                    this.synchroniserInterrupteur(true);
                    this.synchroniserVisibiliteReinitialiser();
                });
            } else {
                controle.isEnabled = false;
            }
        }
        if (this.boutonReinitialiser && !this.survolReinitialiserBranche) {
            this.survolReinitialiserBranche = true;
            this.boutonReinitialiser.onPointerEnterObservable?.add(() => { this.survolReinitialiser = true; this.actualiserFondReinitialiser(); });
            this.boutonReinitialiser.onPointerOutObservable?.add(() => { this.survolReinitialiser = false; this.actualiserFondReinitialiser(); });
        }
        this.synchroniserNouveauxControles();
    }

    synchroniserInterrupteur(animer = false) {
        this.interrupteurEspacement?.synchroniser(
            this.etatApplication.interface.parametres.espacementTexte === true,
            this.obtenirThemeActif()?.boutonTexte ?? "#000000", animer,
            this.obtenirThemeActif()?.boutonFond ?? "#FFFFFF");
        const actif = this.etatApplication.interface.parametres.grandCurseur === true;
        const theme = this.obtenirThemeActif();
        this.interrupteurGras?.synchroniser(this.etatApplication.interface.parametres.gras === true, theme?.boutonTexte ?? "#000000", animer, theme?.boutonFond ?? "#FFFFFF");
        this.interrupteurGrandCurseur?.synchroniser(actif, theme?.boutonTexte ?? "#000000", animer, theme?.boutonFond ?? "#FFFFFF");
        this.interrupteurLectureVocale?.synchroniser(false, theme?.boutonTexte ?? "#000000", false, theme?.boutonFond ?? "#FFFFFF");
        this.serviceCurseurGUI?.synchroniser(actif);
    }

    actualiserFondReinitialiser() {
        if (!this.boutonReinitialiser) return;
        const sombre = ["noir", "gris-fonce"].includes(this.etatApplication.interface.parametres.theme);
        const c = constantesInterface.panneauAccessibilite.reinitialiser;
        this.boutonReinitialiser.background = sombre
            ? (this.survolReinitialiser ? c.survolSombre : c.fondSombre)
            : (this.survolReinitialiser ? c.survolClair : c.fondClair);
    }

    synchroniserChoixPolice(animer = false, forcer = false) {
        const p = this.etatApplication.interface.parametres;
        this.selectionPolice.synchroniser(p.police, this.obtenirThemeActif(), p.tailleBorduresBoutons, animer, forcer);
    }

    synchroniserVisibiliteReinitialiser() {
        this.visibiliteReinitialiser?.synchroniser(
            accessibiliteGlobaleModifiee(this.etatApplication.interface.parametres, this.etatApplication.apparence.parametres),
            this.panneau?.isVisible === true);
    }

    synchroniserNouveauxControles() {
        this.synchroniserVisibiliteReinitialiser();
        this.synchroniserPourcentage();
        this.synchroniserChoixPolice(false, true);
        if (this.croixPanneau && this.boutonRetour) {
            this.croixPanneau.color = this.obtenirThemeActif()?.boutonTexte ?? "#000000";
            this.serviceStyleInterfaceGUI?.ajusterIconeFermeture(this.boutonRetour, this.croixPanneau);
        }
        this.synchroniserInterrupteur();
        this.actualiserFondReinitialiser();
    }

    trouverBoutonAccessibilite(nom) {
        const texture = this.etatApplication.gui?.advancedTexture;
        const menu = texture?.getControlByName?.("MainMenuRect") ?? this.obtenir("MainMenuRect");
        const descendants = [];
        const parcourir = c => {
            if (!c) return;
            descendants.push(c);
            for (const enfant of c.children ?? []) parcourir(enfant);
        };
        parcourir(menu);
        const estConteneur = c => typeof c?.addControl === "function";
        const exact = descendants.find(c => c.name === nom && estConteneur(c));
        if (exact) return exact;
        const texte = descendants.find(c => /^(?:Acces|Access|Acc)BtnTxt$/i.test(c.name ?? ""));
        if (estConteneur(texte?.parent)) return texte.parent;
        const variantes = descendants.filter(c => estConteneur(c) &&
            /^(?:acc(?:es|ess|essibilite|esibilite)?|accessibility)(?:btn|ico|icon|rect)$/i.test(c.name ?? ""));
        const boutons = variantes.filter(c => /btn$/i.test(c.name));
        if (boutons.length === 1) return boutons[0];
        if (variantes.length === 1) return variantes[0];
        // Anciennes interfaces : un seul bouton rond restant dans BotGrid.
        const bas = descendants.find(c => c.name === "BotGrid");
        const ronds = (bas?.children ?? []).filter(c => estConteneur(c) &&
            !/loupe|avis|ferm|quit|zoom/i.test(c.name ?? "") &&
            (c.getClassName?.() === "Ellipse" || Number(c.cornerRadius) >= 20 ||
                (c.width === c.height && c.fixedRatio === 1)));
        if (ronds.length === 1) return ronds[0];
        // Aucun choix arbitraire si plusieurs contrôles portent un nom proche.
        const global = texture?.getControlByName?.(nom) ?? this.obtenir(nom);
        return estConteneur(global) ? global : null;
    }

    preparerBoutonIcone() {
        if (!this.bouton || !globalThis.BABYLON?.GUI) return;

        this.bouton.metadata = {
            ...(this.bouton.metadata ?? {}),
            boutonAccessibilite: true
        };

        // On conserve la taille, la position et le fond définis par le GUI / thème.
        // Le code ajoute seulement le pictogramme dans le bouton existant.
        this.bouton.isPointerBlocker = true;
        this.bouton.isHitTestVisible = true;
        this.bouton.isEnabled = true;
        this.bouton.clipChildren = true;
        this.bouton.clipContent = true;
        this.bouton.paddingLeft = "0px";
        this.bouton.paddingRight = "0px";
        this.bouton.paddingTop = "0px";
        this.bouton.paddingBottom = "0px";
        // Conserver le rayon défini dans le JSON.

        if (this.texteBouton) {
            this.texteBouton.text = "";
            this.texteBouton.isVisible = false;
            this.texteBouton.isHitTestVisible = false;
            this.texteBouton.isPointerBlocker = false;
            this.texteBouton.metadata = {
                ...(this.texteBouton.metadata ?? {}),
                texteDynamique: false,
                nePasAutoFit: true
            };
            this.texteBouton._markAsDirty?.();
        }

        this.mettreAJourCouleurIcone({ forcer: true });
        this.planifierSynchronisationCouleurIcone();
    }

    planifierSynchronisationCouleurIcone() {
        const appliquer = () => this.mettreAJourCouleurIcone();
        requestAnimationFrame(appliquer);
        setTimeout(appliquer, 80);
        setTimeout(appliquer, 180);
        setTimeout(appliquer, 350);
    }

    // Le pictogramme du menu est dessiné directement, indépendamment de l'accueil.
    mettreAJourCouleurIcone({ forcer = false } = {}) {
        const bouton = this.bouton;
        if (!bouton || !globalThis.BABYLON?.GUI) return false;
        const couleur = this.couleurIconeAccessibilite();
        const regle = configurationIconesGUI.accessibilite;
        const precedente = this.iconeBouton;
        const couleurPrecedente = this.couleurIconeCourante;
        const icone = this.serviceIconesGUI.installerAccessibiliteVectorielle(bouton, regle.nom, couleur);
        if (!icone) return false;
        this.iconeBouton = icone;
        this.couleurIconeCourante = couleur;
        let change = precedente !== icone || couleurPrecedente !== couleur;
        const proprietes = { alpha: 1, isVisible: true, notRenderable: false,
            isHitTestVisible: false, isPointerBlocker: false };
        for (const [cle, valeur] of Object.entries(proprietes)) {
            if (icone[cle] !== valeur) { icone[cle] = valeur; change = true; }
        }
        if (change || forcer) {
            icone._markAsDirty?.();
            bouton._markAsDirty?.();
            this.etatApplication.gui?.advancedTexture?.markAsDirty?.();
        }
        return change;
    }

    diagnosticIcone() {
        const b = this.bouton;
        const i = this.iconeBouton;
        return {
            bouton: b?.name ?? null,
            boutonVisible: b?.isVisible ?? null,
            fondBouton: b?.background ?? null,
            largeurBouton: b?.widthInPixels ?? null,
            hauteurBouton: b?.heightInPixels ?? null,
            icone: i?.name ?? null,
            rattachee: Boolean(i && b?.children?.includes(i)),
            renduVectoriel: i?.metadata?.renduAccessibiliteVectoriel === true,
            nombreDessins: i?.metadata?.nombreDessins ?? 0,
            imageChargee: i?.isLoaded ?? null,
            parent: i?.parent?.name ?? null,
            ancetres: (() => {
                const resultat = [];
                for (let c = b; c; c = c.parent) resultat.push({ nom: c.name,
                    visible: c.isVisible, alpha: c.alpha, notRenderable: c.notRenderable });
                return resultat;
            })(),
            visible: i?.isVisible ?? null,
            alpha: i?.alpha ?? null,
            largeurIcone: i?.widthInPixels ?? null,
            hauteurIcone: i?.heightInPixels ?? null,
            couleur: this.couleurIconeCourante,
            enfants: (b?.children ?? []).map(c => ({ nom: c.name, type: c.getClassName?.(), visible: c.isVisible, zIndex: c.zIndex })),
            candidatsMenu: (this.etatApplication.gui?.advancedTexture?.getDescendants?.() ?? [])
                .filter(c => /acces|access|ico|botgrid/i.test(c.name ?? ""))
                .map(c => ({ nom: c.name, parent: c.parent?.name, type: c.getClassName?.(), visible: c.isVisible })),
            controlesAccessibilite: (this.etatApplication.gui?.advancedTexture?.getDescendants?.() ?? [])
                .filter(c => /acces|access/i.test(c.name ?? "")).map(c => c.name)
        };
    }

    couleurIconeAccessibilite() {
        // Priorité au fond réel du bouton, car c'est ce qui est visible à l'écran
        // après l'application du thème. Cela rend l'icône dynamique même si le
        // TextBlock du bouton est masqué ou garde une ancienne couleur.
        const fondBouton = this.normaliserCouleurFondOpaque(this.bouton?.background);

        if (fondBouton) {
            return this.couleurTexteLisible(fondBouton);
        }

        // Fallback : même logique que les textes de l'interface via le thème actif.
        const theme = obtenirThemeInterface(
            this.etatApplication?.interface?.parametres?.theme
        );

        const couleurTheme = this.normaliserCouleurSvg(
            theme?.boutonTexte
                || theme?.textePrincipal
        );

        if (couleurTheme) {
            return couleurTheme;
        }

        // Dernier recours : couleur réellement appliquée à un éventuel TextBlock.
        const couleurTexte = this.normaliserCouleurSvg(this.texteBouton?.color);

        return couleurTexte || "#000000";
    }

    installerSynchronisationCouleurDynamique() {
        this.brancherSynchronisationCouleurSurBoutonsTheme();
        this.installerSurveillanceThemeIcone();
        this.planifierSynchronisationCouleurIcone();
    }

    brancherSynchronisationCouleurSurBoutonsTheme() {
        const noms = [
            "BlancBtn",
            "NoirBtn",
            "GrisBtn",
            "GrisFoncBtn",
            "MenuReintBtn",
            "RegReintBtn"
        ];

        noms.forEach((nom) => {
            const bouton = this.obtenir(nom);
            if (!bouton || bouton.metadata?.syncIconeAccessibiliteInstalle) return;

            bouton.metadata = {
                ...(bouton.metadata ?? {}),
                syncIconeAccessibiliteInstalle: true
            };

            const synchroniser = () => this.planifierSynchronisationCouleurIcone();
            bouton.onPointerClickObservable?.add?.(synchroniser);
            bouton.onPointerUpObservable?.add?.(synchroniser);
        });
    }

    installerSurveillanceThemeIcone() {
        const sceneGUI = this.etatApplication?.scenes?.sceneGUI;
        const observable = sceneGUI?.onBeforeRenderObservable;

        if (!observable || this._observateurThemeIcone) {
            return;
        }

        this._themeObserve = this.cleEtatCouleurIcone();

        this._observateurThemeIcone = observable.add(() => {
            this.synchroniserVisibiliteReinitialiser();
            // Surveillance volontairement légère : un contrôle toutes les 8 frames.
            this._compteurSurveillanceIcone = (this._compteurSurveillanceIcone + 1) % 8;
            if (this._compteurSurveillanceIcone !== 0) return;

            const cle = this.cleEtatCouleurIcone();
            const themeChange = cle !== this._themeObserve;
            this._themeObserve = cle;
            if (themeChange) {
                this.synchroniserInterrupteur();
                this.actualiserFondReinitialiser();
                this.synchroniserChoixPolice(false, true);
            }
            // Répare également une image retirée ou masquée après initialisation.
            this.mettreAJourCouleurIcone();
            this.synchroniserChoixPolice(true);
        });
    }

    cleEtatCouleurIcone() {
        const theme = this.etatApplication?.interface?.parametres?.theme ?? "";
        const fond = this.bouton?.background ?? "";
        const couleur = this.texteBouton?.color ?? "";
        return `${theme}|${fond}|${couleur}`;
    }

    creerDataUriIconeAccessibilite(couleur = "#000000") {
        return this.serviceIconesGUI.creerDataUriAccessibilite(
            this.normaliserCouleurSvg(couleur) || "#000000"
        );
    }

    normaliserCouleurFondOpaque(couleur) {
        if (typeof couleur !== "string") return null;

        const texte = couleur.trim();
        if (!texte.startsWith("#")) return null;

        // #RGBA : dernier caractère = alpha.
        if (texte.length === 5) {
            const alpha = parseInt(texte[4] + texte[4], 16);
            if (!Number.isFinite(alpha) || alpha <= 8) return null;
        }

        // #RRGGBBAA : deux derniers caractères = alpha.
        if (texte.length >= 9) {
            const alpha = parseInt(texte.slice(7, 9), 16);
            if (!Number.isFinite(alpha) || alpha <= 8) return null;
        }

        return this.normaliserCouleurHex(texte);
    }

    normaliserCouleurSvg(couleur) {
        const hex = this.normaliserCouleurHex(couleur);

        if (!hex) return null;

        // Évite d'utiliser une couleur totalement transparente pour le pictogramme.
        const texte = String(couleur).trim();
        if (texte.length >= 9 && texte.slice(7, 9).toLowerCase() === "00") {
            return null;
        }

        return hex;
    }

    normaliserCouleurHex(couleur) {
        if (typeof couleur !== "string") return null;

        const texte = couleur.trim();
        if (!texte.startsWith("#")) return null;

        if (texte.length === 4) {
            const r = texte[1];
            const g = texte[2];
            const b = texte[3];
            return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
        }

        if (texte.length >= 7) {
            return texte.slice(0, 7).toUpperCase();
        }

        return null;
    }

    couleurTexteLisible(couleurFond) {
        const fond = this.normaliserCouleurHex(couleurFond);
        if (!fond) return "#000000";

        const r = parseInt(fond.slice(1, 3), 16) / 255;
        const g = parseInt(fond.slice(3, 5), 16) / 255;
        const b = parseInt(fond.slice(5, 7), 16) / 255;

        const luminance = 0.2126 * this.lineariserCanalCouleur(r)
            + 0.7152 * this.lineariserCanalCouleur(g)
            + 0.0722 * this.lineariserCanalCouleur(b);

        return luminance > 0.55 ? "#111111" : "#FFFFFF";
    }

    lineariserCanalCouleur(valeur) {
        return valeur <= 0.03928
            ? valeur / 12.92
            : Math.pow((valeur + 0.055) / 1.055, 2.4);
    }

    supprimerIconesBoutonExistantes(controle, nomIcone) {
        if (!controle || !Array.isArray(controle.children)) return;

        [...controle.children].forEach((enfant) => {
            const estIcone = enfant?.name === nomIcone
                || enfant?.metadata?.icone === "accessibility"
                || enfant?.metadata?.icone === "accessibility_new";

            if (estIcone && enfant.parent?.removeControl) {
                enfant.parent.removeControl(enfant);
            }
        });
    }

    preparerTitreAccessibilite() {
        if (!this.titre) return;

        // Les services de texte peuvent déjà avoir mémorisé le libellé du JSON.
        const texteOriginal = String(this.titre.metadata?.texteOriginal
            ?? this.titre.metadata?.responsiveTexteOriginal
            ?? this.titre.text ?? "");

        this.titre.metadata = {
            ...(this.titre.metadata ?? {}),
            texteOriginal,
            responsiveTexteOriginal: texteOriginal,
            titreAccessibilite: true,
            roleAccessibilite: "titre",
            roleTexte: "titre",
            // Ce titre est long et se trouve dans un panneau assez étroit : il
            // doit rester prioritaire, mais il doit surtout rentrer dans le cadre.
            lignesMaxAutoFit: 1,
            facteurMinAutoFit: 0.45,
            tailleMinAutoFitPx: 14
        };
        this.titre.text = texteOriginal;
        this.titre.resizeToFit = false;
        this.titre.textWrapping = false;
        this.titre.clipContent = true;
        this.titre.lineSpacing = "0px";
        this.titre.characterSpacing = 0;
        this.titre._markAsDirty?.();
    }

    planifierAjustementTitreInitial() {
        if (!this.titre) return;
        this.planifierAjustementTitre();
    }

    planifierAjustementTitre() {
        if (!this.titre) return;
        this.etatApplication?.services?.texteResponsive?.planifierAjustement?.(40);
    }

    preparerCaseActivation() {
        if (!this.caseBtn) return;

        this.caseBtn.metadata = {
            ...(this.caseBtn.metadata ?? {}),
            boutonActivationAccessibilite: true
        };

        if (this.caseTxt) {
            this.caseTxt.metadata = {
                ...(this.caseTxt.metadata ?? {}),
                texteDynamique: true
            };
            this.caseTxt.isVisible = true;
            this.caseTxt.color = this.caseTxt.color || "#000000FF";
            this.caseTxt.fontWeight = "700";
        }
    }

    ouvrirPanneauDepuisBouton() {
        const maintenant = Date.now();

        // Évite un double appel quand click + pointerUp sont déclenchés ensemble.
        if (maintenant - this._dernierClicMs < 160) return;
        this._dernierClicMs = maintenant;

        this.ouvrirPanneau();
    }

    ouvrirPanneau() {
        if (!this.panneau) {
            console.warn("[Accessibilité] Panneau AccesRect introuvable.");
            return;
        }

        // Superposition : conserver le menu classique actuellement ouvert.

        this.panneau.isVisible = true;
        this.panneau.isEnabled = true;
        this.panneau.notRenderable = false;
        this.panneau.isHitTestVisible = true;
        this.panneau.isPointerBlocker = true;
        this.panneau.alpha = 1;
        this.panneau.zIndex = Math.max(Number(this.panneau.zIndex) || 0, 120);
        this.panneau._markAsDirty?.();
        this.etatApplication.gui?.advancedTexture?.markAsDirty?.();
        this.etatApplication.services?.texteResponsive?.planifierAjustement?.(80);
        this.planifierAjustementTitre();
        this.synchroniserNouveauxControles();
    }

    fermerPanneau() {
        if (!this.panneau) return;
        this.selectionPolice?.quitter();
        this.survolReinitialiser = false;
        this.actualiserFondReinitialiser();

        // Important : on masque le panneau Accessibilité sans mettre durablement
        // l'interface en état désactivé. Les autres contrôleurs Babylon GUI
        // réutilisent les mêmes boutons/panneaux après fermeture.
        this.panneau.isVisible = false;
        this.panneau.alpha = 1;
        this.panneau.isPointerBlocker = true;
        this.panneau.isHitTestVisible = true;
        this.panneau._markAsDirty?.();
        this.etatApplication.gui?.advancedTexture?.markAsDirty?.();
    }

    fermerPanneauxSecondairesSaufAccessibilite() {
        const noms = [
            "PoliRect",
            "MenuRect",
            "ContoRect",
            "TextuRect",
            "LumRect",
            "ModelRect"
        ];

        noms.forEach((nom) => {
            const panneau = this.obtenir(nom);
            if (!panneau || panneau === this.panneau) return;

            // On ferme seulement visuellement. On ne désactive pas les contrôles,
            // sinon certains boutons de menu restent muets après avoir ouvert
            // puis fermé la fenêtre d'accessibilité.
            panneau.isVisible = false;
            panneau.alpha = 1;
            panneau.isPointerBlocker = true;
            panneau.isHitTestVisible = true;
            panneau._markAsDirty?.();
        });
    }

    mettreAJourCase(actif) {
        const bouton = this.caseBtn;
        const fond = actif
            ? this.couleurFondCheckboxActive()
            : this.couleurFondCheckboxInactive();
        const couleurTexte = this.couleurTexteLisible(fond);
        const theme = this.obtenirThemeActif();

        if (bouton) {
            bouton.metadata = {
                ...(bouton.metadata ?? {}),
                accessibiliteActif: Boolean(actif),
                checkboxActif: Boolean(actif),
                estOptionActive: Boolean(actif)
            };

            bouton.background = fond;
            bouton.color = actif
                ? fond
                : (theme?.boutonBordure || bouton.metadata?.colorOriginal || "#000000FF");
            bouton.thickness = actif
                ? Math.max(Number(bouton.metadata?.thicknessOriginal ?? bouton.thickness ?? 1), 2)
                : Math.max(Number(bouton.metadata?.thicknessOriginal ?? bouton.thickness ?? 1), 1);
            bouton._markAsDirty?.();
        }

        if (this.caseTxt) {
            this.caseTxt.metadata = {
                ...(this.caseTxt.metadata ?? {}),
                texteDynamique: true,
                nePasAutoFit: true,
                fontSizeOriginal: "30px"
            };

            this.caseTxt.text = actif ? "✓" : "";
            this.caseTxt.color = couleurTexte;
            this.caseTxt.fontWeight = "700";
            this.caseTxt.fontSize = "30px";
            this.caseTxt.textHorizontalAlignment = BABYLON.GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
            this.caseTxt.textVerticalAlignment = BABYLON.GUI.Control.VERTICAL_ALIGNMENT_CENTER;
            this.caseTxt._markAsDirty?.();
        }

        this.etatApplication.gui?.advancedTexture?.markAsDirty?.();
    }

    obtenirThemeActif() {
        const themeActif = this.etatApplication.interface?.parametres?.theme;
        return obtenirThemeInterface(themeActif);
    }

    couleurFondCheckboxInactive() {
        const themeActif = String(this.etatApplication.interface?.parametres?.theme ?? "").toLowerCase();
        const theme = this.obtenirThemeActif();

        if (themeActif === "noir") {
            return "#000000FF";
        }

        if (themeActif === "gris-fonce" || themeActif.includes("fonce")) {
            return "#1A1A1AFF";
        }

        return this.normaliserCouleurOpaque(theme?.boutonFond) || "#FFFFFFFF";
    }

    couleurFondCheckboxActive() {
        const themeActif = String(this.etatApplication.interface?.parametres?.theme ?? "").toLowerCase();

        if (themeActif === "noir" || themeActif === "gris-fonce" || themeActif.includes("fonce")) {
            return "#FFFFFFFF";
        }

        return "#111111FF";
    }

    normaliserCouleurOpaque(couleur) {
        const hex = this.normaliserCouleurHex(couleur);
        return hex ? `${hex}FF` : null;
    }

    synchroniserEtatVisuel() {
        this.synchroniserNouveauxControles();
        this.mettreAJourCase(this.etatApplication.accessibilite?.actif === true);
        this.mettreAJourCouleurIcone?.({ forcer: true });
        this.planifierAjustementTitreInitial();
    }

    forcerRafraichissementTexteApresToggle() {
        const serviceTexte = this.etatApplication?.services?.texteGUI;
        const serviceResponsive = this.etatApplication?.services?.texteResponsive;

        serviceTexte?.appliquerParametresTexte?.(this.etatApplication);
        serviceResponsive?.planifierAjustement?.(40);

        this.etatApplication.gui?.advancedTexture?.markAsDirty?.();
    }

    trouverPremierTextBlock(controle) {
        if (!controle) return null;
        if (controle instanceof BABYLON.GUI.TextBlock) return controle;
        if (controle.textBlock) return controle.textBlock;

        if (Array.isArray(controle.children)) {
            for (const enfant of controle.children) {
                const resultat = this.trouverPremierTextBlock(enfant);
                if (resultat) return resultat;
            }
        }

        return null;
    }

    trouverEnfantParNom(controle, nom) {
        if (!controle || !nom) return null;
        if (controle.name === nom) return controle;

        if (Array.isArray(controle.children)) {
            for (const enfant of controle.children) {
                const resultat = this.trouverEnfantParNom(enfant, nom);
                if (resultat) return resultat;
            }
        }

        return null;
    }

    obtenir(nom) {
        if (!nom) return null;

        const controles = this.etatApplication.gui?.controles ?? {};
        if (controles[nom]) return controles[nom];

        const controle = this.etatApplication.gui?.advancedTexture?.getControlByName?.(nom) ?? null;
        if (controle) {
            controles[nom] = controle;
        }

        return controle;
    }
}
