export class ChangerGrandCurseurUC {
    constructor(etatApplication) { this.etatApplication = etatApplication; }
    executer(actif) {
        if (typeof actif !== "boolean") throw new Error("Grand curseur invalide.");
        const interfaceUtilisateur = this.etatApplication.interface;
        return interfaceUtilisateur.parametres = interfaceUtilisateur.parametres.copierAvec({ grandCurseur: actif });
    }
}
