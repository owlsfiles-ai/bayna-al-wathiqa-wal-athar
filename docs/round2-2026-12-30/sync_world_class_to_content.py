#!/usr/bin/env python3
"""Sync the richer public (world-class 2026-12-30) data back into content/.

Direction: staging/web/data (+ world-class patch reports, cross-checked)
        -> a target content/ copy given on the command line.

Why: build-public-data.py generates the public site from content/ (the single
source of truth), but the world-class round patched staging/web/data directly
(apply_content_patches.py + upgrade_world_class.py), so the public data became
richer than content/.  Regenerating from content/ today would lose that work.
This script folds the public enrichment back into content/ so the next
regeneration starts from the richer state.

Merge rules (enrichment only, never lossy display transforms):
  * Private/unpublished content fields (topic lessons/sections/axes/stats/
    status/handout_status, programme ar_name_source, exam unit links, ...)
    are preserved and asserted unchanged.
  * An empty staging value never overwrites a non-empty content value
    (e.g. programme city cleared for display, sanitized urls, unit urls).
    Such skips are counted as warnings; --strict turns them into failures.
  * Non-proposed exams (official/private papers) are never touched and are
    asserted deep-equal before/after.  New staging exams are appended with
    is_proposed_model=True.
  * topic exam_ids is recomputed from the merged exam set (proposed models
    plus pre-existing links to exams that still exist); placeholder ids that
    resolve to no exam are dropped and reported.  The staging exam_ids are
    stale/truncated and are NOT copied.
  * Glossary: the canonical public glossary (397 terms) is written to
    content/glossary.json.  Per-topic study_aids.glossary (482 entries,
    461 unique terms) is synced from the topic shards as-is; the two are
    deliberately not conflated (see sync-report.md).
  * registry.json (unit-name registry) and languages.json, which exist only
    in the public data, are copied into content/.

Everything is computed and validated in memory first; on any conflict/loss
error nothing is written.  Idempotent: a second run reports zero changes.

Usage:
  sync_world_class_to_content.py TARGET_CONTENT_DIR [--data DIR]
      [--reports DIR] [--dry-run] [--strict]
      [--expect-topics N] [--expect-proposed-exams N]
      [--expect-programmes N] [--expect-glossary N]
      [--expect-glossary-original N]
Defaults for --data/--reports are resolved relative to this script
(../../staging/web/data and ../../reports/world-class-2026-12-30).
"""
import argparse
import collections
import copy
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

TOPIC_FIELDS = (
    "title", "title_en", "domain", "category", "national_code",
    "international_code", "semester_typical", "institutions_count",
    "countries_count", "period", "aliases", "map_ids",
    "official_axes", "core_bibliography", "course_handout", "study_aids",
    "learning_objectives", "verification", "verification_notes",
    "previous_word_count", "handout_level_ar", "review_status_ar",
)
EXAM_FIELDS = (
    "title", "topic_id", "module_id", "module_title", "semester", "session",
    "academic_year", "exam_kind", "model_format", "duration", "points_total",
    "content", "prompt", "correction_grid", "verification_status",
    "answer_status", "has_answer", "notice", "document_status_ar",
    "quote_verification",
)
PROG_FIELDS = (
    "institution", "institution_original", "label", "country_ar",
    "country_code", "country_en", "country_note_ar", "degree", "degree_ar",
    "level", "language", "catalogue_year", "source_type", "structure_notes_ar",
    "assessment_style_ar", "faculty_or_department",
    "faculty_or_department_ar", "reform", "module_count", "record_status",
    # derived/display fields materialised by upgrade_world_class.py; stored so
    # content/ can reproduce the public shards without re-deriving them
    "source_type_ar", "language_ar", "catalogue_year_ar", "status_ar",
    "unit_count", "partial", "needs_verification",
)


