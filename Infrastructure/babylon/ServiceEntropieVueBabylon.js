/**
 * @file Moteur générique de parcours de points de vue autour d'un modèle.
 *
 * Rôle : fournir la mécanique commune de génération de vues sphériques, rendu,
 * lecture des pixels, gestion de caméra d'analyse et sélection du meilleur score.
 *
 * Utilisation : la fonction Entropie n'est pas exposée dans l'interface V1, mais
 * ServiceSaillanceVueBabylon hérite de cette classe pour réutiliser ce pipeline.
 * Ce fichier ne doit donc pas être supprimé tant que Saillance en dépend.
 */
import { constantesEntropie } from "../../Configuration/constantesEntropie.js";

/**
 * Service de recherche de vue par entropie visuelle.
 *
 * Principe :
 * - placer la caméra sur une sphère virtuelle autour de l'objet ;
 * - parcourir plusieurs angles horizontaux alpha et verticaux beta ;
 * - rendre chaque vue avec les réglages visuels actuellement actifs ;
 * - lire les pixels du rendu 3D ;
 * - calculer l'entropie de luminance ;
 * - exporter toutes les vues analysées en CSV ;
 * - replacer la caméra sur la vue qui obtient le meilleur score.
 */
export class ServiceEntropieVueBabylon {
    async choisirVue(scene, camera, meshes, options = {}) {
        return this.placerCameraSurVueEntropieMaximale({
            scene,
            camera,
            meshes,
            ...options
        });
    }

