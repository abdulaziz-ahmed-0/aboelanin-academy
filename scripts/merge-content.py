"""Builds one content.json for import.js out of the twelve source files."""
import json, os, glob

SRC = '/downloads'
OUT = '/downloads/content.json'

GRADES = {
    'prep-1': {'slug': 'prep-1', 'title': 'الصف الأول الإعدادي', 'stage': 'prep', 'stageTitle': 'المرحلة الإعدادية', 'order': 1,
               'description': 'منهج العلوم للصف الأول الإعدادي.'},
    'prep-2': {'slug': 'prep-2', 'title': 'الصف الثاني الإعدادي', 'stage': 'prep', 'stageTitle': 'المرحلة الإعدادية', 'order': 2,
               'description': 'منهج العلوم للصف الثاني الإعدادي.'},
    'prep-3': {'slug': 'prep-3', 'title': 'الصف الثالث الإعدادي', 'stage': 'prep', 'stageTitle': 'المرحلة الإعدادية', 'order': 3,
               'description': 'منهج العلوم للصف الثالث الإعدادي، الترمين الأول والتاني.'},
    'sec-1': {'slug': 'sec-1', 'title': 'الصف الأول الثانوي', 'stage': 'secondary', 'stageTitle': 'المرحلة الثانوية', 'order': 4,
              'description': 'منهج العلوم المتكاملة للصف الأول الثانوي.'},
    # no content yet: the grade stays on the site with its "قريب" card
    'sec-2': {'slug': 'sec-2', 'title': 'الصف الثاني الثانوي', 'stage': 'secondary', 'stageTitle': 'المرحلة الثانوية', 'order': 5,
              'description': 'منهج الصف الثاني الثانوي — بيتنزل قريب.'},
    'sec-3': {'slug': 'sec-3', 'title': 'الصف الثالث الثانوي', 'stage': 'secondary', 'stageTitle': 'المرحلة الثانوية', 'order': 6,
              'description': 'منهج الصف الثالث الثانوي — بيتنزل قريب.'},
}

SUBJECTS = {
    'prep-1-science': {'slug': 'prep-1-science', 'title': 'العلوم', 'color': '#1F6F8B',
                       'description': 'منهج العلوم للصف الأول الإعدادي.'},
    'prep-2-science': {'slug': 'prep-2-science', 'title': 'العلوم', 'color': '#1F6F8B',
                       'description': 'منهج العلوم للصف الثاني الإعدادي.'},
    'prep-3-science': {'slug': 'prep-3-science', 'title': 'العلوم', 'color': '#1F6F8B',
                       'description': 'منهج العلوم للصف الثالث الإعدادي.'},
    'sec-1-science': {'slug': 'sec-1-science', 'title': 'العلوم المتكاملة', 'color': '#7C5CFF',
                      'description': 'منهج العلوم المتكاملة للصف الأول الثانوي.'},
}

# the order the files were handed over in, and the term each unit belongs to
FILES = [
    ('unit1-science-prep3-f0919b89.json', 'prep-3', 'prep-3-science', 'first'),
    ('unit2-science-prep3-8907417c.json', 'prep-3', 'prep-3-science', 'first'),
    ('unit3-science-prep3-26d04450.json', 'prep-3', 'prep-3-science', 'first'),
    ('unit4-cell-division-d6a1a1ff.json', 'prep-3', 'prep-3-science', 'first'),
    ('unit1-5f0bf76f.json', 'prep-1', 'prep-1-science', 'first'),
    ('unit2-bf5a9d84.json', 'prep-1', 'prep-1-science', 'first'),
    ('unit3-55bc0556.json', 'prep-1', 'prep-1-science', 'first'),
    ('unit4-74379ca5.json', 'prep-1', 'prep-1-science', 'first'),
    ('unit5-97616654.json', 'prep-1', 'prep-1-science', 'first'),
    ('group1-prep2-chemistry-c32f9c39.json', 'prep-2', 'prep-2-science', 'first'),
    ('group2-sec1-science-71c7c35a.json', 'sec-1', 'sec-1-science', 'second'),
    ('group3-prep3-science-t2-73dc2fb6.json', 'prep-3', 'prep-3-science', 'second'),
]

QUIZ_KEYS = ['title', 'kind', 'description', 'durationMinutes', 'attemptsAllowed', 'showAnswers',
             'countsTowardsGrade', 'solutionVideoUrl', 'solutionNote', 'isPublished', 'isFreeForAll']
QUESTION_KEYS = ['type', 'text', 'options', 'correctIndex', 'correctBoolean', 'acceptedAnswers',
                 'explanation', 'difficulty', 'images']


def quiz(raw, default_kind):
    out = {key: raw.get(key) for key in QUIZ_KEYS if raw.get(key) not in (None, '')}
    out['kind'] = raw.get('kind') or default_kind
    questions = []
    for q in raw.get('questions') or []:
        item = {key: q[key] for key in QUESTION_KEYS if key in q and q[key] not in (None, '', [])}
        if item.get('type') == 'truefalse':
            item['options'] = ['صح', 'غلط']
        questions.append(item)
    out['questions'] = questions
    return out


