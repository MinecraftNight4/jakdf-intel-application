#!/usr/bin/env python3
"""Genera public/calc.json: los datos MINIMOS para calcular stats en la Activity (el manifest_core.json pesa 5 MB).

Uso:  python scripts/build_calc.py <manifest_core.json> <manifest_profile_rank.json> [salida=public/calc.json]
Vuelve a ejecutarlo cuando el juego cambie (arma/personaje/unipart nuevos o cambios de stats). Solo biblioteca estandar.
Los maximos de `manifest_profile_rank.json` son la fuente de verdad: incluyen las restricciones individuales del personaje.
NO ejecutar un segundo calculo que sobrescriba esos valores con maximos teoricos de equipamiento.
Nivel 100 y nivel maximo 6 son fijos (como en manifest_profile_rank.json): el perfil no guarda nivel de personaje.
"""
import json
import sys

STATS = ("Hp", "Attack", "Defense")


def main(core_path, rank_path, out_path="public/calc.json"):
    core = json.load(open(core_path, encoding="utf-8"))
    T, C = core["tables"], core["characters"]
    rank = json.load(open(rank_path, encoding="utf-8"))["characters"]
    sb = {x["Id"]: x for x in T["StatusBonusTable"]}
    tiers = sorted(((int(x["LevelLimitBreak"]), int(x["MaxLevel"])) for x in T["CharacterLevelLimitTable"]))

    def bonus(ids, idx=0):
        out = []
        for i in ids:
            b = sb[i]
            vals = b["Values"]
            out.append([b["StatusType"], b["AttackAttribute"], vals[min(idx, len(vals) - 1)] / 100])
        return out

    chars = {}
    for cid, c in C.items():
        lbs = sorted(c["limitBreaks"], key=lambda r: r["LevelLimitBreak"])[:6]
        potentials = sorted(c.get("potentials") or [], key=lambda p: int(p.get("Step", 0)))
        rank_record = rank.get(cid) or {}
        # Las restricciones canonicas tambien vienen anidadas en cada maxStats del manifiesto de ranking.
        restrictions = [v.get("restrictions") or {} for v in (rank_record.get("maxStats") or {}).values()]
        weapon_allowed = all(r.get("weapon_allowed", True) for r in restrictions)
        uniparts_allowed = all(r.get("uniparts_allowed", True) for r in restrictions)
        rules = list(c.get("character_rule") or rank_record.get("character_rule") or [])
        if not weapon_allowed:
            rules.append("base_disable_weapon")
        if not uniparts_allowed:
            rules.append("base_disable_unipart")
        # Algunas versiones del manifiesto no incluyen character_rule ni restrictions.
        # En ese caso, la descripción pasiva es la fuente explícita de restricciones.
        passive_descriptions = " ".join((c.get("passive") or {}).get("descriptions_en", {}).values())
        if "cannot equip" in passive_descriptions.lower():
            lowered = passive_descriptions.lower()
            if "cannot equip weapons" in lowered:
                rules.append("base_disable_weapon")
            if "cannot equip uniparts" in lowered:
                rules.append("base_disable_unipart")
        weapon_type = c.get("combat", {}).get("weaponTypeId")
        if weapon_type is None or str(weapon_type).strip() == "":
            rules.append("base_disable_weapon")
        released = c.get("IsUniPartReleased", c.get("combat", {}).get("isUniPartReleased"))
        if released is False or (isinstance(released, str) and released.strip().lower() == "false"):
            rules.append("base_disable_unipart")
        unlock_step = next((int(p.get("Step", 0)) for p in potentials if p.get("ReleaseUniPart")), 0)
        if unlock_step:
            rules.append("potential_enable_unipart")
        rules = list(dict.fromkeys(rules))
        add = [sum(r["StatusAddition"][k] for r in lbs) for k in STATS]
        chars[cid] = {
            "t": c["combat"]["weaponTypeId"],
            "b": [c["combat"]["baseStats"][k] for k in STATS] + [c["combat"]["baseStats"]["Speed"]],
            "c": [c["growth"]["LevelCoefficients"][k] for k in STATS],
            "la": add,                                                            # suma de StatusAddition de los 6 niveles maximos
            "lp": [[b["type"], b["attribute"], b["value"]] for r in lbs for b in r.get("ResolvedStatusBonuses", [])],
            "d": [bonus(r["StatusBonusIds"]) for r in sorted(c["refinements"], key=lambda r: r["Value"])][:6],      # un grupo por dupe
            "p": [[[a["StatusType"], a["AttackAttribute"], a["Value"]] for a in p["StatusAdditions"]] for p in potentials],
            "r": rules, "u": unlock_step,
        }
    growth = {x["Id"]: x["LevelCoefficients"] for x in T["WeaponGrowthTable"]}
    amp = {x["Id"]: x["LevelCoefficients"] for x in T["WeaponAmplificationTable"]}
    llb = {}
    for x in T["WeaponLevelLimitBreakTable"]:
        llb.setdefault(x["WeaponId"], {})[int(x["LevelLimitBreak"])] = [x["StatusAddition"][k] for k in STATS]
    weapons = {}
    for w in T["WeaponTable"]:
        cum, run = [], [0, 0, 0]
        for tier in range(7):
            run = [run[i] + (llb.get(w["Id"], {}).get(tier, [0, 0, 0])[i] if tier else 0) for i in range(3)]
            cum.append(list(run))
        weapons[w["Id"]] = {
            "t": w["WeaponTypeId"], "r": int(w["Rarity"]), "s": [w["Status"][k] for k in STATS],
            "g": [growth[w["WeaponGrowthId"]][k] for k in STATS], "a": [amp[w["WeaponAmplificationId"]][k] for k in STATS],
            "l": cum,                                                              # suma acumulada de mejoras por nivel maximo (0..6)
            "f": [[sb[i]["StatusType"], sb[i]["AttackAttribute"], [v / 100 for v in sb[i]["Values"]]] for i in w["RefinementStatusBonusIds"]],
        }
    defs = {}
    for x in T["UniPartStatusBonusTable"]:
        defs[x["Id"]] = {"p": x["Position"], "t": x["StatusType"], "a": x["AttackAttribute"], "r": bool(x["IsRate"]),
                         "v": {r["Rarity"]: r["Values"] for r in x["Values"]}}
    series = {}
    for s in T["UniPartSeriesTable"]:
        series[s["Id"]] = {"m": int(s["IngredientItemIds"][-1]),                    # uuid del material en manifest_unipart.json
                           "s": [[sb[i]["StatusType"], sb[i]["AttackAttribute"], [v / 100 for v in sb[i]["Values"]]] for i in s["SetStatusBonusIds"]]}
    # No reconstruir máximos a partir de armas/uniparts genéricos: conservar exactamente los maxStats
    # publicados por el manifiesto, que ya reflejan las restricciones de cada personaje.
    maxes = {cid: [r["maxStats"][k]["value"] for k in ("Hp", "Attack", "Defense", "Speed")] for cid, r in rank.items()}
    out = {"v": 2, "tiers": tiers, "chars": chars, "weapons": weapons, "defs": defs, "series": series, "max": maxes}
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, separators=(",", ":"), ensure_ascii=False)
    print(f"{out_path}: {len(chars)} personajes, {len(weapons)} armas, {len(series)} series")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(*sys.argv[1:4])
