#!/usr/bin/env python3
"""V12.1 locale builder.

Builds full FR / DE / RU content trees from the English source tree.

Translation precedence (first hit wins):
  1. hand-reviewed strings already present in the current V12 overlay
     (src/content/v12/locales/{fr,de,ru}.json)
  2. V12.1 delivery-pack dictionaries (i18n/exact-source-map.json,
     i18n/dictionary.fr.json, i18n/baseline-path-patch.json)
  3. supplements below (UI micro-copy, preview badges, alt text, AI diagram
     labels, page-level labels the pack left in English)
  4. path overrides for labels that would collide on a plain English-key lookup

Fields that are identifiers, URLs, e-mails or internal enumerations are never
translated. Any visible copy still left in English is written to
V12.1_未命中翻译清单.json so QA reports it instead of hiding it.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG = os.environ.get('V121_PKG', os.path.join(ROOT, '..', '..', '..', 'temp', 'v121_pkg'))
CONTENT_DIR = os.path.join(ROOT, 'src', 'content')
EN_PATH = os.path.join(CONTENT_DIR, 'v10', 'en.json')
LOCALE_DIR = os.path.join(CONTENT_DIR, 'v12', 'locales')
if not os.path.isdir(PKG):
    PKG = os.environ.get('V121_PKG', '')

SKIP_KEYS = {
    'id', 'ids', 'kind', 'style', 'href', 'image', 'asset', 'icon', 'dataSource', 'version',
    'authoredAt', 'name_zh', 'url', 'email', 'mode', 'imageAlt', 'sourceUrl', 'status',
    'iso2', 'code', 'type', 'lat', 'lon', 'sortOrder', 'limit', 'perCountry', 'htmlLang',
    'lang', 'label_locale', 'regionId', 'memberId', 'flag', 'stage', 'publish', 'visual',
    'partnerIds', 'layout', 'locales', 'sourceLabel', 'relationshipId', 'themeIds', 'metricKey',
    'route', 'wordmark', 'caseId', 'route',
}

# Values that are e-mail addresses / routes / wordmarks never need translation.
SKIP_VALUE_RE = re.compile(r'^[^@\s]+@[^@\s]+$|^/[a-z0-9/_-]*$|^YOUTH$')

KEEP_AS_IS = {
    'Singapore Youth Community',
    'SYC',
    'SYC AI Lab',
    'YOUTH UNI',
    'Singapore',
    'Global Youth Town Development Center, Qiandao Lake Alpha City',
    'Zhejiang Zhongshu Engine',
    '简体中文',
}

SUPPLEMENT = {
    # ---- preview / roster disclosure
    'Sample profiles · preview': ('Profils d’exemple · aperçu', 'Beispielprofile · Vorschau', 'Примерные профили · предпросмотр'),
    'Names and roles below are sample profiles supplied for layout review. They are not confirmed appointments, offices or representatives.':
        ('Les noms et fonctions ci-dessous sont des profils d’exemple fournis pour la revue de mise en page. Ils ne constituent pas des nominations, des bureaux ou des représentants confirmés.',
         'Die folgenden Namen und Funktionen sind Beispielprofile für die Layout-Prüfung. Sie sind keine bestätigten Ernennungen, Büros oder Vertretungen.',
         'Указанные ниже имена и должности — примерные профили для проверки макета. Они не являются подтверждёнными назначениями, офисами или представителями.'),
    'Preview roster: {profiles} sample profiles across {teams} countries. {missing} countries are awaiting organisation-supplied names.':
        ('Liste d’aperçu : {profiles} profils d’exemple dans {teams} pays. {missing} pays attendent des noms fournis par l’organisation.',
         'Vorschau-Liste: {profiles} Beispielprofile in {teams} Ländern. {missing} Länder warten auf Namen aus der Organisation.',
         'Предварительный список: {profiles} примерных профилей в {teams} странах. {missing} стран ожидают имён от организации.'),
    'Team profiles pending': ('Profils d’équipe en attente', 'Teamprofile ausstehend', 'Профили команды в ожидании'),
    '{count} sample profiles': ('{count} profils d’exemple', '{count} Beispielprofile', 'Примерных профилей: {count}'),
    'Team profiles': ('Profils d’équipe', 'Teamprofile', 'Профили команд'),
    '{count} countries with sample profiles': ('{count} pays avec profils d’exemple', '{count} Länder mit Beispielprofilen', 'Стран с примерными профилями: {count}'),
    'Ecosystem platforms. Listing a platform does not imply a new partnership.':
        ('Plateformes de l’écosystème. Leur mention n’implique pas un nouveau partenariat.',
         'Ökosystem-Plattformen. Eine Nennung bedeutet keine neue Partnerschaft.',
         'Платформы экосистемы. Упоминание платформы не означает нового партнёрства.'),
    # ---- shared UI micro-copy
    'Menu': ('Menu', 'Menü', 'Меню'),
    'Source': ('Source', 'Quelle', 'Источник'),
    'Date': ('Date', 'Datum', 'Дата'),
    'Collaboration': ('Collaboration', 'Zusammenarbeit', 'Сотрудничество'),
    'Illustration': ('Illustration', 'Illustration', 'Иллюстрация'),
    'English': ('English', 'English', 'English'),
    'Show details': ('Voir le détail', 'Details anzeigen', 'Подробнее'),
    'Hide details': ('Masquer le détail', 'Details ausblenden', 'Скрыть подробности'),
    # ---- navigation / regions
    'Initiatives': ('Initiatives', 'Initiativen', 'Инициативы'),
    'Contact': ('Contact', 'Kontakt', 'Контакты'),
    'Europe': ('Europe', 'Europa', 'Европа'),
    # ---- home sections
    'Part of a wider youth ecosystem.': ('Au sein d’un écosystème jeunesse plus large.', 'Teil eines grösseren Jugend-Ökosystems.', 'Часть более широкой экосистемы для молодёжи.'),
    'Platforms and programmes connected to SYC.': ('Plateformes et programmes liés à SYC.', 'Plattformen und Programme im Umfeld von SYC.', 'Платформы и программы, связанные с SYC.'),
    '03 / Our people': ('03 / Nos équipes', '03 / Unsere Teams', '03 / Наши команды'),
    'Country teams, in place.': ('Des équipes pays déjà en place.', 'Länderteams vor Ort.', 'Страновые команды на местах.'),
    'A first look at the people behind the network.': ('Un premier regard sur les personnes derrière le réseau.', 'Ein erster Blick auf die Menschen hinter dem Netzwerk.', 'Первый взгляд на людей, стоящих за сетью.'),
    '04 / SYC in action': ('04 / SYC en action', '04 / SYC in Aktion', '04 / SYC в действии'),
    '05 / Youth & AI': ('05 / Jeunesse & IA', '05 / Jugend & KI', '05 / Молодёжь и ИИ'),
    # ---- alt text
    'Young people in conversation outdoors': ('Jeunes échangeant en extérieur', 'Junge Menschen im Gespräch im Freien', 'Молодые люди беседуют на открытом воздухе'),
    'Representative photography · not an SYC event': ('Photographie d’illustration · ne représente pas un événement SYC', 'Repräsentative Fotografie · kein SYC-Event', 'Иллюстративная фотография · не мероприятие SYC'),
    'A diverse team collaborating outdoors': ('Une équipe diverse collaborant en extérieur', 'Ein diverses Team bei der Zusammenarbeit im Freien', 'Разнообразная команда работает вместе на улице'),
    'Young people collaborating with laptops': ('Jeunes collaborant sur ordinateurs portables', 'Junge Menschen arbeiten gemeinsam an Laptops', 'Молодые люди работают вместе за ноутбуками'),
    'A group working together on a shared project': ('Un groupe travaillant sur un projet commun', 'Eine Gruppe bei der Arbeit an einem gemeinsamen Projekt', 'Группа работает над общим проектом'),
    'A roundtable discussion between institutions': ('Une table ronde entre institutions', 'Ein Roundtable zwischen Institutionen', 'Круглый стол между институтами'),
    # ---- about
    'Who we are': ('Qui nous sommes', 'Wer wir sind', 'Кто мы'),
    'Opportunity': ('Opportunité', 'Chance', 'Возможности'),
    'Connection': ('Connexion', 'Verbindung', 'Связи'),
    'Contribution': ('Contribution', 'Beitrag', 'Вклад'),
    # ---- contact form
    'Organisation (optional)': ('Organisation (facultatif)', 'Organisation (optional)', 'Организация (необязательно)'),
    'Message': ('Message', 'Nachricht', 'Сообщение'),
    'name@example.com': ('nom@exemple.com', 'name@beispiel.de', 'name@example.com'),
    # ---- seo
    'Contact | Singapore Youth Community': ('Contact | Singapore Youth Community', 'Kontakt | Singapore Youth Community', 'Контакты | Singapore Youth Community'),
}

# Path-scoped overrides (used where the English value is a short word that also
# occurs elsewhere, e.g. the AI diagram ring labels).
PATH_OVERRIDES = [
    (('ai-areas', 'centre'), {
        'fr': 'Collaboration mondiale des jeunes',
        'de': 'Globale Zusammenarbeit junger Menschen',
        'ru': 'Глобальное сотрудничество молодёжи',
    }),
    (('ai-hero', 'labels'), {
        'fr': ['Accès', 'Apprentissage', 'Recherche', 'Entrepreneuriat', 'Échanges', 'Communautés'],
        'de': ['Zugang', 'Lernen', 'Forschung', 'Unternehmertum', 'Austausch', 'Gemeinschaften'],
        'ru': ['Доступ', 'Обучение', 'Исследования', 'Предпринимательство', 'Обмен', 'Сообщества'],
    }),
    (('ai-hero', 'ringCenter'), {
        'fr': ['La jeunesse', 'au centre.'],
        'de': ['Jugend', 'im Zentrum.'],
        'ru': ['Молодёжь', 'в центре.'],
    }),
    (('ai-hero', 'ariaLabel'), {
        'fr': 'La jeunesse au centre de six priorités d’IA',
        'de': 'Jugend im Zentrum von sechs KI-Schwerpunkten',
        'ru': 'Молодёжь в центре шести направлений ИИ',
    }),
]

LANGS = ('fr', 'de', 'ru')
TEXT_RE = re.compile(r'[A-Za-z]{2,}')

EN = None


def load(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def get_at(tree, path):
    node = tree
    for step in path:
        if isinstance(node, dict):
            if step not in node:
                return None
            node = node[step]
        elif isinstance(node, list):
            if not isinstance(step, int) or step >= len(node):
                return None
            node = node[step]
        else:
            return None
    return node


def walk(node, path=(), key=''):
    if isinstance(node, dict):
        for k, v in node.items():
            yield from walk(v, path + (k,), k)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk(v, path + (i,), key)
    elif isinstance(node, str):
        yield path, key, node


def is_copy_key(key):
    return key not in SKIP_KEYS


def collect_overlay_map(lang):
    """Strings already reviewed in the current V12 overlay, aligned by path to EN."""
    overlay = load(os.path.join(LOCALE_DIR, f'{lang}.json'))
    mapping = {}
    for path, _key, value in walk(overlay):
        en_value = get_at(EN, path)
        if isinstance(en_value, str) and en_value.strip() and isinstance(value, str) and value.strip():
            mapping[en_value] = value
    return mapping


def build(lang):
    maps = {}
    for source, triple in SUPPLEMENT.items():
        maps[source] = {'fr': triple[0], 'de': triple[1], 'ru': triple[2]}[lang]

    exact = load(os.path.join(PKG, 'i18n', 'exact-source-map.json'))
    for source, entry in exact.items():
        value = entry.get(lang)
        if value:
            maps.setdefault(source, value)
    if lang == 'fr':
        for source, value in load(os.path.join(PKG, 'i18n', 'dictionary.fr.json')).items():
            if value:
                maps.setdefault(source, value)
    for row in load(os.path.join(PKG, 'i18n', 'baseline-path-patch.json')):
        if row.get('source') and row.get(lang):
            maps.setdefault(row['source'], row[lang])

    for source, value in collect_overlay_map(lang).items():
        maps[source] = value

    tree = convert(EN, maps, lang)
    covered = apply_path_overrides(tree, lang)
    return tree, covered, maps


def apply_path_overrides(tree, lang):
    covered = set()
    for sections in (tree.get('pages') or {}).values():
        for section in sections.get('sections', []):
            sid = section.get('id')
            for (target_id, field), per_lang in PATH_OVERRIDES:
                if sid == target_id and field in section:
                    section[field] = per_lang[lang]
                    covered.add(f'pages/{sid}/{field}')
    return covered


def convert(node, maps, lang):
    if isinstance(node, dict):
        return {k: convert(v, maps, lang) for k, v in node.items()}
    if isinstance(node, list):
        return [convert(v, maps, lang) for v in node]
    if isinstance(node, str):
        return maps.get(node, node)
    return node


def audit(node, missing, maps, covered, path=(), key=''):
    if isinstance(node, dict):
        for k, v in node.items():
            audit(v, missing, maps, covered, path + (k,), k)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            audit(v, missing, maps, covered, path + (i,), key)
    elif isinstance(node, str):
        if not is_copy_key(key):
            return
        en_value = get_at(EN, path)
        if not isinstance(en_value, str) or not TEXT_RE.search(en_value):
            return
        if en_value in KEEP_AS_IS or SKIP_VALUE_RE.search(en_value):
            return
        dotted = '/'.join(str(p) for p in path)
        if any(c.endswith(dotted.split('/', 1)[-1]) for c in covered):
            return
        if en_value in maps:
            return
        if node == en_value:
            missing.append({'path': dotted, 'english': en_value})


def main():
    global EN
    if not os.path.isdir(PKG):
        print(f'V12.1 pack not found: {PKG}', file=sys.stderr)
        return 1
    EN = load(EN_PATH)

    report = {}
    for lang in LANGS:
        tree, covered, maps = build(lang)
        out_path = os.path.join(LOCALE_DIR, f'{lang}.full.json')
        with open(out_path, 'w', encoding='utf-8') as fh:
            json.dump(tree, fh, ensure_ascii=False, indent=1)
            fh.write('\n')
        missing = []
        audit(tree, missing, maps, covered)
        report[lang] = missing
        print(f'{lang}: wrote {out_path} | english fallback strings: {len(missing)}')

    out_report = os.path.join(ROOT, 'V12.1_未命中翻译清单.json')
    with open(out_report, 'w', encoding='utf-8') as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)
    print('report:', out_report)
    return 0


if __name__ == '__main__':
    sys.exit(main())