    async placerCameraSurVueEntropieMaximale({
        scene,
        camera,
        meshes,
        conserverRayonCourant = false,
        texteResultat = null,
        modeObjetBase = false,
        exporterCsv = constantesEntropie.exportCsv.actif,
        nomFichierCsv = constantesEntropie.exportCsv.nomFichier,
        configuration = constantesEntropie,
        masquerParcoursAnalyse = false,
        estAnalyseValide = null,
        diagnosticVue = null,
        mesures = null
    } = {}) {
        if (!scene || !camera) {
            throw new Error("Scène ou caméra introuvable pour choisir la vue par entropie.");
        }

        const analyseToujoursValide = () => {
            return typeof estAnalyseValide !== "function" || estAnalyseValide() !== false;
        };

        if (!analyseToujoursValide()) {
            return null;
        }

        const meshesValides = this.filtrerMeshesAnalysables(meshes);

        if (meshesValides.length === 0) {
            console.warn("Aucun mesh valide pour le calcul de vue par entropie.");
            return null;
        }

        const cameraAffichage = camera;
        const contexteCameraAnalyse = this.preparerCameraAnalyse({
            scene,
            camera: cameraAffichage,
            meshes: meshesValides,
            masquerParcoursAnalyse,
            configuration
        });
        const cameraAnalyse = contexteCameraAnalyse.cameraAnalyse;

        const etatCameraInitial = this.capturerEtatCamera(cameraAffichage);
        let etatRenduInitial = null;

        if (!analyseToujoursValide()) {
            this.restaurerCameraAnalyse(contexteCameraAnalyse);
            return null;
        }

        const infosModele = this.calculerInfosModele(meshesValides);
        const vues = this.genererVuesSpheriques(configuration.parcoursSpherique);
        mesures?.noter("vuesPrevues", vues.length);

        const rayonRecherche = this.calculerRayonRecherche({
            camera: cameraAnalyse,
            rayonModele: infosModele.rayon,
            conserverRayonCourant,
            configuration: configuration.parcoursSpherique
        });

        const vuesAnalysees = [];
        let meilleureVue = null;

        try {
            etatRenduInitial = modeObjetBase
                ? this.preparerAnalyseObjetBase({ scene, camera: cameraAnalyse, meshes: meshesValides, configuration })
                : null;

            for (let index = 0; index < vues.length; index++) {
                // Le parcours peut durer plusieurs secondes. Céder régulièrement
                // la main permet aux événements souris/clavier de l'interface GUI
                // d'être traités pendant l'analyse hors écran.
                let tPause = mesures?.debuter();
                await this.cederAuNavigateur();
                mesures?.finir("pausesParcours", tPause);

                if (!analyseToujoursValide()) {
                    return null;
                }

                const vue = vues[index];

                if (contexteCameraAnalyse.renderTarget) {
                    contexteCameraAnalyse.renderTarget.renderList = meshesValides.filter((mesh) => {
                        return mesh && !mesh.isDisposed?.() && mesh.isVisible !== false;
                    });
                }

                cameraAnalyse.alpha = vue.alpha;
                cameraAnalyse.beta = vue.beta;
                cameraAnalyse.radius = rayonRecherche;
                if (diagnosticVue) diagnosticVue("analyse-avant-setTarget", cameraAnalyse,
                    { ...vue, rayon: rayonRecherche, cible: infosModele.centre }, { index: index + 1 });
                cameraAnalyse.setTarget(infosModele.centre);
                if (diagnosticVue) diagnosticVue("analyse-apres-setTarget", cameraAnalyse,
                    { ...vue, rayon: rayonRecherche, cible: infosModele.centre }, { index: index + 1 });

                if (texteResultat) {
                    texteResultat.text = `Analyse ${index + 1}/${vues.length}...`;
                    texteResultat._markAsDirty?.();
                }

                const tRendu = mesures?.debuter();
                await this.rendreEtAttendre(scene, contexteCameraAnalyse);
                mesures?.finir("rendusAnalyse", tRendu);
                if (diagnosticVue) diagnosticVue("analyse-apres-rendu", cameraAnalyse,
                    { ...vue, rayon: rayonRecherche, cible: infosModele.centre }, { index: index + 1 });

                if (!analyseToujoursValide()) {
                    return null;
                }

                const tScore = mesures?.debuter();
                const score = await this.calculerScoreImage(scene, configuration.analyseImage, contexteCameraAnalyse, mesures);
                mesures?.finir("scoreImageTotal", tScore);
                tPause = mesures?.debuter();
                await this.cederAuNavigateur();
                mesures?.finir("pausesParcours", tPause);

                if (!analyseToujoursValide()) {
                    return null;
                }

                const resultatVue = {
                    index: index + 1,
                    alpha: cameraAnalyse.alpha,
                    beta: cameraAnalyse.beta,
                    alphaDegres: vue.alphaDegres,
                    betaDegres: vue.betaDegres,
                    distance: cameraAnalyse.radius,
                    rayonObjet: infosModele.rayon,
                    cible: infosModele.centre.clone(),
                    ...score
                };

                vuesAnalysees.push(resultatVue);
                mesures?.noter("vuesAnalysees", vuesAnalysees.length);

                if (this.estMeilleureVue(resultatVue, meilleureVue, configuration)) {
                    meilleureVue = resultatVue;
                }
            }

            if (!meilleureVue) {
                this.restaurerCameraAnalyse(contexteCameraAnalyse);
                this.restaurerEtatCamera(cameraAffichage, etatCameraInitial);

                if (texteResultat) {
                    texteResultat.text = "Vue optimale : erreur";
                }

                return null;
            }

            if (!analyseToujoursValide()) {
                return null;
            }

            // À partir d'ici, on revient sur la vraie caméra visible.
            // Le parcours d'analyse a pu être effectué avec une caméra clone,
            // ce qui évite d'afficher toutes les vues intermédiaires à l'écran.
            this.restaurerCameraAnalyse(contexteCameraAnalyse);

            if (!analyseToujoursValide()) {
                return null;
            }

            cameraAffichage.alpha = meilleureVue.alpha;
            cameraAffichage.beta = meilleureVue.beta;
            cameraAffichage.radius = meilleureVue.distance;
            if (diagnosticVue) diagnosticVue("gmm-avant-setTarget", cameraAffichage, meilleureVue,
                { index: meilleureVue.index, score: meilleureVue.scoreGlobal });
            cameraAffichage.setTarget(meilleureVue.cible);
            if (diagnosticVue) diagnosticVue("gmm-apres-setTarget", cameraAffichage, meilleureVue,
                { index: meilleureVue.index, score: meilleureVue.scoreGlobal });

            await this.rendreEtAttendre(scene);
            if (diagnosticVue) diagnosticVue("gmm-apres-rendu", cameraAffichage, meilleureVue,
                { index: meilleureVue.index, score: meilleureVue.scoreGlobal });

            if (!analyseToujoursValide()) {
                return null;
            }

            const csv = this.creerCsvVuesEntropie({
                vuesAnalysees,
                infosModele,
                configuration
            });

            if (exporterCsv) {
                this.telechargerCsv(csv, nomFichierCsv);
            }

            if (texteResultat) {
                texteResultat.text = `Vue optimale : ${Math.round(meilleureVue.scoreGlobal * 100)}%`;
                texteResultat._markAsDirty?.();
            }

            return {
                ...meilleureVue,
                vuesAnalysees,
                csv,
                configurationEntropie: configuration
            };
        } finally {
            if (etatRenduInitial) {
                this.restaurerAnalyseObjetBase(etatRenduInitial);
            }

            this.restaurerCameraAnalyse(contexteCameraAnalyse);
        }
    }