class Sync:
    def __init__(self, args):
        self.args = args
        self.errors = []
        self.warnings = collections.Counter()
        self.warning_examples = {}
        self.changes = collections.Counter()       # category -> entities changed
        self.field_changes = collections.Counter()  # "category.field" -> count
        self.files = {}  # path -> new object (only files that change)

    # ---------- helpers ----------
    def error(self, msg):
        self.errors.append(msg)

    def warn(self, kind, example=""):
        self.warnings[kind] += 1
        if example and kind not in self.warning_examples:
            self.warning_examples[kind] = example

    @staticmethod
    def load(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)

    @staticmethod
    def empty(v):
        return v is None or v == "" or v == [] or v == {}

    def set_field(self, cat, obj, key, value, ident=""):
        """Enrichment-only assignment. Returns True if changed."""
        if key not in obj and self.empty(value):
            return False
        if key in obj and obj[key] == value:
            return False
        if self.empty(value) and not self.empty(obj.get(key)):
            self.warn(f"{cat}.{key}: empty staging value kept content value",
                      f"{ident}: {obj.get(key)!r:.80}")
            return False
        obj[key] = copy.deepcopy(value)
        self.field_changes[f"{cat}.{key}"] += 1
        return True

    def union_list(self, cat, obj, key, staging_list, ident=""):
        """Union of two lists of JSON values, content order first."""
        cur = obj.get(key) or []
        seen = {json.dumps(x, ensure_ascii=False, sort_keys=True) for x in cur}
        merged = list(cur)
        removed = 0
        staging_keys = set()
        for x in staging_list or []:
            k = json.dumps(x, ensure_ascii=False, sort_keys=True)
            staging_keys.add(k)
            if k not in seen:
                merged.append(copy.deepcopy(x))
                seen.add(k)
        for x in cur:
            if json.dumps(x, ensure_ascii=False, sort_keys=True) not in staging_keys:
                removed += 1
        if removed and staging_list:
            # staging had a list but omitted content items (sanitization);
            # a missing/empty staging list is just "not published", no warn
            self.warn(f"{cat}.{key}: entities where staging dropped "
                      f"items (kept)", f"{ident} (-{removed})")
        if merged != cur:
            obj[key] = merged
            self.field_changes[f"{cat}.{key}"] += 1
            return True
        return False

    def queue(self, path, before, after):
        if before != after:
            self.files[path] = after
            return True
        return False

    # ---------- loading ----------
    def load_shards(self, data, prefix):
        out = {}
        for f in sorted(glob.glob(os.path.join(data, prefix + "*.json"))):
            ident = os.path.basename(f)[len(prefix):-len(".json")]
            obj = self.load(f)
            if obj.get("id") != ident:
                self.error(f"{f}: shard id {obj.get('id')!r} != filename id {ident!r}")
            if ident in out:
                self.error(f"duplicate staging shard id {ident}")
            out[ident] = obj
        return out

    def load_content_dir(self, target, sub):
        out = {}
        for f in sorted(glob.glob(os.path.join(target, sub, "*.json"))):
            ident = os.path.basename(f)[:-len(".json")]
            if ident == "index":
                continue
            out[ident] = self.load(f)
        return out

    # ---------- patch-report cross-checks ----------
    def check_patches(self, reports, staging_topics, staging_exams,
                      staging_glossary, new_exam_ids, content_exam_by_id):
        info = {}
        if not reports:
            return info
        if not os.path.isdir(reports):
            self.error(f"patch reports dir not found: {reports}")
            return info
        for name in ("content-thin-topics", "content-int-topics",
                     "content-morocco-core"):
            p = os.path.join(reports, name + ".json")
            if not os.path.exists(p):
                self.warn(f"patch file missing: {name}.json")
                continue
            topics = self.load(p).get("topics", {})
            info[name] = len(topics)
            for tid, patch in topics.items():
                if tid not in staging_topics:
                    self.error(f"{name}: topic {tid} has no staging shard")
                else:
                    missing = [k for k in patch if k not in staging_topics[tid]]
                    if missing:
                        self.error(f"{name}: {tid} patch keys absent from "
                                   f"staging shard: {missing}")
        p = os.path.join(reports, "content-exams-extra.json")
        if os.path.exists(p):
            extra = self.load(p).get("exams", [])
            info["content-exams-extra"] = len(extra)
            extra_ids = {e["id"] for e in extra}
            # every patch exam must be in staging, and either new to
            # content or already synced there as a proposed model
            # (the latter keeps re-runs idempotent)
            bad = sorted(i for i in extra_ids
                         if i not in staging_exams or
                         (i not in new_exam_ids and
                          (content_exam_by_id.get(i) or {}).get(
                              "is_proposed_model") is not True))
            if bad:
                self.error("content-exams-extra ids not in staging / not "
                           f"proposed in content: {bad}")
        p = os.path.join(reports, "content-glossary.json")
        if os.path.exists(p):
            g = self.load(p)
            info["content-glossary"] = len(g)
            if {x["term"].strip() for x in g} != {x["term"].strip()
                                                   for x in staging_glossary}:
                self.error("content-glossary patch terms != staging glossary terms")
        p = os.path.join(reports, "content-audit-patch.json")
        if os.path.exists(p):
            ops = self.load(p).get("operations", [])
            info["content-audit-patch operations"] = len(ops)
            info["audit op kinds"] = dict(collections.Counter(
                o.get("op") for o in ops))
            # apply_content_patches.py silently skips several op kinds/files;
            # surface that instead of assuming every op landed.
            skipped = sum(1 for o in ops if o.get("op") in
                          ("replace_by_selector", "flag_many"))
            if skipped:
                self.warn("audit ops skipped by apply_content_patches.py "
                          "(replace_by_selector/flag_many)", str(skipped))
                self.warnings["audit ops skipped by apply_content_patches.py "
                              "(replace_by_selector/flag_many)"] = skipped
        p = os.path.join(reports, "coverage-morocco.json")
        if os.path.exists(p):
            cov = self.load(p)
            info["coverage-morocco topics"] = len(cov.get("topics_non_int", []))
            unknown = [t.get("topic_id") for t in cov.get("topics_non_int", [])
                       if t.get("topic_id") not in staging_topics]
            if unknown:
                self.warn("coverage-morocco topic ids without staging shard",
                          ", ".join(map(str, unknown[:5])))
        return info

    # ---------- main ----------
    def run(self):
        a = self.args
        target, data = a.target, a.data
        if not os.path.isdir(os.path.join(target, "topics")):
            self.error(f"target does not look like a content/ dir: {target}")
            return self.finish({})
        if not os.path.isdir(data):
            self.error(f"staging data dir not found: {data}")
            return self.finish({})

        meta_path = os.path.join(data, "meta.json")
        meta = self.load(meta_path) if os.path.exists(meta_path) else {}
        generated = meta.get("generated") or "2026-12-30"

        s_topics = self.load_shards(data, "topic-")
        s_progs = self.load_shards(data, "programme-")
        s_exams = self.load_shards(data, "exam-")
        s_glossary = self.load(os.path.join(data, "glossary.json"))
        s_maps = self.load(os.path.join(data, "maps.json"))
        s_hist = self.load(os.path.join(data, "historical.json"))

        c_topics = self.load_content_dir(target, "topics")
        c_progs = self.load_content_dir(target, "programmes")
        exams_doc = self.load(os.path.join(target, "exams.json"))
        c_exams = exams_doc.get("exams", [])
        c_exam_by_id = {}
        for e in c_exams:
            if e["id"] in c_exam_by_id:
                self.error(f"duplicate content exam id {e['id']}")
            c_exam_by_id[e["id"]] = e
        non_proposed_before = {e["id"]: copy.deepcopy(e) for e in c_exams
                               if e.get("is_proposed_model") is not True}

        # ---- structural validation ----
        for label, staging, content in (("topic", s_topics, c_topics),
                                        ("programme", s_progs, c_progs)):
            for ident in sorted(set(content) - set(staging)):
                self.error(f"{label} {ident}: in content, no staging shard")
            for ident in sorted(set(staging) - set(content)):
                self.error(f"{label} {ident}: in staging, not in content "
                           "(refusing to invent private fields)")
        stats = meta.get("stats") or {}
        for key, actual in (("topics", len(s_topics)),
                            ("programmes", len(s_progs)),
                            ("exams", len(s_exams)),
                            ("glossary", len(s_glossary)),
                            ("maps", len(s_maps)),
                            ("historical", len(s_hist))):
            if key in stats and stats[key] != actual:
                self.error(f"meta.json stats.{key}={stats[key]} != shards {actual}")
        for eid, e in s_exams.items():
            if e.get("topic_id") not in c_topics:
                self.error(f"staging exam {eid}: unknown topic_id "
                           f"{e.get('topic_id')!r}")
            if eid in non_proposed_before:
                self.error(f"staging exam {eid} collides with a non-proposed "
                           "private exam; refusing to touch it")
        terms = [g.get("term", "").strip() for g in s_glossary]
        if len(terms) != len(set(terms)):
            self.error("staging glossary has duplicate terms")
        for g in s_glossary:
            if g.get("topic") not in c_topics:
                self.error(f"glossary term {g.get('term')!r}: unknown topic "
                           f"{g.get('topic')!r}")

        new_exam_ids = set(s_exams) - set(c_exam_by_id)
        patch_info = self.check_patches(a.reports, s_topics, s_exams,
                                        s_glossary, new_exam_ids,
                                        c_exam_by_id)
        if self.errors:
            return self.finish(patch_info)

        counts_before = {
            "topics": len(c_topics), "programmes": len(c_progs),
            "exams_total": len(c_exams),
            "exams_proposed": sum(1 for e in c_exams
                                  if e.get("is_proposed_model") is True),
            "exams_non_proposed": len(non_proposed_before),
            "handout_words": sum(((t.get("course_handout") or {})
                                  .get("word_count") or 0)
                                 for t in c_topics.values()),
            "self_test_questions": sum(
                len((t.get("study_aids") or {}).get("self_test") or [])
                for t in c_topics.values()),
            "topic_glossary_entries": sum(
                len((t.get("study_aids") or {}).get("glossary") or [])
                for t in c_topics.values()),
        }

        # ---- exams first (topic exam_ids depends on the merged set) ----
        merged_exams = []
        for e in c_exams:
            e = copy.deepcopy(e)
            if e.get("is_proposed_model") is True and e["id"] in s_exams:
                s = s_exams[e["id"]]
                changed = False
                for k in EXAM_FIELDS:
                    if k in s:
                        changed |= self.set_field("exam", e, k, s[k], e["id"])
                if "sources" in s:
                    changed |= self.union_list("exam", e, "sources",
                                               s["sources"], e["id"])
                # verified_answer: merge sub-fields, keep private ones
                # (verification_grade was stripped for display in staging)
                sva = s.get("verified_answer")
                if isinstance(sva, dict):
                    cva = e.get("verified_answer")
                    if isinstance(cva, str):
                        cva = {"body": cva}
                    elif not isinstance(cva, dict):
                        cva = {}
                    for k, v in sva.items():
                        if k == "sources":
                            changed |= self.union_list(
                                "exam.verified_answer", cva, "sources", v,
                                e["id"])
                        else:
                            changed |= self.set_field(
                                "exam.verified_answer", cva, k, v, e["id"])
                    if e.get("verified_answer") != cva:
                        e["verified_answer"] = cva
                        changed = True
                if changed:
                    self.changes["exams_updated"] += 1
            merged_exams.append(e)

        exams_index_path = os.path.join(data, "exams-index.json")
        index_order = [x["id"] for x in self.load(exams_index_path)] \
            if os.path.exists(exams_index_path) else sorted(new_exam_ids)
        for eid in [i for i in index_order if i in new_exam_ids] + \
                   sorted(new_exam_ids - set(index_order)):
            e = copy.deepcopy(s_exams[eid])
            e["is_proposed_model"] = True
            e.setdefault("points_total", 20)
            if (e.get("verified_answer") or {}).get("body"):
                e.setdefault("has_answer", True)
            e["origin"] = "world-class-2026-12-30/content-exams-extra.json"
            merged_exams.append(e)
            self.changes["exams_added"] += 1

        proposed_by_topic = collections.defaultdict(list)
        for e in merged_exams:
            if e.get("is_proposed_model") is True:
                proposed_by_topic[e.get("topic_id")].append(e["id"])
        merged_ids = {e["id"] for e in merged_exams}

        new_exams_doc = copy.deepcopy(exams_doc)
        new_exams_doc["exams"] = merged_exams
        new_exams_doc["total_exams"] = len(merged_exams)
        new_exams_doc["stats"] = {
            "total_entries": len(merged_exams),
            "proposed_models": sum(1 for e in merged_exams
                                   if e.get("is_proposed_model") is True),
            "non_proposed_private_only": len(non_proposed_before),
        }
        new_exams_doc["updated_at"] = generated
        if self.queue(os.path.join(target, "exams.json"),
                      exams_doc, new_exams_doc):
            self.changes["files"] += 1

        # ---- topics ----
        for tid, before in sorted(c_topics.items()):
            t = copy.deepcopy(before)
            s = s_topics[tid]
            private_keys = set(before) - set(s) - {"exam_ids", "stats",
                                                   "updated_at"}
            for k in TOPIC_FIELDS:
                if k in s:
                    self.set_field("topic", t, k, s[k], tid)
            if "sources" in s or "sources" in t:
                self.union_list("topic", t, "sources", s.get("sources"), tid)
                if "drive-source/" in json.dumps(t.get("sources"),
                                                  ensure_ascii=False):
                    self.warn("topic.sources contains private drive-source/ "
                              "paths (also present in public shard)", tid)
            if s.get("updated_at") and str(s["updated_at"]) > \
                    str(t.get("updated_at") or ""):
                self.set_field("topic", t, "updated_at", s["updated_at"], tid)
            # exam_ids: proposed models for the topic + surviving old links
            ids = list(proposed_by_topic.get(tid, []))
            for old in before.get("exam_ids") or []:
                if old in merged_ids and old not in ids:
                    ids.append(old)
                elif old not in merged_ids:
                    self.warn("topic.exam_ids placeholder dropped "
                              "(no such exam)", f"{tid}: {old}")
            if t.get("exam_ids") != ids:
                t["exam_ids"] = ids
                self.field_changes["topic.exam_ids"] += 1
            if isinstance(t.get("stats"), dict):
                wc = (t.get("course_handout") or {}).get("word_count")
                if wc is not None:
                    self.set_field("topic.stats", t["stats"],
                                   "handout_words", wc, tid)
                self.set_field("topic.stats", t["stats"], "exams_count",
                               len(ids), tid)
            for k in private_keys:
                if t.get(k) != before.get(k):
                    self.error(f"topic {tid}: private field {k} changed")
            if self.queue(os.path.join(target, "topics", tid + ".json"),
                          before, t):
                self.changes["topics_updated"] += 1
                self.changes["files"] += 1

        # ---- programmes ----
        for pid, before in sorted(c_progs.items()):
            p = copy.deepcopy(before)
            s = s_progs[pid]
            for k in PROG_FIELDS:
                if k in s:
                    self.set_field("programme", p, k, s[k], pid)
            self.set_field("programme", p, "city", s.get("city"), pid)
            if "urls" in s or "urls" in p:
                self.union_list("programme", p, "urls", s.get("urls"), pid)
            # semesters: content is {label: [units]}, staging is
            # [{label, units}]; merge unit type_ar by position, verifying
            # identity, preserving private unit fields (ar_name_source, url)
            c_sems = p.get("semesters")
            if isinstance(c_sems, dict):
                s_sems = {x.get("label"): x.get("units") or []
                          for x in s.get("semesters") or []
                          if isinstance(x, dict)}
                if set(c_sems) != set(s_sems):
                    self.error(f"programme {pid}: semester labels differ "
                               f"content={sorted(c_sems)} staging={sorted(s_sems)}")
                for label, units in c_sems.items():
                    s_units = s_sems.get(label, [])
                    if len(units) != len(s_units):
                        self.error(f"programme {pid} [{label}]: unit count "
                                   f"{len(units)} != staging {len(s_units)}")
                        continue
                    for u, su in zip(units, s_units):
                        if (u.get("module_id") or u.get("code")) != \
                                (su.get("module_id") or su.get("code")):
                            self.error(f"programme {pid} [{label}]: unit "
                                       f"identity mismatch {u.get('code')} "
                                       f"!= {su.get('code')}")
                            continue
                        if "type_ar" in su:
                            self.set_field("programme.unit", u, "type_ar",
                                           su["type_ar"], pid)
                        if su.get("url") != u.get("url"):
                            self.warn("programme.unit.url sanitized in "
                                      "staging, kept content url", pid)
            elif c_sems != s.get("semesters"):
                self.warn("programme.semesters non-dict form left as-is", pid)
            if self.queue(os.path.join(target, "programmes", pid + ".json"),
                          before, p):
                self.changes["programmes_updated"] += 1
                self.changes["files"] += 1

        # ---- maps / historical ----
        maps_path = os.path.join(target, "maps.json")
        maps_doc = self.load(maps_path)
        s_map_by_id = {m["id"]: m for m in s_maps}
        if {m["id"] for m in maps_doc.get("maps", [])} != set(s_map_by_id):
            self.error("maps.json ids != staging maps ids")
        new_maps = copy.deepcopy(maps_doc)
        for m in new_maps.get("maps", []):
            s = s_map_by_id.get(m["id"], {})
            for k, v in s.items():
                self.set_field("map", m, k, v, m["id"])
        if self.queue(maps_path, maps_doc, new_maps):
            self.changes["maps_updated"] += 1
            self.changes["files"] += 1

        hist_path = os.path.join(target, "historical-curricula.json")
        hist_doc = self.load(hist_path)
        s_hist_by_id = {h["id"]: h for h in s_hist}
        if {h["id"] for h in hist_doc.get("items", [])} != set(s_hist_by_id):
            self.error("historical-curricula ids != staging historical ids")
        new_hist = copy.deepcopy(hist_doc)
        for h in new_hist.get("items", []):
            s = s_hist_by_id.get(h["id"], {})
            for k, v in s.items():
                if k == "modules":
                    continue  # staging strips ar_name_source; keep content
                if k == "urls":
                    self.union_list("historical", h, "urls", v, h["id"])
                else:
                    self.set_field("historical", h, k, v, h["id"])
        new_hist["total"] = len(new_hist.get("items", []))
        if self.queue(hist_path, hist_doc, new_hist):
            self.changes["historical_updated"] += 1
            self.changes["files"] += 1

        # ---- glossary / registry / languages (new content files) ----
        glossary_doc = {
            "generated_at": generated,
            "total": len(s_glossary),
            "with_original": sum(1 for g in s_glossary if g.get("original")),
            "note": ("المعجم القانوني للمنصة (من جولة world-class "
                     "2026-12-30). يختلف عن study_aids.glossary داخل "
                     "المواضيع (إدخالات لكل موضوع قد تتكرر)؛ مولّد العام "
                     "يجب أن يفضّل هذا الملف."),
            "terms": s_glossary,
        }
        gpath = os.path.join(target, "glossary.json")
        before = self.load(gpath) if os.path.exists(gpath) else None
        if self.queue(gpath, before, glossary_doc):
            self.changes["glossary_written"] += 1
            self.changes["files"] += 1

        for name in ("registry.json", "languages.json"):
            spath = os.path.join(data, name)
            if not os.path.exists(spath):
                self.warn(f"staging {name} absent; not synced")
                continue
            doc = self.load(spath)
            if name == "languages.json":
                for lang in doc.get("languages", []):
                    if lang.get("code") == "ar" and "571" in \
                            str(lang.get("coverage", "")):
                        lang["coverage"] = (
                            f"{len(c_topics)} موضوعًا و"
                            f"{new_exams_doc['stats']['proposed_models']} "
                            f"نموذجًا و{len(c_progs)} برنامجًا")
                        self.warn("languages.json Arabic coverage count was "
                                  "stale (571), corrected", lang["coverage"])
            tpath = os.path.join(target, name)
            before = self.load(tpath) if os.path.exists(tpath) else None
            if self.queue(tpath, before, doc):
                self.changes[name.replace(".json", "_written")] += 1
                self.changes["files"] += 1

        # ---- indexes ----
        self.sync_topics_index(target, generated, proposed_by_topic)
        self.sync_programmes_index(target, generated, s_progs)

        # ---- final assertions ----
        for e in merged_exams:
            if e["id"] in non_proposed_before and \
                    e != non_proposed_before[e["id"]]:
                self.error(f"non-proposed exam {e['id']} was modified")
        counts_after = {
            "topics": len(c_topics), "programmes": len(c_progs),
            "exams_total": len(merged_exams),
            "exams_proposed": new_exams_doc["stats"]["proposed_models"],
            "exams_non_proposed": len(non_proposed_before),
            "glossary": len(s_glossary),
            "glossary_with_original": glossary_doc["with_original"],
            "maps": len(s_maps), "historical": len(s_hist),
            "registry_units": len((self.load(os.path.join(data, "registry.json"))
                                   .get("units", []))
                                  if os.path.exists(os.path.join(
                                      data, "registry.json")) else []),
            "languages": len((self.load(os.path.join(data, "languages.json"))
                              .get("languages", []))
                             if os.path.exists(os.path.join(
                                 data, "languages.json")) else []),
            "handout_words": sum(((t.get("course_handout") or {})
                                  .get("word_count") or 0)
                                 for t in s_topics.values()),
            "self_test_questions": sum(
                len((t.get("study_aids") or {}).get("self_test") or [])
                for t in s_topics.values()),
            "topic_glossary_entries": sum(
                len((t.get("study_aids") or {}).get("glossary") or [])
                for t in s_topics.values()),
        }
        for label, expected, actual in (
                ("topics", a.expect_topics, counts_after["topics"]),
                ("proposed exams", a.expect_proposed_exams,
                 counts_after["exams_proposed"]),
                ("programmes", a.expect_programmes,
                 counts_after["programmes"]),
                ("glossary", a.expect_glossary, counts_after["glossary"]),
                ("glossary with original", a.expect_glossary_original,
                 counts_after["glossary_with_original"])):
            if expected and expected != actual:
                self.error(f"expected {label}={expected}, got {actual}")

        report = {"before": counts_before, "after": counts_after,
                  "patches": patch_info}
        return self.finish(report)

    def sync_topics_index(self, target, generated, proposed_by_topic):
        path = os.path.join(target, "topics", "index.json")
        before = self.load(path)
        doc = copy.deepcopy(before)
        merged = {os.path.basename(p)[:-5]: obj for p, obj in self.files.items()
                  if os.path.dirname(p).endswith("topics")}
        for entry in doc.get("topics", []):
            tid = entry["id"]
            t = merged.get(tid)
            if t is None:
                t = self.load(os.path.join(target, "topics", tid + ".json"))
            wc = (t.get("course_handout") or {}).get("word_count")
            if wc is not None:
                self.set_field("topics_index", entry, "word_count", wc, tid)
                self.set_field("topics_index", entry, "has_handout",
                               wc >= 120, tid)
            self.set_field("topics_index", entry, "exam_count",
                           len(t.get("exam_ids") or []), tid)
            if t.get("handout_level_ar"):
                self.set_field("topics_index", entry, "handout_level_ar",
                               t["handout_level_ar"], tid)
            if isinstance(entry.get("stats"), dict) and wc is not None:
                self.set_field("topics_index.stats", entry["stats"],
                               "handout_words", wc, tid)
        doc["total_topics"] = len(doc.get("topics", []))
        doc["updated_at"] = generated
        if self.queue(path, before, doc):
            self.changes["topics_index_updated"] += 1
            self.changes["files"] += 1

    def sync_programmes_index(self, target, generated, s_progs):
        path = os.path.join(target, "programmes", "index.json")
        before = self.load(path)
        doc = copy.deepcopy(before)
        for entry in doc.get("programmes", []):
            s = s_progs.get(entry["id"], {})
            for k in ("institution", "label", "country_ar", "country_code",
                      "country_en", "source_type", "partial",
                      "needs_verification", "status_ar", "unit_count"):
                if k in s:
                    self.set_field("programmes_index", entry, k, s[k],
                                   entry["id"])
            # city: staging clears it when it equals the country; keep ours
            self.set_field("programmes_index", entry, "city",
                           s.get("city"), entry["id"])
        doc["total_programmes"] = len(doc.get("programmes", []))
        doc["updated_at"] = generated
        if self.queue(path, before, doc):
            self.changes["programmes_index_updated"] += 1
            self.changes["files"] += 1

    # ---------- output ----------
    def finish(self, report):
        a = self.args
        print("== sync_world_class_to_content ==")
        print(f"target : {a.target}")
        print(f"data   : {a.data}")
        print(f"reports: {a.reports}")
        if report.get("before"):
            print(f"before : {report['before']}")
            print(f"after  : {report['after']}")
        if report.get("patches"):
            print(f"patch cross-checks: {report['patches']}")
        print(f"changes: {dict(sorted(self.changes.items()))}")
        if self.field_changes:
            print("field changes:")
            for k, v in sorted(self.field_changes.items()):
                print(f"  {k}: {v}")
        if self.warnings:
            print("warnings (lossy staging transforms kept content value, "
                  "or items to review):")
            for k, v in sorted(self.warnings.items()):
                ex = self.warning_examples.get(k, "")
                print(f"  [{v}] {k}" + (f"  e.g. {ex}" if ex else ""))
        if self.errors:
            print("ERRORS (nothing written):")
            for e in self.errors:
                print(f"  - {e}")
            return 2
        if a.strict and self.warnings:
            print("STRICT: warnings present, nothing written.")
            return 3
        if a.dry_run:
            print(f"dry-run: {len(self.files)} file(s) would be written.")
            return 0
        for path, obj in sorted(self.files.items()):
            tmp = path + ".tmp-sync"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(obj, f, ensure_ascii=False, indent=1)
                f.write("\n")
            os.replace(tmp, path)
        print(f"wrote {len(self.files)} file(s).")
        return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("target", help="target content/ directory (a copy)")
    ap.add_argument("--data", default=os.path.join(ROOT, "staging", "web",
                                                   "data"),
                    help="public data dir (staging/web/data)")
    ap.add_argument("--reports",
                    default=os.path.join(ROOT, "reports",
                                         "world-class-2026-12-30"),
                    help="world-class patch reports dir ('' to skip)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--strict", action="store_true",
                    help="fail (write nothing) if any warning occurs")
    ap.add_argument("--expect-topics", type=int, default=79)
    ap.add_argument("--expect-proposed-exams", type=int, default=632)
    ap.add_argument("--expect-programmes", type=int, default=254)
    ap.add_argument("--expect-glossary", type=int, default=397)
    ap.add_argument("--expect-glossary-original", type=int, default=392)
    args = ap.parse_args(argv)
    args.target = os.path.abspath(args.target)
    args.data = os.path.abspath(args.data)
    args.reports = os.path.abspath(args.reports) if args.reports else ""
    return Sync(args).run()


if __name__ == "__main__":
    sys.exit(main())
