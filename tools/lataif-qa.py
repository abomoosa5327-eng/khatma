#!/usr/bin/env python3
"""فحص جودة ملف اللطائف قبل تركيبه في الموقع.
الاستخدام: python3 tools/lataif-qa.py <ملف.txt أو .json>
يفحص: الحقول، الحدود، الحروف الدخيلة، الأرقام العربية، الكلمات الملزوقة،
الجمل المقطوعة من أولها، الصياغة العامية، الآيات المكررة.
"""
import json, re, sys

AR_DIGITS = re.compile(r'[\u0660-\u0669]')
DIACRITICS = re.compile(r'[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]')
JUNK = re.compile(r'[*_\[\]\\<>]')
GLUED = re.compile(r'(ما|من|عن|في|إلى|على|الذي|التي)(جاء|هو|هي|فيه|فيها|من|عليه|عليها|إليه|كان|قال|يقول|يفعل|لم|لا)(?![ء-ي])')
DIALECT = ['تبشر', 'مش', 'بتاع', 'خالص', 'عشان', 'كده', 'دي', 'ده', 'اللي', 'حاجة', 'بيقول', 'هيعمل', 'إحنا', 'احنا', 'مالوش', 'بتاعه']
TRUNC_START = re.compile(r'^(و|ف|ل|ب|ك|ثم)\S')

def parse_txt(path):
    raw = open(path, encoding='utf-8').read()
    parts = re.split(r'\n\[(\d+)\]\n', raw)
    items = []
    for i in range(1, len(parts), 2):
        body = parts[i + 1]
        def f(k):
            m = re.search(rf'^{k}:\s*(.+)$', body, re.M)
            return m.group(1).strip() if m else ''
        items.append({'n': int(parts[i]), 'a': f('الآية'), 'r': f('السورة والآية'),
                      'w': f('الوقفة'), 's': f('المصدر')})
    return items

def main(path):
    items = json.load(open(path, encoding='utf-8')) if path.endswith('.json') else parse_txt(path)
    issues = {}
    def add(kind, n, note):
        issues.setdefault(kind, []).append((n, note))

    seen_ayah = {}
    dup = []
    for x in items:
        n = x.get('n')
        for k, label in (('a', 'الآية'), ('r', 'السورة والآية'), ('w', 'الوقفة'), ('s', 'المصدر')):
            if not x.get(k):
                add('حقل فاضي', n, label)
        if len(x.get('a', '')) > 120: add('آية أطول من 120', n, len(x['a']))
        if not (40 <= len(x.get('w', '')) <= 120): add('وقفة خارج 40-120', n, len(x.get('w', '')))
        if len(x.get('a', '')) + len(x.get('w', '')) > 220: add('المجموع > 220', n, len(x['a']) + len(x['w']))
        blob = ''.join(str(x.get(k, '')) for k in ('a', 'r', 'w', 's'))
        if JUNK.search(blob): add('حروف دخيلة', n, JUNK.search(blob).group(0))
        if AR_DIGITS.search(blob): add('أرقام عربية-هندية', n, '')
        if ':' not in x.get('r', ''): add('مرجع بلا رقم', n, x.get('r', ''))
        g = GLUED.search(x.get('w', ''))
        if g: add('كلمة ملزوقة', n, g.group(0))
        low = DIACRITICS.sub('', x.get('w', ''))
        hit = [d for d in DIALECT if re.search(rf'(?<![\u0621-\u064A]){re.escape(d)}(?![\u0621-\u064A])', low)]
        if hit: add('صياغة عامية', n, hit[0])
        if len(x.get('w', '')) >= 112 and TRUNC_START.match(x['w']): add('بداية مقطوعة (تحتاج مراجعة)', n, x['w'][:28])
        key = re.sub(r'\s+', ' ', x.get('a', ''))
        if key in seen_ayah: dup.append(n)
        else: seen_ayah[key] = n

    print(f'عدد المواد: {len(items)}')
    if dup:
        print(f'آيات متكررة (طبيعي: تدبران مختلفان لنفس الآية): {len(dup)} -> {dup[:10]}')
    if not issues:
        print('مفيش أي ملاحظة — الملف نضيف.')
        return 0
    total = sum(len(v) for v in issues.values())
    print(f'ملاحظات: {total}')
    for kind, rows in issues.items():
        print(f'\n[{kind}] {len(rows)}')
        for n, note in rows[:12]:
            print(f'  {n}: {note}')
        if len(rows) > 12: print(f'  ... و{len(rows) - 12} كمان')
    return 1

if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))
