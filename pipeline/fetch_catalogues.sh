#!/usr/bin/env bash
# Download the input catalogues into sources/catalogues (not committed: large, and each has its own licence).
# Uses the Harvard VizieR mirror (CDS Strasbourg was down when this was written; either works).
set -euo pipefail
OUT="${1:-sources/catalogues}"; mkdir -p "$OUT"
VZ="https://vizier.cfa.harvard.edu/viz-bin/asu-tsv"
# Gaia Catalogue of Nearby Stars (Gaia Collaboration 2021), positions, parallaxes, distance percentiles (kpc)
curl -sSL -o "$OUT/gcns_45pc.tsv" "$VZ?-source=J/A%2bA/649/A6/table1c&-out=GaiaEDR3,RA_ICRS,DE_ICRS,Plx,e_Plx,pmRA,pmDE,Gmag,RUWE,RV,e_RV,GCNSprob,Dist16,Dist50,Dist84&-out.max=unlimited"
# GCNS colours and white-dwarf probability
curl -sSL -o "$OUT/gcns_colours.tsv" "$VZ?-source=J/A%2bA/649/A6/table1c&-out=GaiaEDR3,BPmag,RPmag,WDprob&-out.max=unlimited"
# Hipparcos new reduction (van Leeuwen 2007), stars with parallax > 22 mas
curl -sSL -o "$OUT/hip2_45pc.tsv" "$VZ?-source=I/311/hip2&-out=HIP,RArad,DErad,Plx,e_Plx,pmRA,pmDE,Hpmag&Plx=%3E22&-out.max=unlimited"
# HYG database v4.1 (CC BY-SA 4.0): names, B-V, spectral types
curl -sSL -o "$OUT/hygdata_v41.csv" "https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv"
# NASA Exoplanet Archive, planetary systems within 45 pc
curl -sSL -o "$OUT/exoplanets.csv" "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=csv&query=select+pl_name,hostname,gaia_dr3_id,hip_name,ra,dec,sy_dist,sy_disterr1,sy_disterr2,sy_pnum,pl_eqt,pl_rade,pl_bmasse,disc_year+from+pscomppars+where+sy_dist<45"
echo "done: $(ls "$OUT")"
