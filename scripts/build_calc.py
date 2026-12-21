#!/usr/bin/env python3
"""Genera manifest/calc.json v2 desde los manifiestos del backup.

Uso:
 python scripts/build_calc.py manifest_characters.json service_maxstats.json manifest_uniparts.json manifest_weapons.json [salida=manifest/calc.json] [calc_previo=salida]

Las armas salen de manifest_weapons.json (stats, tipo, rareza y ascensiones).
Si existe un calc.json previo, se conserva la pasiva "f" de cada arma que ya estaba.
No se usan manifest_core ni manifest_profile_rank.
"""
import json
import sys
from pathlib import Path

STATS = ("Hp", "Attack", "Defense")

def load(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)

def status_tuple(row):
    return [row.get("type", row.get("StatusType", "")),
            row.get("attribute", row.get("AttackAttribute", "")),
            float(row.get("value", row.get("Value", 0)))]

def num(value):
    number = float(value or 0)
    return int(number) if number.is_integer() else number

def triple(row):
    return [num((row or {}).get(key, 0)) for key in STATS]

def build_weapons(weapons_doc, previous_weapons):
    """Catálogo calc de armas a partir de manifest_weapons. Conserva "f" si ya existía."""
    roster = weapons_doc.get("weapons") or {}
    if not roster:
        raise ValueError("manifest_weapons no tiene armas")
    breaks = {}
    for row in (weapons_doc.get("tables") or {}).get("WeaponLevelLimitBreakTable") or []:
        breaks.setdefault(str(row.get("WeaponId")), []).append(row)
    built = {}
    for wid, weapon in roster.items():
        stats = weapon.get("stats") or {}
        amp = (stats.get("amplification") or {}).get("level_coefficients") or {}
        running = [0, 0, 0]
        levels = [[0, 0, 0]]
        rows = sorted(breaks.get(str(wid), []), key=lambda row: int(row.get("LevelLimitBreak", 0)))
        for row in rows:
            addition = row.get("StatusAddition") or {}
            running = [num(running[index] + float(addition.get(key, 0) or 0))
                       for index, key in enumerate(STATS)]
            levels.append(running[:])
        while len(levels) < 7:
            levels.append(levels[-1][:])
        previous = previous_weapons.get(str(wid)) or {}
        built[str(wid)] = {
            "t": str(weapon.get("entry_type", previous.get("t", ""))),
            "r": int(weapon.get("entry_tier", previous.get("r", 0))),
            "s": triple(stats.get("base")),
            "g": triple(stats.get("level_coefficients")),
            "a": triple(amp),
            "l": levels[:7],
            "f": previous.get("f") or [],
        }
    ordered = {}
    for wid in previous_weapons:
        if wid in built:
            ordered[wid] = built[wid]
    for wid in sorted(built):
        if wid not in ordered:
            ordered[wid] = built[wid]
    return ordered