    estMeilleureVue(candidate, current, configuration = {}) {
        if (!current) return true;

        const scoreCandidate = Number(candidate?.scoreGlobal ?? 0);
        const scoreCurrent = Number(current?.scoreGlobal ?? 0);
        const stabilite = configuration?.selectionVue ?? {};
        const toleranceRelative = Math.max(
            0,
            Number(stabilite.toleranceRelativeScore ?? 0) || 0
        );
        const toleranceAbsolue = Math.max(
            0,
            Number(stabilite.toleranceAbsolueScore ?? 1e-8) || 0
        );
        const echelle = Math.max(
            Math.abs(scoreCandidate),
            Math.abs(scoreCurrent),
            1e-12
        );
        const tolerance = Math.max(
            toleranceAbsolue,
            echelle * toleranceRelative
        );

        if (scoreCandidate > scoreCurrent + tolerance) return true;
        if (scoreCandidate < scoreCurrent - tolerance) return false;

        // Égalité volontaire : le parcours des vues est déterministe, donc on
        // garde la première vue rencontrée. Une variation minime de readPixels
        // ne peut plus faire basculer la caméra vers une autre orientation.
        return false;
    }

    preparerCameraAnalyse({ scene, camera, meshes = [], masquerParcoursAnalyse = false, configuration = {} } = {}) {
        if (!masquerParcoursAnalyse || !scene || !camera?.clone) {
            return {
                cameraAnalyse: camera,
                cameraAffichage: camera,
                cameraActiveInitiale: null,
                cameraClone: null,
                renderTarget: null,
                largeurRenderTarget: null,
                hauteurRenderTarget: null,
                renduHorsEcran: false,
                restauree: true
            };
        }

        const cameraClone = camera.clone(`${camera.name || "Camera"}_analyse_anna`);
        cameraClone.viewport = new BABYLON.Viewport(0, 0, 1, 1);

        if (camera.target?.clone && typeof cameraClone.setTarget === "function") {
            cameraClone.setTarget(camera.target.clone());
        }

        cameraClone.alpha = camera.alpha;
        cameraClone.beta = camera.beta;
        cameraClone.radius = camera.radius;
        cameraClone.lowerRadiusLimit = camera.lowerRadiusLimit;
        cameraClone.upperRadiusLimit = camera.upperRadiusLimit;
        cameraClone.minZ = camera.minZ;
        cameraClone.maxZ = camera.maxZ;
        cameraClone.fov = camera.fov;
        cameraClone.fovMode = camera.fovMode;

        // Pendant un changement de modèle, les meshes peuvent être placés sur
        // un calque réservé afin de rester invisibles pour la caméra principale.
        // La caméra hors écran doit quand même voir ce calque pour calculer la
        // saillance avant l'affichage final.
        const masqueModeleChargement = Number(configuration?.masqueModeleChargement ?? 0x10000000);
        const layerMaskAffichage = Number.isFinite(camera.layerMask) ? camera.layerMask : 0x0FFFFFFF;
        cameraClone.layerMask = layerMaskAffichage | masqueModeleChargement;

        const engine = scene.getEngine?.();
        const tailleFixe = Number(
            configuration?.analyseImage?.resolutionRenduHorsEcranFixe
        );
        let largeur;
        let hauteur;

        if (Number.isFinite(tailleFixe) && tailleFixe >= 64) {
            // Analyse stable : la texture hors écran ne dépend plus du canvas
            // visible ni du fait que l'application soit lancée localement ou
            // servie par Apache/PHP.
            largeur = Math.round(tailleFixe);
            hauteur = Math.round(tailleFixe);
        } else {
            const tailleMax = Number(
                configuration?.analyseImage?.resolutionRenduHorsEcran ?? 512
            );
            const largeurCanvas = Math.max(
                64,
                Number(engine?.getRenderWidth?.(true)) || 512
            );
            const hauteurCanvas = Math.max(
                64,
                Number(engine?.getRenderHeight?.(true)) || 512
            );
            const facteur = Math.min(
                1,
                tailleMax / Math.max(largeurCanvas, hauteurCanvas)
            );
            largeur = Math.max(64, Math.round(largeurCanvas * facteur));
            hauteur = Math.max(64, Math.round(hauteurCanvas * facteur));
        }

        let renderTarget = null;

        if (typeof BABYLON !== "undefined" && BABYLON.RenderTargetTexture) {
            renderTarget = new BABYLON.RenderTargetTexture(
                "ANNAAnalyseSaillanceRTT",
                { width: largeur, height: hauteur },
                scene,
                false,
                true
            );

            renderTarget.activeCamera = cameraClone;
            renderTarget.renderList = Array.isArray(meshes) ? meshes.filter(Boolean) : null;
            renderTarget.clearColor = scene.clearColor?.clone?.() ?? scene.clearColor;
            renderTarget.ignoreCameraViewport = true;
        }

        return {
            cameraAnalyse: cameraClone,
            cameraAffichage: camera,
            cameraActiveInitiale: scene.activeCamera,
            cameraClone,
            renderTarget,
            largeurRenderTarget: largeur,
            hauteurRenderTarget: hauteur,
            renduHorsEcran: Boolean(renderTarget),
            restauree: false
        };
    }

