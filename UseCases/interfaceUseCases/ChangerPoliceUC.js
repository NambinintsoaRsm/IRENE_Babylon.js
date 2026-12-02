

export class ChangerPoliceUC {
    constructor(etatApplication, policesAutorisees) {
        this.policesAutorisees = policesAutorisees;
        this.etatApplication = etatApplication;
    }

    executer(police) {
        if (typeof police !== "string" || !this.policesAutorisees.includes(police)) {
            throw new Error("La police demandée est invalide.");
        }

        const parametresActuels = this.etatApplication.interface.parametres;

        const nouveauxParametres = parametresActuels.copierAvec({
            police: police
        });

        this.etatApplication.interface.parametres = nouveauxParametres;

        return nouveauxParametres;
    }
}