#!/usr/bin/env python3
"""V12.1 content restructure.

Applies the V12.1 compact-layout decision to the EN and ZH source trees so both
language trees keep an identical shape:

  home : logo strip -> compact ecosystem strip (moved next to the closing band)
         teams preview (6 cards) -> compact country band (one row)
  ai   : ai-areas + ai-pathway -> single `ai-lab` block (diagram + 5 steps +
         one expandable detail panel); responsible-AI cards -> principle bar
  about: mission cards -> two-column duo; values cards -> principle bar;
         AI-native cards -> inline notes row

No editorial copy is rewritten: every existing title/body string is carried over
verbatim, and only section `kind` values, ordering and grouping change.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'src', 'content', 'v10')

EN_LABELS = {
    'labels': ['Access', 'Learning', 'Research', 'Entrepreneurship', 'Exchange', 'Community'],
    'ringCenter': ['Youth', 'at the centre.'],
    'ariaLabel': 'Youth at the centre of six AI priorities',
}
ZH_LABELS = {
    'labels': ['能力接入', '学习', '研究', '创业', '交流', '社区'],
    'ringCenter': ['青年', '始终为核心'],
    'ariaLabel': '以青年为中心的六大 AI 方向',
}


def find(sections, sid):
    for sec in sections:
        if sec['id'] == sid:
            return sec
    raise KeyError(sid)


def reorder(sections, order):
    by_id = {s['id']: s for s in sections}
    return [by_id[sid] for sid in order]


def restructure(doc, is_zh):
    pages = doc['pages']
    labels = ZH_LABELS if is_zh else EN_LABELS

    # ---------------------------------------------------------------- home
    home = pages['home']['sections']
    logos = find(home, 'home-logos')
    logos['kind'] = 'ecosystem-strip'
    logos.pop('title', None)
    logos.pop('lead', None)

    teams = find(home, 'home-teams')
    teams['kind'] = 'teams-band'
    teams['limit'] = 6

    pages['home']['sections'] = reorder(
        home,
        [
            'home-hero',
            'home-metrics',
            'participation-pathways',
            'home-network',
            'home-teams',
            'home-action',
            'home-ai',
            'home-logos',
            'closing',
        ],
    )

    # ------------------------------------------------------------------ ai
    ai = pages['ai']['sections']
    areas = find(ai, 'ai-areas')
    pathway = find(ai, 'ai-pathway')
    areas['kind'] = 'ai-lab'
    areas['centre'] = '全球青年协作' if is_zh else 'Global youth collaboration'
    areas['steps'] = pathway['items']
    if pathway.get('eyebrow') and not areas.get('stepsEyebrow'):
        areas['stepsEyebrow'] = pathway['eyebrow']
    hero = find(ai, 'ai-hero')
    hero.update(labels)

    responsible = find(ai, 'ai-responsible')
    responsible['kind'] = 'principles-bar'

    pages['ai']['sections'] = [s for s in ai if s['id'] != 'ai-pathway']

    # --------------------------------------------------------------- about
    about = pages['about']['sections']
    find(about, 'about-mission')['kind'] = 'duo'
    find(about, 'about-values')['kind'] = 'principles-bar'
    find(about, 'about-ai-native')['kind'] = 'notes-row'

    return doc


def main():
    for name, is_zh in (('en.json', False), ('zh.json', True)):
        path = os.path.join(CONTENT, name)
        with open(path, encoding='utf-8') as fh:
            doc = json.load(fh)
        restructure(doc, is_zh)
        with open(path, 'w', encoding='utf-8') as fh:
            json.dump(doc, fh, ensure_ascii=False, indent=2)
            fh.write('\n')
        print('rewrote', path)


if __name__ == '__main__':
    main()