    restaurerCameraAnalyse(contexte) {
        if (!contexte || contexte.restauree) {
            return;
        }

        const scene = contexte.cameraClone?.getScene?.();

        if (scene && contexte.cameraActiveInitiale) {
            scene.activeCamera = contexte.cameraActiveInitiale;
        }

        contexte.renderTarget?.dispose?.();
        contexte.cameraClone?.dispose?.();
        contexte.restauree = true;
    }

    filtrerMeshesAnalysables(meshes) {
        if (!Array.isArray(meshes)) {
            return [];
        }

        return meshes.filter((mesh) => {
            if (!mesh) return false;
            if (mesh.isDisposed?.()) return false;
            if (mesh.isVisible === false) return false;
            if (!mesh.getBoundingInfo) return false;
            if (mesh.getTotalVertices && mesh.getTotalVertices() <= 0) return false;
            return true;
        });
    }

    capturerEtatCamera(camera) {
        return {
            alpha: camera.alpha,
            beta: camera.beta,
            radius: camera.radius,
            target: camera.target?.clone?.() ?? BABYLON.Vector3.Zero()
        };
    }

    restaurerEtatCamera(camera, etatCamera) {
        camera.alpha = etatCamera.alpha;
        camera.beta = etatCamera.beta;
        camera.radius = etatCamera.radius;
        camera.setTarget(etatCamera.target);
    }

    preparerAnalyseObjetBase({ camera, meshes, configuration }) {
        const etat = {
            postProcessStates: [],
            materiauxStates: []
        };

        const modeAnalyse = configuration.modeAnalyse ?? configuration.modeObjetBase ?? {};

        if (modeAnalyse.desactiverPostTraitements) {
            const postProcesses = Array.isArray(camera?._postProcesses)
                ? camera._postProcesses.filter(Boolean)
                : [];

            etat.postProcessStates = postProcesses.map((postProcess) => ({
                postProcess,
                isEnabled: postProcess.isEnabled,
                _isEnabled: postProcess._isEnabled
            }));

            etat.postProcessStates.forEach(({ postProcess }) => {
                if ("isEnabled" in postProcess) {
                    postProcess.isEnabled = false;
                }

                if ("_isEnabled" in postProcess) {
                    postProcess._isEnabled = false;
                }
            });
        }

        if (modeAnalyse.restaurerMateriauxOriginauxPendantAnalyse) {
            meshes.forEach((mesh) => {
                if (!mesh) return;

                etat.materiauxStates.push({
                    mesh,
                    material: mesh.material
                });

                if (mesh.metadata?.materiauOriginal) {
                    mesh.material = mesh.metadata.materiauOriginal;
                }
            });
        }

        return etat;
    }

