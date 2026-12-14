/** Active une règle CSS sans écraser les styles natifs pilotés par Babylon ou la loupe. */
export class ServiceCurseurGUI {
    constructor(canvas) { this.canvas = canvas; }
    synchroniser(actif) {
        if (!this.canvas) return;
        const attribut = "data-grand-curseur";
        if (actif === true) {
            if (!this.canvas.hasAttribute(attribut)) this.canvas.setAttribute(attribut, "true");
        } else if (this.canvas.hasAttribute(attribut)) this.canvas.removeAttribute(attribut);
    }
    detruire() { this.synchroniser(false); }
}
