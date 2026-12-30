"""Pipeline : Base de données publique des médicaments -> data/medicaments.json

1. Extraction : téléchargement du fichier CIS_bdpm.txt
2. Contrôle qualité : lignes incomplètes et doublons rejetés
3. Agrégation : indicateurs lus par data.html
"""
import json
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

URL = "https://base-donnees-publique.medicaments.gouv.fr/download/file/CIS_bdpm.txt"
SORTIE = Path(__file__).resolve().parent / "data" / "medicaments.json"


def extraire(source=URL):
    with urllib.request.urlopen(source, timeout=60) as reponse:
        brut = reponse.read()
    try:
        return brut.decode("utf-8-sig")
    except UnicodeDecodeError:
        return brut.decode("cp1252", errors="replace")


def transformer(texte):
    lignes, vus, rejets = [], set(), 0
    for ligne in texte.splitlines():
        if not ligne.strip():
            continue
        c = [x.strip() for x in ligne.split("\t")]
        if len(c) < 12 or not c[0].isdigit() or c[0] in vus:
            rejets += 1
            continue
        vus.add(c[0])
        lignes.append(c)

    def top(valeurs, n=10):
        return Counter(v for v in valeurs if v).most_common(n)

    annees = Counter(c[7][-4:] for c in lignes if c[7][-4:].isdigit())
    return {
        "genere_le": datetime.now(timezone.utc).isoformat(),
        "total": len(lignes),
        "commercialisees": sum(c[6].lower() == "commercialisée" for c in lignes),
        "surveillance": sum(c[11].lower() == "oui" for c in lignes),
        "rejets": rejets,
        "etats": top(c[6] for c in lignes),
        "formes": top(c[2] for c in lignes),
        "titulaires": top(c[10] for c in lignes),
        "annees": sorted(annees.items())[-15:],
    }


if __name__ == "__main__":
    resultat = transformer(extraire(*sys.argv[1:2]))
    if resultat["total"] == 0:
        sys.exit("Aucune ligne valide : le format de la source a peut-être changé.")
    SORTIE.parent.mkdir(exist_ok=True)
    SORTIE.write_text(json.dumps(resultat, ensure_ascii=False), encoding="utf-8")
    print(f"{resultat['total']} spécialités, {resultat['rejets']} lignes rejetées")