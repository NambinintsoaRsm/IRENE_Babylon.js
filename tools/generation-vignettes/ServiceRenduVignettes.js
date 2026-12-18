import { ChargeurModeleBabylon } from "../../Infrastructure/babylon/ChargeurModeleBabylon.js";
import { ServiceOrientationModeleBabylon } from "../../Infrastructure/babylon/ServiceOrientationModeleBabylon.js";
import { ServiceNormalisationModeleBabylon } from "../../Infrastructure/babylon/ServiceNormalisationModeleBabylon.js";
import { calculerBornesMeshes } from "../../Util/BabylonUtils.js";

export const configurationVignettes = Object.freeze({
    resolution: 512,
    qualiteWebP: 0.85,
    marge: 0.10,
    azimut: -45,
    elevation: 30,
    zoom: 100,
    zoomMin: 50,
    zoomMax: 200,
    eclairage: 100,
    eclairageMin: 0,
    eclairageMax: 200,
    intensiteAmbiance: 0.85,
    intensitePrincipale: 0.55
});

/** Valeurs absolues par rapport au cadrage et à l'éclairage de référence.
 * Les mises à jour successives ne cumulent ni zoom ni intensité. */
export function calculerReglagesVignette(demiCadre, {zoom = configurationVignettes.zoom, eclairage = configurationVignettes.eclairage} = {}) {
    const borner = (v, min, max, defaut) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut;
    const facteurZoom = borner(zoom, configurationVignettes.zoomMin, configurationVignettes.zoomMax, configurationVignettes.zoom) / 100;
    const facteurLumiere = borner(eclairage, configurationVignettes.eclairageMin, configurationVignettes.eclairageMax, configurationVignettes.eclairage) / 100;
    return {demiCadre: demiCadre / facteurZoom,
        ambiance: configurationVignettes.intensiteAmbiance * facteurLumiere,
        principale: configurationVignettes.intensitePrincipale * facteurLumiere};
}

/**
 * Adaptateur Babylon dédié aux rendus hors production.
 * Chaque modèle dispose d'une scène isolée, détruite avant le chargement suivant.
 * Les matériaux et textures importés ne sont pas remplacés.
 */
export class ServiceRenduVignettes {
    constructor(canvas, {
        chargeur = new ChargeurModeleBabylon(),
        orientation = new ServiceOrientationModeleBabylon({ debugOrientation: false }),
        normalisation = new ServiceNormalisationModeleBabylon()
    } = {}) {
        this.canvas = canvas;
        this.chargeur = chargeur;
        this.orientation = orientation;
        this.normalisation = normalisation;
        this.moteur = new BABYLON.Engine(canvas, true, {
            preserveDrawingBuffer: true,
            alpha: true,
            premultipliedAlpha: false
        }, false);
        this.moteur.setHardwareScalingLevel(1);
        this.moteur.setSize(configurationVignettes.resolution, configurationVignettes.resolution);
        this.scene = null;
        this.camera = null;
    }

    async charger(modele) {
        this.libererScene();
        const scene = new BABYLON.Scene(this.moteur);
        this.scene = scene;
        scene.clearColor = new BABYLON.Color4(0, 0, 0, 0);
        try {
            const { meshesImportes } = await this.chargeur.charger(scene, modele);
            this.orientation.corrigerOrientation(meshesImportes);
            this.normalisation.normaliser(meshesImportes);
            const bornes = calculerBornesMeshes(meshesImportes);
            if (!bornes || !Number.isFinite(bornes.rayon) || bornes.rayon <= 0) {
                throw new Error("Le modèle ne possède pas de géométrie exploitable.");
            }
            // La sphère englobante garantit un cadrage complet à tous les angles.
            const demiCadre = bornes.rayon / (1 - 2 * configurationVignettes.marge);
            const camera = new BABYLON.ArcRotateCamera("cameraVignette", 0, Math.PI / 3,
                bornes.rayon * 3, bornes.centre, scene);
            this.demiCadreReference = demiCadre;
            camera.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA;
            camera.orthoLeft = camera.orthoBottom = -demiCadre;
            camera.orthoRight = camera.orthoTop = demiCadre;
            camera.minZ = bornes.rayon * 0.01;
            camera.maxZ = bornes.rayon * 10;
            scene.activeCamera = camera;
            this.camera = camera;

            const ambiance = new BABYLON.HemisphericLight("ambiance", new BABYLON.Vector3(0, 1, 0), scene);
            ambiance.intensity = configurationVignettes.intensiteAmbiance;
            this.ambiance = ambiance;
            ambiance.groundColor = new BABYLON.Color3(0.35, 0.35, 0.35);
            const principale = new BABYLON.DirectionalLight("principale", new BABYLON.Vector3(-1, -2, 1), scene);
            principale.intensity = configurationVignettes.intensitePrincipale;
            this.principale = principale;
            await scene.whenReadyAsync();
        } catch (erreur) {
            this.libererScene();
            throw erreur;
        }
    }

    afficher({ azimut, elevation, zoom, eclairage }) {
        if (!this.scene || !this.camera) throw new Error("Aucun objet chargé.");
        this.camera.alpha = azimut * Math.PI / 180;
        this.camera.beta = (90 - elevation) * Math.PI / 180;
        const reglages = calculerReglagesVignette(this.demiCadreReference, {zoom, eclairage});
        this.camera.orthoLeft = this.camera.orthoBottom = -reglages.demiCadre;
        this.camera.orthoRight = this.camera.orthoTop = reglages.demiCadre;
        this.ambiance.intensity = reglages.ambiance;
        this.principale.intensity = reglages.principale;
        this.scene.render();
    }

    async capturer(vue) {
        this.afficher(vue);
        const blob = await new Promise((resolve, reject) => {
            this.canvas.toBlob(image => {
                if (!image || image.type !== "image/webp") {
                    reject(new Error("Ce navigateur ne permet pas l’export WebP. Essayer Firefox ou Chrome à jour."));
                } else resolve(image);
            }, "image/webp", configurationVignettes.qualiteWebP);
        });
        return blob;
    }

    libererScene() {
        this.scene?.dispose();
        this.scene = null;
        this.camera = null;
        this.ambiance = this.principale = null;
        this.demiCadreReference = null;
        this.moteur.clear(new BABYLON.Color4(0, 0, 0, 0), true, true, true);
    }

    dispose() {
        this.libererScene();
        this.moteur.dispose();
    }
}
