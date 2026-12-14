/**
 * Lance la boucle de rendu Babylon.
 *
 * La scène 3D est rendue en premier.
 * La scène GUI est rendue ensuite, séparément, pour que les post-traitements
 * 3D n'affectent jamais les menus.
 */
export class BoucleRenduBabylon {
    lancer(moteur, scene3D, sceneGUI = null, masquerVue3D = () => false, textureGUI = null, actualiserZone = null) {
        if (!moteur) {
            throw new Error("Moteur Babylon introuvable pour lancer la boucle de rendu.");
        }

        if (!scene3D) {
            throw new Error("Scène 3D introuvable pour lancer la boucle de rendu.");
        }

        const racineGUI = textureGUI?.rootContainer;
        let fondInitial = null;
        let fondMasqueActif = false;

        moteur.runRenderLoop(() => {
            actualiserZone?.();
            scene3D.render();

            const masquer = masquerVue3D();
            if (masquer) {
                moteur.restoreDefaultFramebuffer();
                moteur.clear(scene3D.clearColor, true, true, true);
            }

            // Le fond opaque de la texture principale recouvre la scène 3D
            // sous TOUS les contrôles GUI, sans masquer le menu latéral.
            if (racineGUI) {
                if (masquer) {
                    if (!fondMasqueActif) {
                        fondInitial = racineGUI.background;
                        fondMasqueActif = true;
                    }
                    const couleur = scene3D.clearColor;
                    const composante = (v) => Math.round(Math.max(0, Math.min(1, v ?? 1)) * 255);
                    const fond = `rgb(${composante(couleur?.r)}, ${composante(couleur?.g)}, ${composante(couleur?.b)})`;
                    if (racineGUI.background !== fond) {
                        racineGUI.background = fond;
                        textureGUI.markAsDirty?.();
                    }
                } else if (fondMasqueActif) {
                    racineGUI.background = fondInitial ?? "";
                    fondMasqueActif = false;
                    textureGUI.markAsDirty?.();
                }
            }

            if (sceneGUI) {
                // Le fond est également effacé par la scène GUI elle-même,
                // avant ses calques, pour garantir leur composition sur un fond uni.
                const autoClear = sceneGUI.autoClear;
                const clearColor = sceneGUI.clearColor;
                try {
                    if (masquer) {
                        sceneGUI.autoClear = true;
                        sceneGUI.clearColor = scene3D.clearColor;
                    }
                    sceneGUI.render();
                } finally {
                    sceneGUI.autoClear = autoClear;
                    sceneGUI.clearColor = clearColor;
                }
            }
        });
    }

    gererRedimensionnement(moteur) {
        if (!moteur) {
            throw new Error("Moteur Babylon introuvable pour gérer le redimensionnement.");
        }

        window.addEventListener("resize", () => {
            moteur.resize();
        });
    }
}
