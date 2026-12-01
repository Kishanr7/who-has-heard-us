"""Readable star names: Bayer abbreviations -> Greek letters + constellation genitive,
constellation abbreviations -> full names, spectral types -> plain words."""
import re

GREEK = {"Alp": "α", "Bet": "β", "Gam": "γ", "Del": "δ", "Eps": "ε", "Zet": "ζ", "Eta": "η", "The": "θ",
         "Iot": "ι", "Kap": "κ", "Lam": "λ", "Mu": "μ", "Nu": "ν", "Xi": "ξ", "Omi": "ο", "Pi": "π",
         "Rho": "ρ", "Sig": "σ", "Tau": "τ", "Ups": "υ", "Phi": "φ", "Chi": "χ", "Psi": "ψ", "Ome": "ω"}
GREEK_LOWER = {k.lower(): v for k, v in GREEK.items()}

# IAU constellation abbreviation -> (name, genitive)
CON = {
 "And": ("Andromeda", "Andromedae"), "Ant": ("Antlia", "Antliae"), "Aps": ("Apus", "Apodis"),
 "Aqr": ("Aquarius", "Aquarii"), "Aql": ("Aquila", "Aquilae"), "Ara": ("Ara", "Arae"),
 "Ari": ("Aries", "Arietis"), "Aur": ("Auriga", "Aurigae"), "Boo": ("Boötes", "Boötis"),
 "Cae": ("Caelum", "Caeli"), "Cam": ("Camelopardalis", "Camelopardalis"), "Cnc": ("Cancer", "Cancri"),
 "CVn": ("Canes Venatici", "Canum Venaticorum"), "CMa": ("Canis Major", "Canis Majoris"),
 "CMi": ("Canis Minor", "Canis Minoris"), "Cap": ("Capricornus", "Capricorni"), "Car": ("Carina", "Carinae"),
 "Cas": ("Cassiopeia", "Cassiopeiae"), "Cen": ("Centaurus", "Centauri"), "Cep": ("Cepheus", "Cephei"),
 "Cet": ("Cetus", "Ceti"), "Cha": ("Chamaeleon", "Chamaeleontis"), "Cir": ("Circinus", "Circini"),
 "Col": ("Columba", "Columbae"), "Com": ("Coma Berenices", "Comae Berenices"),
 "CrA": ("Corona Australis", "Coronae Australis"), "CrB": ("Corona Borealis", "Coronae Borealis"),
 "Crv": ("Corvus", "Corvi"), "Crt": ("Crater", "Crateris"), "Cru": ("Crux", "Crucis"), "Cyg": ("Cygnus", "Cygni"),
 "Del": ("Delphinus", "Delphini"), "Dor": ("Dorado", "Doradus"), "Dra": ("Draco", "Draconis"),
 "Equ": ("Equuleus", "Equulei"), "Eri": ("Eridanus", "Eridani"), "For": ("Fornax", "Fornacis"),
 "Gem": ("Gemini", "Geminorum"), "Gru": ("Grus", "Gruis"), "Her": ("Hercules", "Herculis"),
 "Hor": ("Horologium", "Horologii"), "Hya": ("Hydra", "Hydrae"), "Hyi": ("Hydrus", "Hydri"),
 "Ind": ("Indus", "Indi"), "Lac": ("Lacerta", "Lacertae"), "Leo": ("Leo", "Leonis"),
 "LMi": ("Leo Minor", "Leonis Minoris"), "Lep": ("Lepus", "Leporis"), "Lib": ("Libra", "Librae"),
 "Lup": ("Lupus", "Lupi"), "Lyn": ("Lynx", "Lyncis"), "Lyr": ("Lyra", "Lyrae"), "Men": ("Mensa", "Mensae"),
 "Mic": ("Microscopium", "Microscopii"), "Mon": ("Monoceros", "Monocerotis"), "Mus": ("Musca", "Muscae"),
 "Nor": ("Norma", "Normae"), "Oct": ("Octans", "Octantis"), "Oph": ("Ophiuchus", "Ophiuchi"),
 "Ori": ("Orion", "Orionis"), "Pav": ("Pavo", "Pavonis"), "Peg": ("Pegasus", "Pegasi"),
 "Per": ("Perseus", "Persei"), "Phe": ("Phoenix", "Phoenicis"), "Pic": ("Pictor", "Pictoris"),
 "Psc": ("Pisces", "Piscium"), "PsA": ("Piscis Austrinus", "Piscis Austrini"), "Pup": ("Puppis", "Puppis"),
 "Pyx": ("Pyxis", "Pyxidis"), "Ret": ("Reticulum", "Reticuli"), "Sge": ("Sagitta", "Sagittae"),
 "Sgr": ("Sagittarius", "Sagittarii"), "Sco": ("Scorpius", "Scorpii"), "Scl": ("Sculptor", "Sculptoris"),
 "Sct": ("Scutum", "Scuti"), "Ser": ("Serpens", "Serpentis"), "Sex": ("Sextans", "Sextantis"),
 "Tau": ("Taurus", "Tauri"), "Tel": ("Telescopium", "Telescopii"), "Tri": ("Triangulum", "Trianguli"),
 "TrA": ("Triangulum Australe", "Trianguli Australis"), "Tuc": ("Tucana", "Tucanae"),
 "UMa": ("Ursa Major", "Ursae Majoris"), "UMi": ("Ursa Minor", "Ursae Minoris"), "Vel": ("Vela", "Velorum"),
 "Vir": ("Virgo", "Virginis"), "Vol": ("Volans", "Volantis"), "Vul": ("Vulpecula", "Vulpeculae"),
}
CON_CI = {k.lower(): k for k in CON}

def con_name(abbr):
    return CON[abbr][0] if abbr in CON else ""