    restaurerAnalyseObjetBase(etat) {
        etat.postProcessStates.forEach(({ postProcess, isEnabled, _isEnabled }) => {
            if (!postProcess) return;

            if ("isEnabled" in postProcess) {
                postProcess.isEnabled = isEnabled;
            }

            if ("_isEnabled" in postProcess) {
                postProcess._isEnabled = _isEnabled;
            }
        });

        etat.materiauxStates.forEach(({ mesh, material }) => {
            if (mesh && !mesh.isDisposed?.()) {
                mesh.material = material;
            }
        });
    }

    calculerInfosModele(meshes) {
        let minimum = null;
        let maximum = null;

        meshes.forEach((mesh) => {
            mesh.computeWorldMatrix(true);

            const boundingBox = mesh.getBoundingInfo().boundingBox;
            const min = boundingBox.minimumWorld;
            const max = boundingBox.maximumWorld;

            if (!minimum) {
                minimum = min.clone();
                maximum = max.clone();
                return;
            }

            minimum = BABYLON.Vector3.Minimize(minimum, min);
            maximum = BABYLON.Vector3.Maximize(maximum, max);
        });

        const centre = minimum && maximum
            ? BABYLON.Vector3.Center(minimum, maximum)
            : BABYLON.Vector3.Zero();

        const dimensions = minimum && maximum
            ? maximum.subtract(minimum)
            : new BABYLON.Vector3(1, 1, 1);

        const rayon = Math.max(dimensions.x, dimensions.y, dimensions.z, 0.5) / 2;

        return {
            centre,
            dimensions,
            rayon
        };
    }

    calculerRayonRecherche({ camera, rayonModele, conserverRayonCourant, configuration }) {
        const rayonCourant = Number(camera.radius) || rayonModele * configuration.facteurRayonObjet;
        const rayonAuto = Math.max(
            rayonModele * configuration.facteurRayonObjet,
            configuration.distanceMinimale
        );

        let rayon = conserverRayonCourant ? rayonCourant : rayonAuto;

        if (Number.isFinite(camera.lowerRadiusLimit) && camera.lowerRadiusLimit > 0) {
            rayon = Math.max(rayon, camera.lowerRadiusLimit);
        }

        if (Number.isFinite(camera.upperRadiusLimit) && camera.upperRadiusLimit > 0) {
            rayon = Math.min(rayon, camera.upperRadiusLimit);
        }

        return rayon;
    }

    genererVuesSpheriques(configuration) {
        const vues = [];
        const pasAlpha = Math.max(1, Number(configuration.pasAlphaDegres) || 30);
        const betasDegres = Array.isArray(configuration.betasDegres)
            ? configuration.betasDegres
            : [20, 45, 70, 90, 110, 135, 160];

        for (const betaDegres of betasDegres) {
            for (let alphaDegres = 0; alphaDegres < 360; alphaDegres += pasAlpha) {
                vues.push({
                    alphaDegres,
                    betaDegres,
                    alpha: this.degresVersRadians(alphaDegres),
                    beta: this.limiterBeta(this.degresVersRadians(betaDegres))
                });
            }
        }

        return vues;
    }

    degresVersRadians(degres) {
        return Number(degres) * Math.PI / 180;
    }

    radiansVersDegres(radians) {
        return Number(radians) * 180 / Math.PI;
    }

    limiterBeta(beta) {
        // Babylon ne supporte pas parfaitement beta = 0 ou beta = PI.
        // On garde donc une marge quasiment invisible pour obtenir une vue dessus/dessous
        // perpendiculaire sans provoquer de blocage de caméra.
        const marge = 0.0001;
        return Math.max(marge, Math.min(Math.PI - marge, beta));
    }

