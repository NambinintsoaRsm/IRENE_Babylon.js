import { chemins } from "../../Configuration/chemins.js";
import { ServiceDetectionModeles3D } from "../../Infrastructure/modele3d/ServiceDetectionModeles3D.js";
import { ServiceRenduVignettes, configurationVignettes } from "./ServiceRenduVignettes.js";

/** Convention : une vignette par modèle, dans le dossier contenant son OBJ. */
export function destinationVignette(chemin) {
    return chemin.slice(0, chemin.lastIndexOf("/") + 1) + "vignette.webp";
}

const $ = id => document.getElementById(id);
const elements = Object.fromEntries([
    "apercu", "detecter", "modele", "previsualiser", "azimut", "elevation",
    "valeurAzimut", "valeurElevation", "zoom", "valeurZoom", "eclairage", "valeurEclairage", "reinitialiser", "generer", "genererToutes", "etat", "resultats"
].map(id => [id, $(id)]));
const detection = new ServiceDetectionModeles3D({ dossierModeles: chemins.modeles.dossier });
const vues = new Map();
const resultats = new Map();
let modeles = [];
let modeleCharge = null;
let occupe = false;
let rendu;

const vueDefaut = () => ({ azimut: configurationVignettes.azimut, elevation: configurationVignettes.elevation,
    zoom: configurationVignettes.zoom, eclairage: configurationVignettes.eclairage });
const vuePour = modele => ({ ...vueDefaut(), ...vues.get(modele.chemin) });
const selection = () => modeles[Number(elements.modele.value)];
const informer = message => { elements.etat.textContent = message; };
const messageErreur = erreur => erreur?.message ?? String(erreur);

function actualiserCommandes() {
    const disponible = Boolean(rendu && modeles.length);
    const apercuActif = disponible && modeleCharge === selection();
    elements.detecter.disabled = occupe || !rendu;
    for (const id of ["modele", "previsualiser", "generer", "genererToutes"]) {
        elements[id].disabled = occupe || !disponible;
    }
    for (const id of ["azimut", "elevation", "zoom", "eclairage", "reinitialiser"]) {
        elements[id].disabled = occupe || !apercuActif;
    }
}

/** Sérialise les actions pour ne jamais charger plusieurs modèles simultanément. */
async function executer(action) {
    if (occupe || !rendu) return;
    occupe = true;
    actualiserCommandes();
    try { await action(); }
    catch (erreur) { informer(`Erreur : ${messageErreur(erreur)}`); console.error(erreur); }
    finally { occupe = false; actualiserCommandes(); }
}

function synchroniserVue(modele) {
    const vue = vuePour(modele);
    elements.azimut.value = vue.azimut;
    elements.elevation.value = vue.elevation;
    elements.valeurAzimut.textContent = `${vue.azimut}°`;
    elements.valeurElevation.textContent = `${vue.elevation}°`;
    elements.zoom.value = vue.zoom;
    elements.eclairage.value = vue.eclairage;
    elements.valeurZoom.textContent = `${vue.zoom} %`;
    elements.valeurEclairage.textContent = `${vue.eclairage} %`;
}

async function afficherModele(modele) {
    if (!modele) throw new Error("Aucun modèle sélectionné.");
    if (modeleCharge !== modele) {
        modeleCharge = null;
        informer(`Chargement de ${modele.nom}…`);
        await rendu.charger(modele);
        modeleCharge = modele;
    }
    rendu.afficher(vuePour(modele));
}

async function detecterModeles() {
    modeleCharge = null;
    rendu.libererScene();
    informer("Détection des modèles…");
    modeles = [];
    elements.modele.replaceChildren();
    const detectes = await detection.detecterModeles();
    // Le générateur n'utilise pas les deux entrées fictives du catalogue de secours.
    const cheminsVus = new Set();
    const destinations = new Set();
    const conflits = [];
    for (const modele of detectes) {
        if (cheminsVus.has(modele.chemin)) continue;
        cheminsVus.add(modele.chemin);
        const destination = destinationVignette(modele.chemin);
        if (destinations.has(destination)) conflits.push(destination);
        destinations.add(destination);
        modeles.push(modele);
    }
    if (conflits.length) {
        modeles = [];
        throw new Error(`Plusieurs OBJ partagent le même emplacement de vignette : ${conflits.join(", ")}. Corriger le manifeste avant la génération.`);
    }
    modeles.forEach((modele, index) => elements.modele.add(new Option(modele.nom, String(index))));
    if (!modeles.length) {
        informer("Aucun OBJ détecté. Vérifier assets/modeles/, le manifeste, l’API PHP ou l’index HTTP du dossier.");
        return;
    }
    synchroniserVue(selection());
    informer(`${modeles.length} objet(s) détecté(s). Sélectionner un objet ou générer toutes les vignettes.`);
}