def pretty_name(name):
    """'Tau Cet' -> 'τ Ceti', 'rho CrB' -> 'ρ Coronae Borealis', 'Alp-2 Cen' -> 'α² Centauri',
    Flamsteed '61 Cyg' -> '61 Cygni', Gould '82 G. Eri' -> '82 G. Eridani'. Others unchanged."""
    if not name:
        return name
    m = re.fullmatch(r"(\d+)\s+(G\.\s+)?([A-Za-z]{3})(\s+[A-Za-z0-9]+)?", name.strip())
    if m and CON_CI.get(m.group(3).lower()):
        return f"{m.group(1)} {m.group(2) or ''}{CON[CON_CI[m.group(3).lower()]][1]}{m.group(4) or ''}"
    m = re.fullmatch(r"([A-Za-z]{2,3})(?:-?(\d))?\s+([A-Za-z]{3})(\s+[A-Za-z0-9]+)?", name.strip())
    if not m:
        return name
    g, num, con, rest = m.groups()
    letter = GREEK.get(g) or GREEK_LOWER.get(g.lower())
    con_key = CON_CI.get(con.lower())
    if not letter or not con_key:
        return name
    sup = "".join("⁰¹²³⁴⁵⁶⁷⁸⁹"[int(c)] for c in num) if num else ""
    return f"{letter}{sup} {CON[con_key][1]}{rest or ''}"

# Gaia BP-RP -> effective temperature for normal (main-sequence) stars, interpolated from the
# Pecaut & Mamajek dwarf sequence (approximate; used only for display colour and plain-word estimates).
BPRP_TEFF = [(-0.4, 20000), (-0.2, 12000), (0.0, 9700), (0.3, 7500), (0.5, 6500), (0.82, 5770), (1.0, 5200),
             (1.2, 4700), (1.5, 4200), (1.84, 3850), (2.2, 3550), (2.5, 3300), (3.0, 3050), (3.5, 2850),
             (4.0, 2700), (4.5, 2500), (5.0, 2350)]

def bprp_to_teff(c):
    if c <= BPRP_TEFF[0][0]:
        return BPRP_TEFF[0][1]
    for (x0, t0), (x1, t1) in zip(BPRP_TEFF, BPRP_TEFF[1:]):
        if c <= x1:
            return t0 + (t1 - t0) * (c - x0) / (x1 - x0)
    return BPRP_TEFF[-1][1]

def bv_to_teff(bv):
    bv = max(-0.4, min(2.0, bv))
    return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))   # Ballesteros 2012

def type_from_teff(teff, abs_mag):
    """Plain words for a star with only a colour and brightness (no spectrum)."""
    colour = "white" if teff > 7500 else "yellow-white" if teff > 6000 else "yellow" if teff > 5200 else "orange" if teff > 3900 else "red"
    if abs_mag is not None and abs_mag > 3:
        if colour in ("red", "orange", "yellow"):
            art = "an" if colour[0] in "aeiou" else "a"
            return f"probably {art} {colour} dwarf, a star in the main part of its life"
        return f"probably {'an' if colour[0] in 'aeiou' else 'a'} {colour} main-sequence star"
    return f"probably {'an' if colour[0] in 'aeiou' else 'a'} {colour} star"

COLOUR = {"O": ("blue", 30000), "B": ("blue-white", 15000), "A": ("white", 8500), "F": ("yellow-white", 6700),
          "G": ("yellow", 5600), "K": ("orange", 4400), "M": ("red", 3200)}

def star_type(spect, abs_mag=None, bv=None):
    """Plain-words description. Returns (text, is_estimate)."""
    s = (spect or "").strip()
    if s.startswith(("D", "WD")):
        return "white dwarf, the cooling core left behind by a dead star", False
    if s[:1] in ("L", "T", "Y"):
        return "brown dwarf, too small to be a true star", False
    if s[:1] in COLOUR:
        letter = s[0]
        colour = COLOUR[letter][0]
        cls = re.search(r"(VII|VI|V|IV|III|II|Ib|Ia|I)", s[1:])
        c = cls.group(1) if cls else None
        if c is None and abs_mag is not None:
            # no luminosity class given: infer main sequence only where it is unambiguous
            if (letter in "KM" and abs_mag > 5) or (letter in "GF" and abs_mag > 2.5) or (letter in "OBA" and abs_mag > -1.5):
                c = "V"
        if c == "V":
            # "dwarf" only for the cool stars that astronomers (and readers) call dwarfs; never for A/B/O
            if letter in "MKG":
                text = f"{colour} dwarf, a star in the main part of its life"
            else:
                text = f"{colour} main-sequence star, in the main part of its life"
            if s.startswith("G2"):
                text = "yellow dwarf, the same kind of star as the Sun"
            return text, False
        kind = {"IV": "subgiant, starting to swell as it ages", "III": "giant, a star that has swollen in old age",
                "II": "bright giant", "I": "supergiant", "Ia": "supergiant", "Ib": "supergiant",
                "VI": "subdwarf", "VII": "white dwarf, the cooling core left behind by a dead star"}
        return (f"{colour} {kind[c]}" if c in kind and c != "VII" else kind.get(c, f"{colour} star")), False
    # no spectral type: estimate from absolute magnitude (main-sequence assumption)
    if abs_mag is not None:
        if abs_mag > 10 and bv is not None and bv < 0.6:
            return "probably a white dwarf, the cooling core left behind by a dead star", True
        if abs_mag > 15:
            return "very faint: probably a brown dwarf or a cool white dwarf", True
        if abs_mag > 8.5:
            return "probably a red dwarf, the most common kind of star", True
        if abs_mag > 6:
            return "probably an orange dwarf", True
    return "", True
