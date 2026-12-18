/** Ordre de présentation : pipe, cruche décorée, puis pot orange.
 * Les trois modèles occupent leurs emplacements disponibles ; les autres
 * modèles (y compris les nouveaux) gardent leur position et la liste métier
 * n'est jamais modifiée. Le classement reste stable à chaque réaffichage. */
export function ordonnerModelesCatalogue(modeles) {
    const ordre = [...modeles];
    const priorites = new Map([["pipe", 0], ["cruche", 1], ["pot", 2]]);
    const positions = [];
    const concernes = [];
    ordre.forEach((modele, index) => {
        if (priorites.has(modele.id)) {
            positions.push(index);
            concernes.push(modele);
        }
    });
    concernes.sort((a, b) => priorites.get(a.id) - priorites.get(b.id));
    positions.forEach((position, index) => { ordre[position] = concernes[index]; });
    return ordre;
}

/**
 * Projection du catalogue métier dans la grille Babylon GUI.
 * Le modèle graphique appartient au JSON ; aucun OBJ n'est chargé ici.
 */
export class ServiceCatalogueVignettesGUI {
    constructor({ texture, grille, menu, bouton, fleche, controlesMasques, obtenirCatalogue, serviceIcones, selectionnerModele, obtenirIdActif }) {
        this.texture = texture;
        this.grille = grille;
        this.menu = menu;
        this.bouton = bouton;
        this.fleche = fleche;
        this.serviceIcones = serviceIcones;
        this.controlesMasques = controlesMasques.filter(Boolean);
        this.obtenirCatalogue = obtenirCatalogue;
        this.selectionnerModele = selectionnerModele;
        this.obtenirIdActif = obtenirIdActif;
        this.selectionEnCours = false;
        this.idAffiche = undefined;
        this.visibilites = null;
        this.ouvert = false;
        this.scroll = texture.getControlByName("ImpoCatalogueScroll");
        if (!this.scroll) throw new Error("ScrollViewer du catalogue introuvable.");
        this.template = grille.children.find(c => c.name === "ImpoCarte0");
        if (!this.template) throw new Error("Template de vignette introuvable.");
        this.hauteurRangee = 208;
        this.cartes = [];
        this.signature = null;
        grille.removeControl(this.template);
        this.configurerDefilement();
        // Le menu peut changer de largeur avec la résolution et l'accessibilité.
        this.observateurDisposition = this.scroll.onAfterDrawObservable.add(() => {
            this.ajusterLargeur();
            // La sélection provient du contrôleur, jamais du dernier clic.
            if (!this.selectionEnCours) this.marquerActif(this.obtenirIdActif());
        });
        this.observateurBouton = this.bouton.onPointerClickObservable.add(() => {
            if (this.ouvert) this.fermer();
            else this.ouvrir();
        });
        this.scroll.isVisible = false;
        this.serviceIcones.mettreAJourFleche(this.fleche, false);
    }

    /** Babylon décide seul si la barre verticale est nécessaire. */
    configurerDefilement() {
        this.scroll.forceHorizontalBar = false;
        this.scroll.forceVerticalBar = false;
        this.ajusterLargeur();
    }

    /** La largeur utile est celle du bouton. La barre occupe la marge extérieure,
     * jamais une colonne. Les mesures sont converties en pixels GUI adaptatifs.
     * La hauteur des lignes suit le côté des cartes, y compris au zoom.
     */
    ajusterLargeur() {
        if (!this.ouvert) return;
        const scroll = this.scroll;
        const ratio = Number(this.texture.idealRatio) || 1;
        const bouton = this.bouton._currentMeasure;
        const parent = this.menu._measureForChildren ?? this.menu._currentMeasure;
        if (!(bouton?.width > 0 && bouton.height > 0 && parent?.width > 0)) return;
        if (scroll.color !== "#00000000") scroll.color = "#00000000";
        if (scroll.thickness !== 0) scroll.thickness = 0;
        // Réserver la barre même avant son apparition : le changement de
        // visibilité du ScrollViewer ne doit jamais provoquer un débordement X.
        const largeurBouton = Math.floor(bouton.width / ratio);
        const origine = Math.max(0, (bouton.left - parent.left) / ratio - 2);
        const disponible = Math.floor(parent.width / ratio - origine);
        const margeDroite = (parent.left + parent.width - bouton.left - bouton.width) / ratio;
        const barre = Math.max(1, Math.min(10, Math.floor(margeDroite - 1)));
        const largeurScroll = Math.max(1, Math.min(disponible, largeurBouton + barre));
        // Deux pixels physiques de sécurité absorbent les arrondis Babylon.
        const securite = Math.max(2, Math.ceil(2 / ratio));
        const largeur = Math.max(2, largeurScroll - barre - securite);
        const ecart = Math.min(10, Math.max(0, largeur - 2));
        const cote = Math.max(1, Math.floor((largeur - ecart) / 2));
        const hauteurRangee = cote + 12;
        let modifie = false;
        const fixer = (controle, propriete, valeur) => {
            const dimension = `${Math.round(valeur * 100) / 100}px`;
            if (controle[propriete] !== dimension) {
                controle[propriete] = dimension;
                modifie = true;
            }
        };
        if (scroll.barSize !== barre) { scroll.barSize = barre; modifie = true; }
        fixer(scroll, "left", origine);
        fixer(scroll, "top", (bouton.top + bouton.height - parent.top) / ratio + 12);
        fixer(scroll, "width", largeurScroll);
        fixer(this.grille, "width", largeur);
        this.hauteurRangee = hauteurRangee;
        for (let i = 0; i < this.grille.rowCount; i++) {
            const definition = this.grille.getRowDefinition(i);
            if (!definition.isPixel || Math.abs(definition.value - hauteurRangee) > .01) {
                this.grille.setRowDefinition(i, hauteurRangee, true);
                modifie = true;
            }
        }
        fixer(this.grille, "height", this.grille.rowCount * hauteurRangee);
        this.cartes.forEach(({ carte }, index) => {
            fixer(carte, "width", cote);
            fixer(carte, "height", cote);
            const alignement = index % 2 === 0 ? 0 : 1;
            if (carte.horizontalAlignment !== alignement) {
                carte.horizontalAlignment = alignement;
                modifie = true;
            }
        });
        if (modifie) {
            scroll.resetWindow();
            this.texture.markAsDirty();
        }
    }