def main(characters_path, maxstats_path, uniparts_path, weapons_path,
         out_path="manifest/calc.json", previous_path=None):
    characters_doc, maxstats_doc, uniparts_doc, weapons_doc = map(
        load, (characters_path, maxstats_path, uniparts_path, weapons_path))
    previous = {}
    inherited = Path(previous_path or out_path)
    if inherited.exists():
        previous = load(inherited)
    weapons = build_weapons(weapons_doc, previous.get("weapons") or {})

    definitions_doc = uniparts_doc["unipart_definitions"]
    bonus_map = {str(x["Id"]): x for x in definitions_doc["status_bonuses"]}
    definitions = {}
    for row in definitions_doc["status_bonus_options"]:
        definitions[str(row["Id"])] = {
            "p": row["Position"], "t": row["StatusType"],
            "a": row.get("AttackAttribute", ""), "r": bool(row.get("IsRate", False)),
            "v": {str(v["Rarity"]): [float(n) for n in v["Values"]]
                  for v in row.get("Values", [])},
        }
    series = {}
    for row in definitions_doc["series"]:
        ids = row.get("IngredientItemIds") or []
        if not ids:
            raise ValueError(f"Serie {row['Id']} sin IngredientItemIds")
        set_stats = []
        for bonus_id in row.get("SetStatusBonusIds") or []:
            bonus = bonus_map.get(str(bonus_id))
            if bonus is None:
                raise ValueError(f"Falta StatusBonusId {bonus_id} de serie {row['Id']}")
            set_stats.append([bonus["StatusType"], bonus.get("AttackAttribute", ""),
                              [float(v) / 100 for v in bonus.get("Values", [])]])
        series[str(row["Id"])] = {"m": int(ids[-1]), "s": set_stats}

    roster, service_roster = (characters_doc.get("characters") or {},
                              maxstats_doc.get("characters") or {})
    tiers = sorted([[int(x["LevelLimitBreak"]), int(x["MaxLevel"])]
                    for x in characters_doc.get("tables", {}).get("CharacterLevelLimitTable", [])])
    if not roster or not service_roster or not tiers:
        raise ValueError("Faltan personajes o CharacterLevelLimitTable en los manifiestos")

    characters, maximums = {}, {}
    for cid, character in roster.items():
        stats = character.get("stats") or {}
        asc = (stats.get("ascensions") or {}).get("6") or {}
        service = service_roster.get(cid) or {}
        service_stats = service.get("maxStats") or {}
        if not all(k in service_stats for k in ("Hp", "Attack", "Defense", "Speed")):
            raise ValueError(f"service_maxstats incompleto para {cid}")
        restrictions = [x.get("restrictions") or {} for x in service_stats.values()]
        weapon_allowed = all(x.get("weapon_allowed", True) for x in restrictions)
        parts_allowed = all(x.get("uniparts_allowed", True) for x in restrictions)
        potentials = sorted((stats.get("potentials") or {}).items(),
                            key=lambda item: int(item[0]))
        unlocks = [int(step) for step, p in potentials if p.get("uniparts_unlocked") is True]
        unlock_step = min(unlocks) if unlocks else 0
        rules = list(character.get("character_rule") or [])
        if not weapon_allowed: rules.append("base_disable_weapon")
        if not parts_allowed: rules.append("base_disable_unipart")
        if unlock_step: rules.append("potential_enable_unipart")
        rules = list(dict.fromkeys(rules))

        previous_char = (previous.get("chars") or {}).get(cid, {})
        weapon_type = previous_char.get("t", "")
        if not weapon_type:
            weapon_ids = {str(x.get("build", {}).get("weapon", {}).get("id", ""))
                          for x in service_stats.values()} - {""}
            types = {weapons[w]["t"] for w in weapon_ids if w in weapons}
            if len(types) == 1: weapon_type = next(iter(types))

        potential_rows = []
        for _, p in potentials:
            additions = []
            base = p.get("base_addition") or {}
            for key in (*STATS, "Speed"):
                value = float(base.get(key, 0) or 0)
                if value: additions.append([key, "", value])
            additions.extend(status_tuple(x) for x in p.get("status_additions") or [])
            potential_rows.append(additions)
        # Pasos 0..5 todos en cero: el personaje no tiene potencial. No guardarlos,
        # si no el rango y el editor los tratan como Potential 0/5.
        if not any(potential_rows):
            potential_rows = []

        refinements = []
        for ref in sorted(stats.get("refinements") or [],
                          key=lambda x: int(x.get("Value", 0))):
            entries = []
            for bonus_id in ref.get("StatusBonusIds") or []:
                bonus = bonus_map.get(str(bonus_id))
                if bonus is None:
                    raise ValueError(f"Falta StatusBonusId {bonus_id} en refinamiento de {cid}")
                if bonus.get("Values"):
                    entries.append([bonus["StatusType"], bonus.get("AttackAttribute", ""),
                                    float(bonus["Values"][0]) / 100])
            refinements.append(entries)

        characters[cid] = {
            "t": str(weapon_type),
            "b": [float((stats.get("base") or {}).get(k, 0)) for k in (*STATS, "Speed")],
            "c": [float((stats.get("level_coefficients") or {}).get(k, 0)) for k in STATS],
            "la": [float((asc.get("base_addition") or {}).get(k, 0)) for k in STATS],
            "lp": [status_tuple(x) for x in asc.get("status_bonuses") or []],
            "d": refinements, "p": potential_rows, "r": rules, "u": unlock_step,
        }

    for cid, character in service_roster.items():
        m = character.get("maxStats") or {}
        maximums[cid] = [float(m[k]["value"]) for k in ("Hp", "Attack", "Defense", "Speed")]
    missing = set(service_roster) - set(characters)
    if missing:
        raise ValueError("Personajes de maxStats ausentes del manifiesto: " + ", ".join(sorted(missing)))

    output = {"v": 2, "tiers": tiers, "chars": characters, "weapons": weapons,
              "defs": definitions, "series": series, "max": maximums}
    target = Path(out_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8") as fh:
        json.dump(output, fh, separators=(",", ":"), ensure_ascii=False)
    print(f"{out_path}: {len(characters)} personajes, {len(weapons)} armas, "
          f"{len(definitions)} definiciones, {len(series)} series")

if __name__ == "__main__":
    if len(sys.argv) < 5 or len(sys.argv) > 7:
        sys.exit(__doc__)
    main(*sys.argv[1:])
