# Prototype autonome MSDF / Tiresias

Copier Tests/msdf à la racine de src-fluide (à côté de Infrastructure et Configuration). Remplacer uniquement les fichiers du prototype Tests/msdf, en conservant les fichiers JSON et PNG déjà générés dans assets/. Le prototype contient une copie locale de l’adaptateur et de son module de calcul. Il ne lance pas l’application.

## Générer l'atlas (localement)

Le TTF n'est pas fourni dans cette archive. Utiliser votre fichier TiresiasScreenfontRegular-repare.ttf, à placer dans assets/TiresiasScreenfontRegular-repare.ttf, à côté du JSON et du PNG.

Ouvrir https://msdf-bmfont.donmccurdy.com/ puis charger le TTF. Choisir une texture de 1024 px si disponible, MSDF et JSON BMFont, une seule page. Le générateur web ne permet pas nécessairement de fixer la taille et la distance range. Inclure les caractères français (ASCII + accents et apostrophe typographique U+2019). Le prototype utilise précisément « Type police », « TEXTE », « Taille du texte », « Jusqu’à 200% », « Police de caractères ». Exporter le JSON sous assets/Tiresias.json et le PNG au nom indiqué dans pages[0]. Si un glyphe manque, le prototype l'indiquera. Les valeurs 90 et 9 sont inspirées de la configuration Unity ; la définition du distance range n'est pas identique au padding Unity.

## Lancer

Depuis la racine src-fluide : `python -m http.server 8000` puis ouvrir http://localhost:8000/Tests/msdf/ (ou servir via votre serveur de développement existant). Une connexion Internet est nécessaire pour les CDN Babylon du prototype. Le statut affiche la version réelle. Le TTF et le JSON doivent être servis par HTTP.

Le prototype utilise un shader MSDF Babylon personnalisé et un atlas BMFont, pas l'addon TextRenderer : ce choix permet un contrôle explicite de la taille et du placement en pixels, en gardant le test indépendant. Le shader utilise la médiane des trois canaux et les dérivées pour lisser les contours. Les deux colonnes Canvas sont des vrais GUI.TextBlock, la deuxième utilise une copie locale du code de tracking actuel (2 %). Aucun AutoFit, aucun adaptive scaling ni post-traitement. Le placement vertical peut différer selon les métriques Canvas et BMFont. Le zoom multiplie les tailles et la surface, pas le CSS. Le gras MSDF (seuil 0.44) est exploratoire, non calibré sur Unity ; le contour Canvas actuel est approximé à 1.4 px (mis à l'échelle au zoom). Le test Regular à 100 % est prioritaire.

Vérifier que le navigateur est à 100 %, et comparer le même texte et la même taille physique dans Unity. Ne pas considérer les pixels logiques du prototype comme équivalents à une taille Unity sans mesurer le CanvasScaler. Les captures n'ont pas été validées dans un navigateur dans cet environnement.
