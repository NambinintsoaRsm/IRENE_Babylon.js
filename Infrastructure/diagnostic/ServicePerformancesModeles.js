/**
 * Mesures locales et bornées du chargement. Chaque session appartient à un seul
 * chargement (jeton), sans état global dans les algorithmes ni attente ajoutée.
 * Les durées imbriquées ne doivent pas être additionnées : GMM inclut ses pauses,
 * et l'import Babylon inclut les requêtes qu'il attend.
 */
export class ServicePerformancesModeles {
    constructor({ actif = true, limite = 30 } = {}) {
        this.actif = actif;
        this.limite = limite;
        this.historique = [];
    }

    activer(actif = true) { return this.actif = Boolean(actif); }

    demarrer(idModele, jeton) {
        if (!this.actif) return null;
        const debut = performance.now();
        const phases = new Map();
        const details = {};
        let chemin = null;
        let termine = false;
        return {
            debuter: () => performance.now(),
            finir: (nom, t) => {
                const ms = performance.now() - t;
                const cumul = phases.get(nom) ?? { ms: 0, nombre: 0, maxMs: 0 };
                cumul.ms += ms;
                cumul.nombre++;
                cumul.maxMs = Math.max(cumul.maxMs, ms);
                phases.set(nom, cumul);
            },
            noter: (nom, valeur) => { details[nom] = valeur; },
            definirChemin: valeur => { chemin = valeur; },
            terminer: statut => {
                if (termine) return;
                termine = true;
                const fin = performance.now();
                const rapport = {
                    idModele, jeton, statut, date: new Date().toISOString(),
                    totalMs: fin - debut, details: { ...details },
                    phases: Object.fromEntries(phases),
                    ressources: this.lireRessources(chemin, debut, fin),
                    environnement: {
                        navigateur: globalThis.navigator?.userAgent ?? null,
                        schedulerYield: typeof globalThis.scheduler?.yield === 'function',
                        coeursLogiques: globalThis.navigator?.hardwareConcurrency ?? null,
                        ratioPixels: globalThis.devicePixelRatio ?? null
                    }
                };
                this.historique.push(rapport);
                if (this.historique.length > this.limite) this.historique.shift();
            }
        };
    }

    /** Resource Timing est indicatif : entrées absentes/masquées, requêtes
     * parallèles et cache empêchent d'en déduire un temps de parsing exact. */
    lireRessources(chemin, debut, fin) {
        try {
            if (!chemin || !globalThis.location) return [];
            const dossier = new URL('.', new URL(chemin, location.href));
            return performance.getEntriesByType('resource').filter(e => {
                const url = new URL(e.name);
                return e.startTime >= debut && e.responseEnd <= fin &&
                    url.origin === dossier.origin && url.pathname.startsWith(dossier.pathname);
            }).map(e => ({
                fichier: new URL(e.name).pathname.slice(dossier.pathname.length),
                dureeMs: e.duration, attentePremierOctetMs: e.requestStart > 0 ? e.responseStart - e.requestStart : null,
                receptionMs: e.responseStart > 0 ? e.responseEnd - e.responseStart : null,
                octetsTransferes: e.transferSize, octetsEncodes: e.encodedBodySize,
                octetsDecodes: e.decodedBodySize
            }));
        } catch { return []; }
    }

    lireHistorique() { return this.historique.slice(); }
    dernier() { return this.historique.at(-1) ?? null; }
    effacer() { this.historique.length = 0; }
}
