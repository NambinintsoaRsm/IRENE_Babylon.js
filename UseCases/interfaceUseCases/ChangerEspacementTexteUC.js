export class ChangerEspacementTexteUC {
    constructor(etatApplication) { this.etatApplication = etatApplication; }
    executer(actif) {
        if (typeof actif !== "boolean") throw new Error("Espacement du texte invalide.");
        const interfaceUtilisateur = this.etatApplication.interface;
        return interfaceUtilisateur.parametres = interfaceUtilisateur.parametres.copierAvec({ espacementTexte: actif });
    }
}