    cederAuNavigateur() {
        if (globalThis.scheduler?.yield) {
            return globalThis.scheduler.yield();
        }

        return new Promise((resolve) => setTimeout(resolve, 0));
    }

    rendreEtAttendre(scene, contexteCameraAnalyse = null) {
        if (contexteCameraAnalyse?.renderTarget) {
            try {
                contexteCameraAnalyse.cameraAnalyse?.getViewMatrix?.(true);
                contexteCameraAnalyse.cameraAnalyse?.getProjectionMatrix?.(true);
                contexteCameraAnalyse.renderTarget.render(true);
            } catch (erreur) {
                console.warn("[Analyse vue] Rendu hors écran interrompu.", erreur);
            }

            return Promise.resolve();
        }

        return new Promise((resolve) => {
            scene.onAfterRenderObservable.addOnce(() => {
                requestAnimationFrame(() => resolve());
            });

            scene.render();
        });
    }

    async calculerScoreImage(scene, configurationAnalyse, contexteCameraAnalyse = null, mesures = null) {
        const engine = scene.getEngine();
        const renderTarget = contexteCameraAnalyse?.renderTarget ?? null;
        const width = renderTarget
            ? Number(contexteCameraAnalyse.largeurRenderTarget ?? renderTarget.getRenderWidth?.())
            : engine.getRenderWidth(true);
        const height = renderTarget
            ? Number(contexteCameraAnalyse.hauteurRenderTarget ?? renderTarget.getRenderHeight?.())
            : engine.getRenderHeight(true);

        let pixels;
        const tLecture = mesures?.debuter();

        try {
            pixels = renderTarget
                ? renderTarget.readPixels()
                : engine.readPixels(0, 0, width, height);

            // Selon le backend Babylon/WebGL/WebGPU, readPixels peut renvoyer
            // directement un tableau de pixels ou une Promise. Sans await, les
            // composantes RGB deviennent undefined et toute l'entropie vaut 0.
            if (pixels && typeof pixels.then === "function") {
                pixels = await pixels;
            }
        } catch (erreur) {
            console.warn("Impossible de lire les pixels pour l'entropie.", erreur);

            return this.creerScoreImageVide();
        } finally {
            mesures?.finir("lecturePixels", tLecture);
        }

        const donneesPixels = pixels?.data ?? pixels;

        if (!donneesPixels || typeof donneesPixels.length !== "number" || donneesPixels.length === 0) {
            console.warn("Lecture des pixels vide pour le calcul d'entropie.");
            return this.creerScoreImageVide();
        }

        return this.calculerScoreDepuisPixels(donneesPixels, width, height, configurationAnalyse, mesures);
    }

    creerScoreImageVide() {
        return {
            scoreGlobal: 0,
            entropieBrute: 0,
            entropieNormalisee: 0,
            contrasteNormalise: 0,
            pixelsAnalyses: 0
        };
    }

    calculerScoreDepuisPixels(pixels, width, height, configurationAnalyse) {
        const nombreClasses = configurationAnalyse.nombreClassesHistogramme ?? 256;
        const histogramme = new Array(nombreClasses).fill(0);
        const valeursGris = [];

        const marge = Number(configurationAnalyse.margeZoneCentrale ?? 0.12);
        const margeX = Math.floor(width * marge);
        const margeY = Math.floor(height * marge);
        const xMin = margeX;
        const xMax = width - margeX;
        const yMin = margeY;
        const yMax = height - margeY;

        const resolutionAnalyse = Number(configurationAnalyse.resolutionAnalyse ?? 220);
        const pas = Math.max(1, Math.floor(Math.min(width, height) / resolutionAnalyse));

        for (let y = yMin; y < yMax; y += pas) {
            for (let x = xMin; x < xMax; x += pas) {
                const index = (y * width + x) * 4;

                const r = this.normaliserCanalPixel(pixels[index]);
                const g = this.normaliserCanalPixel(pixels[index + 1]);
                const b = this.normaliserCanalPixel(pixels[index + 2]);

                // Luminance perceptuelle simple utilisée pour l'histogramme d'entropie.
                const gris = Math.round(
                    0.299 * r +
                    0.587 * g +
                    0.114 * b
                );

                if (!Number.isFinite(gris)) {
                    continue;
                }

                const classe = Math.max(0, Math.min(nombreClasses - 1, gris));
                histogramme[classe]++;
                valeursGris.push(classe);
            }
        }

        const entropieBrute = this.calculerEntropieHistogramme(histogramme, valeursGris.length);
        const entropieMaximale = Math.log2(nombreClasses);
        const entropieNormalisee = this.limiterEntre0Et1(entropieBrute / entropieMaximale);

        // Pour ce test, le score est volontairement l'entropie normalisée seule.
        // Le contraste est exporté à titre de diagnostic, mais il ne pondère pas le score.
        const scoreGlobal = entropieNormalisee;

        return {
            scoreGlobal,
            entropieBrute,
            entropieNormalisee,
            pixelsAnalyses: valeursGris.length
        };
    }