    /** Une seule source de visibilité pour le bouton et les commandes de test. */
    ouvrir() {
        const { modeles, idActif } = this.obtenirCatalogue();
        if (!this.ouvert) {
            this.visibilites = this.controlesMasques.map(c => [c, c.isVisible]);
            this.controlesMasques.forEach(c => { c.isVisible = false; });
            this.ouvert = true;
        }
        this.scroll.isVisible = true;
        this.serviceIcones.mettreAJourFleche(this.fleche, true);
        return this.afficher(modeles, idActif);
    }

    fermer() {
        if (!this.ouvert) return;
        this.scroll.isVisible = false;
        this.visibilites?.forEach(([c, visible]) => { c.isVisible = visible; });
        this.visibilites = null;
        this.ouvert = false;
        this.serviceIcones.mettreAJourFleche(this.fleche, false);
        this.texture.markAsDirty();
    }

    /** Une reconstruction n'est nécessaire que si le catalogue a changé. */
    afficher(modeles, idActif) {
        modeles = ordonnerModelesCatalogue(modeles);
        const signature = JSON.stringify(modeles.map(m => [m.id, m.nom, m.cheminVignette]));
        if (signature !== this.signature) {
            for (const { carte } of this.cartes) {
                this.grille.removeControl(carte);
                carte.dispose();
            }
            this.cartes = [];
            const rangees = Math.max(1, Math.ceil(modeles.length / 2));
            while (this.grille.rowCount > rangees) this.grille.removeRowDefinition(this.grille.rowCount - 1);
            while (this.grille.rowCount < rangees) this.grille.addRowDefinition(this.hauteurRangee, true);
            this.grille.height = `${rangees * this.hauteurRangee}px`;
            modeles.forEach((modele, index) => this.creerCarte(modele, index));
            this.signature = signature;
        }
        this.ajusterLargeur();
        this.idAffiche = undefined;
        this.marquerActif(idActif);
        this.texture.markAsDirty();
        return this.cartes.length;
    }

    creerCarte(modele, index) {
        const carte = this.template.clone(this.texture);
        const enfants = carte.children;
        const image = enfants.find(c => c.name === "ImpoCarte0Image");
        const texte = enfants.find(c => c.name === "ImpoCarte0Txt");
        const selection = enfants.find(c => c.name === "ImpoCarte0Selection");
        const coche = selection.children.find(c => c.name === "ImpoCarte0SelectionTxt");
        const renommer = controle => {
            controle.name = controle.name.replace(/^ImpoCarte0/, `ImpoCarteDynamique${index}`);
            controle.metadata = { ...controle.metadata };
            for (const enfant of controle.children ?? []) renommer(enfant);
        };
        renommer(carte);
        carte.metadata = { ...carte.metadata, carteReference: false, catalogueObjetId: modele.id, nomObjet: modele.nom };
        carte.isVisible = true;
        carte.isPointerBlocker = true;
        texte.text = modele.nom;
        texte.isVisible = false;
        image.isHitTestVisible = false;
        selection.isHitTestVisible = false;
        // Le cercle reste visible et la coche seule traduit l'état actif.
        selection.isVisible = true;
        selection.color = carte.color;
        selection.background = carte.background;
        coche.color = carte.color;
        coche.isVisible = false;
        coche.isHitTestVisible = false;
        // Le symbole reste visible si l'image ne se charge pas. Pas de HEAD ni de fetch préalable.
        const secours = new BABYLON.GUI.TextBlock(`${carte.name}Secours`, "?");
        secours.fontSize = "45px";
        secours.color = carte.color;
        secours.isHitTestVisible = false;
        carte.addControl(secours);
        image.onImageLoadedObservable.addOnce(() => { secours.isVisible = false; });
        if (modele.cheminVignette) image.source = modele.cheminVignette;
        this.grille.addControl(carte, Math.floor(index / 2), index % 2);
        this.cartes.push({ carte, selection, coche, modele });
        carte.onPointerClickObservable.add(() => this.selectionner(modele.id));
    }

    /** Les clics supplémentaires sont ignorés jusqu’à la fin du chargement. */
    async selectionner(idModele) {
        if (this.selectionEnCours || !this.ouvert) return;
        this.selectionEnCours = true;
        try { await this.selectionnerModele(idModele); }
        catch (erreur) { console.error("[Catalogue] Chargement impossible.", erreur); }
        finally {
            this.selectionEnCours = false;
            this.marquerActif(this.obtenirIdActif());
            this.texture.markAsDirty();
        }
    }

    marquerActif(idActif) {
        if (this.idAffiche === idActif) return;
        this.idAffiche = idActif;
        for (const { carte, selection, coche, modele } of this.cartes) {
            const actif = modele.id === idActif;
            carte.thickness = actif ? 3 : 1;
            selection.isVisible = true;
            coche.isVisible = actif;
        }
    }
}