def lesson(raw):
    out = {
        'title': raw['title'],
        'description': raw.get('description') or '',
        'durationMinutes': raw.get('durationMinutes') or 0,
        'isPublished': raw.get('isPublished', True),
        'resources': raw.get('resources') or [],
    }
    if raw.get('youtubeUrl'):
        out['youtubeUrl'] = raw['youtubeUrl']
    if raw.get('videoPending'):
        out['videoPending'] = True
    if raw.get('pdfUrl'):
        out['pdfUrl'] = raw['pdfUrl']
    quizzes = []
    if raw.get('quiz'):
        quizzes.append(quiz(raw['quiz'], 'quiz'))
    if raw.get('homework'):
        quizzes.append(quiz(raw['homework'], 'homework'))
    if quizzes:
        out['quizzes'] = quizzes
    return out


def main():
    grades = {slug: {**meta, 'subjects': {}} for slug, meta in GRADES.items()}

    for name, grade_slug, subject_slug, term in FILES:
        path = os.path.join(SRC, name)
        data = json.load(open(path, encoding='utf-8'))
        unit = data['unit']
        grade = grades.setdefault(grade_slug, {**GRADES[grade_slug], 'subjects': {}})
        subject = grade['subjects'].setdefault(subject_slug, {**SUBJECTS[subject_slug], 'units': [], 'exams': []})

        raw_lessons = data.get('lessons') or []
        section_title = (data.get('sections') or [{}])[0].get('title') or f"دروس {unit['title']}"

        # the third group was handed over as one unit of ten lessons that covers two topics:
        # the chemical reactions (1-7) and the electricity (8-10)
        if name.startswith('group3-'):
            first = raw_lessons[:7]
            second = raw_lessons[7:]
            parts = [
                ('المجموعة الثالثة: التفاعلات الكيميائية', 'أنواع التفاعلات الكيميائية ومعدل التفاعل والأكسدة والاختزال.', first,
                 'دروس المجموعة الثالثة'),
                ('المجموعة الرابعة: الكهربية', 'توصيل الأعمدة الكهربية والخصائص الفيزيائية للتيار الكهربي والوسادة الهوائية.', second,
                 'دروس المجموعة الرابعة'),
            ]
            for title, description, lessons, section in parts:
                subject['units'].append({
                    'title': title,
                    'description': description,
                    'term': term,
                    'sections': [{
                        'kind': 'week',
                        'title': section,
                        'description': 'الشرح والمسائل بالترتيب.',
                        'lessons': [lesson(row) for row in lessons],
                    }],
                })
        else:
            subject['units'].append({
                'title': unit['title'],
                'description': unit.get('description') or '',
                'term': term,
                'sections': [{
                    'kind': (data.get('sections') or [{}])[0].get('kind') or 'week',
                    'title': section_title,
                    'description': (data.get('sections') or [{}])[0].get('description') or '',
                    'lessons': [lesson(row) for row in raw_lessons],
                }],
            })

        for key in ('unitExam', 'exam', 'exams'):
            value = data.get(key)
            if not value:
                continue
            for raw in (value if isinstance(value, list) else [value]):
                subject['exams'].append(quiz({**raw, 'kind': 'exam'}, 'exam'))

    # the unit-1 exam arrived on its own, after the four term-one units were merged
    extra = json.load(open(os.path.join(SRC, 'unit1-exam-45db8de0.json'), encoding='utf-8'))
    prep3 = grades['prep-3']['subjects']['prep-3-science']
    prep3['exams'].insert(0, quiz({**extra['unitExam'], 'kind': 'exam'}, 'exam'))

    # a public trial exam for visitors: it has to hang under a subject (the model requires
    # one) and the subject page hides every isFreeForAll quiz, so it only shows in the
    # home page's trial card
    demo = json.load(open(os.path.join(SRC, 'demo-exam-bf630b0b.json'), encoding='utf-8'))
    prep3['exams'].append(quiz({**demo['exam'], 'kind': 'exam', 'isFreeForAll': True, 'countsTowardsGrade': False}, 'exam'))

    # order: the grades as the platform orders them, then every subject's units as handed over
    out = []
    for grade_slug in ['prep-1', 'prep-2', 'prep-3', 'sec-1', 'sec-2', 'sec-3']:
        grade = grades[grade_slug]
        subjects = []
        for subject_slug, subject in grade['subjects'].items():
            subjects.append(subject)
        out.append({
            'slug': grade['slug'],
            'title': grade['title'],
            'stage': grade['stage'],
            'stageTitle': grade['stageTitle'],
            'order': grade['order'],
            'description': grade['description'],
            'subjects': subjects,
        })

    payload = {
        'meta': {
            'title': 'مناهج أبوالعنين أكاديمي — ملف واحد للاستيراد',
            'generated_from': [name for name, *_ in FILES],
            'note': 'بيتقرا بـ node src/seed/import.js content.json — بيمسح المحتوى التعليمي بس ويسيب الحسابات.',
        },
        'grades': out,
    }

    with open(OUT, 'w', encoding='utf-8') as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