    normaliserCanalPixel(valeur) {
        const nombre = Number(valeur);

        if (!Number.isFinite(nombre)) {
            return 0;
        }

        // Certains backends retournent des pixels en flottants normalisés [0, 1],
        // d'autres en entiers [0, 255]. On ramène toujours la valeur en [0, 255].
        if (nombre >= 0 && nombre <= 1) {
            return nombre * 255;
        }

        return Math.max(0, Math.min(255, nombre));
    }

    calculerEntropieHistogramme(histogramme, total) {
        if (!total) {
            return 0;
        }

        let entropie = 0;

        histogramme.forEach((nombre) => {
            if (nombre === 0) {
                return;
            }

            const p = nombre / total;
            entropie -= p * Math.log2(p);
        });

        return entropie;
    }


    creerCsvVuesEntropie({ vuesAnalysees, infosModele, configuration }) {
        const lignes = [];
        const c = infosModele.centre;
        const dimensions = infosModele.dimensions;
        const parcours = configuration.parcoursSpherique;

        lignes.push([
            "index",
            "alpha_degres",
            "beta_degres",
            "distance_camera_centre",
            "rayon_objet",
            "score_entropie_normalise",
            "entropie_brute_bits",
            "pixels_analyses",
            "centre_x",
            "centre_y",
            "centre_z",
            "dimension_x",
            "dimension_y",
            "dimension_z",
            "pas_alpha_degres",
            "betas_degres",
            "distance_formule"
        ].join(";"));

        vuesAnalysees.forEach((vue) => {
            lignes.push([
                vue.index,
                this.formaterNombre(vue.alphaDegres),
                this.formaterNombre(vue.betaDegres),
                this.formaterNombre(vue.distance),
                this.formaterNombre(vue.rayonObjet),
                this.formaterNombre(vue.scoreGlobal),
                this.formaterNombre(vue.entropieBrute),
                vue.pixelsAnalyses,
                this.formaterNombre(c.x),
                this.formaterNombre(c.y),
                this.formaterNombre(c.z),
                this.formaterNombre(dimensions.x),
                this.formaterNombre(dimensions.y),
                this.formaterNombre(dimensions.z),
                this.formaterNombre(parcours.pasAlphaDegres),
                `"${parcours.betasDegres.join(",")}"`,
                `"max(rayonObjet * ${parcours.facteurRayonObjet}, ${parcours.distanceMinimale})"`
            ].join(";"));
        });

        return lignes.join("\n");
    }

    telechargerCsv(contenuCsv, nomFichier) {
        if (typeof document === "undefined" || typeof Blob === "undefined") {
            return;
        }

        const blob = new Blob([contenuCsv], {
            type: "text/csv;charset=utf-8"
        });

        const url = URL.createObjectURL(blob);
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = nomFichier || "entropie_vues.csv";
        lien.style.display = "none";
        document.body.appendChild(lien);
        lien.click();
        document.body.removeChild(lien);

        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    formaterNombre(valeur) {
        const nombre = Number(valeur);

        if (!Number.isFinite(nombre)) {
            return "";
        }

        return nombre.toFixed(6).replace(".", ",");
    }

    limiterEntre0Et1(valeur) {
        return Math.max(0, Math.min(1, Number(valeur) || 0));
    }
}