function ajouterResultat(modele, blob) {
    const ancien = resultats.get(modele.chemin);
    if (ancien) { URL.revokeObjectURL(ancien.url); ancien.ligne.remove(); }
    const url = URL.createObjectURL(blob);
    const ligne = document.createElement("li");
    const image = document.createElement("img");
    image.src = url;
    image.alt = `Vignette de ${modele.nom}`;
    const details = document.createElement("div");
    const lien = document.createElement("a");
    lien.href = url;
    // Nom distinct lors du téléchargement pour éviter les écrasements.
    const prefixe = modele.id.replace(/[^\p{L}\p{N}_-]/gu, "-") || "modele";
    lien.download = `${prefixe}-vignette.webp`;
    lien.textContent = `Télécharger ${modele.nom} (${(blob.size / 1024).toFixed(1)} Kio)`;
    const destination = document.createElement("small");
    destination.textContent = `Destination : ${destinationVignette(modele.chemin)}`;
    details.append(lien, destination);
    ligne.append(image, details);
    elements.resultats.append(ligne);
    resultats.set(modele.chemin, { url, ligne });
}

async function genererModele(modele) {
    await afficherModele(modele);
    const blob = await rendu.capturer(vuePour(modele));
    ajouterResultat(modele, blob);
}

elements.detecter.addEventListener("click", () => executer(detecterModeles));
elements.modele.addEventListener("change", () => {
    synchroniserVue(selection());
    actualiserCommandes();
    informer(`Objet sélectionné : ${selection().nom}. Cliquer sur Afficher l’objet pour modifier sa vue.`);
});
elements.previsualiser.addEventListener("click", () => executer(async () => {
    await afficherModele(selection());
    informer(`Aperçu de ${selection().nom} prêt.`);
}));
function modifierVue() {
    if (occupe || modeleCharge !== selection() || !modeleCharge) return;
    // Réglages propres à chaque objet, réutilisés pour la capture individuelle ou groupée.
    vues.set(modeleCharge.chemin, { azimut: Number(elements.azimut.value), elevation: Number(elements.elevation.value),
        zoom: Number(elements.zoom.value), eclairage: Number(elements.eclairage.value) });
    synchroniserVue(modeleCharge);
    rendu.afficher(vuePour(modeleCharge));
    informer("Vue ajustée. Générer la vignette pour enregistrer ce cadrage.");
}
elements.azimut.addEventListener("input", modifierVue);
elements.elevation.addEventListener("input", modifierVue);
elements.zoom.addEventListener("input", modifierVue);
elements.eclairage.addEventListener("input", modifierVue);
elements.reinitialiser.addEventListener("click", () => {
    if (!modeleCharge || occupe) return;
    vues.delete(modeleCharge.chemin);
    synchroniserVue(modeleCharge);
    modifierVue();
});
elements.generer.addEventListener("click", () => executer(async () => {
    await genererModele(selection());
    informer(`Vignette de ${selection().nom} générée.`);
}));
elements.genererToutes.addEventListener("click", () => executer(async () => {
    const erreurs = [];
    let succes = 0;
    for (const [index, modele] of modeles.entries()) {
        elements.modele.value = String(index);
        synchroniserVue(modele);
        try {
            informer(`Génération ${index + 1}/${modeles.length} : ${modele.nom}`);
            await genererModele(modele);
            succes++;
        } catch (erreur) {
            erreurs.push(`${modele.nom} : ${messageErreur(erreur)}`);
            console.error(erreur);
        } finally {
            rendu.libererScene();
            modeleCharge = null;
        }
    }
    informer(`${succes}/${modeles.length} vignette(s) générée(s).${erreurs.length ? ` Échecs : ${erreurs.join(" ; ")}` : " Téléchargements disponibles ci-dessous."}`);
}));

try {
    rendu = new ServiceRenduVignettes(elements.apercu);
    await executer(detecterModeles);
} catch (erreur) {
    informer(`Initialisation impossible : ${messageErreur(erreur)}`);
    actualiserCommandes();
}
// Les URL de téléchargement et ressources GPU ne sont conservées que pour cette page.
window.addEventListener("pagehide", evenement => {
    if (evenement.persisted) return;
    for (const { url } of resultats.values()) URL.revokeObjectURL(url);
    rendu?.dispose();
});
