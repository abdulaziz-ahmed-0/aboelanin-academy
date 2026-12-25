// Seed content for the platform.
// Video links are real public YouTube lessons gathered for the demo; the teacher
// replaces them with his own recordings from the admin area.

const grades = [
  {
    slug: 'prep-1',
    title: 'الصف الأول الإعدادي',
    stage: 'prep',
    stageTitle: 'المرحلة الإعدادية',
    order: 1,
    description: 'أساس العلوم: المادة وتركيبها، والكائنات الحية.',
    subjects: [
      {
        slug: 'prep-1-science',
        title: 'العلوم',
        color: '#1F6F8B',
        description: 'منهج العلوم للصف الأول الإعدادي.',
        units: [],
        questions: [],
        quizzes: [],
      },
    ],
  },
  {
    slug: 'prep-2',
    title: 'الصف الثاني الإعدادي',
    stage: 'prep',
    stageTitle: 'المرحلة الإعدادية',
    order: 2,
    description: 'العلوم للصف الثاني الإعدادي.',
    subjects: [
      {
        slug: 'prep-2-science',
        title: 'العلوم',
        color: '#1F6F8B',
        description: 'منهج العلوم للصف الثاني الإعدادي.',
        units: [],
        questions: [],
        quizzes: [],
      },
    ],
  },
  {
    slug: 'prep-3',
    title: 'الصف الثالث الإعدادي',
    stage: 'prep',
    stageTitle: 'المرحلة الإعدادية',
    order: 3,
    description: 'العلوم للصف الثالث الإعدادي، وأهم سنة قبل الثانوي.',
    subjects: [
      {
        slug: 'prep-3-science',
        title: 'العلوم',
        color: '#1F6F8B',
        description: 'التفاعلات الكيميائية، والمرايا والعدسات، والكهرباء.',
        questions: [
          {
            text: 'التفاعل الذي ينتج عنه مركب واحد من عنصرين أو أكثر يسمى',
            type: 'mcq',
            options: ['تفاعل اتحاد', 'تفاعل تحلل', 'تفاعل إحلال', 'تفاعل احتراق'],
            correctIndex: 0,
            explanation: 'تفاعل الاتحاد بيجمع عنصرين أو أكتر في مركب واحد، زي اتحاد الحديد بالكبريت.',
          },
          {
            text: 'في تفاعل التحلل، المتفاعل الواحد ينتج عنه مادتين أو أكثر.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'ده تعريف التحلل بالظبط، زي تحلل كربونات الكالسيوم بالحرارة.',
          },
          {
            text: 'المرآة المستوية بتكوّن صورة .......... للجسم.',
            type: 'fill',
            acceptedAnswers: ['معدولة', 'معكوسة جانبياً', 'معكوسة جانبيا', 'virtual'],
            explanation: 'الصورة في المرآة المستوية تقديرية ومعدولة جانبياً وبنفس حجم الجسم.',
          },
          {
            text: 'العنصر الذي يحل محل عنصر آخر في محلوله المائي لازم يكون أنشط منه.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'قاعدة النشاط الكيميائي: العنصر الأنشط هو اللي بيحل محل الأقل نشاطاً.',
          },
          {
            text: 'عدد أنواع التفاعلات الكيميائية الرئيسية في المنهج',
            type: 'mcq',
            options: ['اثنان', 'ثلاثة', 'أربعة', 'خمسة'],
            correctIndex: 2,
            explanation: 'الاتحاد، والتحلل، والإحلال البسيط، والإحلال المزدوج.',
          },
        ],
        units: [
          {
            title: 'الوحدة الأولى: التفاعلات الكيميائية',
            description: 'أنواع التفاعلات وخصائصها.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الأول',
                description: 'أنواع التفاعلات الكيميائية.',
                lessons: [
                  {
                    title: 'أنواع التفاعلات الكيميائية',
                    description: 'شرح الاتحاد والتحلل بأمثلة من المنهج، مع حل تدريبات الكتاب.',
                    youtubeId: '3D11YDKVxrg',
                    durationMinutes: 42,
                  },
                  {
                    title: 'الاتحاد والتحلل بالأمثلة',
                    description: 'تفاصيل المعادلات الرمزية وضبطها.',
                    youtubeId: '8UDuAb3_p1Y',
                    durationMinutes: 35,
                  },
                ],
                quizzes: [
                  { title: 'كويز على أنواع التفاعلات', kind: 'quiz', q: [0, 1, 4], durationMinutes: 10 },
                  { title: 'واجب الأسبوع الأول', kind: 'homework', q: [3], durationMinutes: 0 },
                ],
              },
              {
                kind: 'week',
                title: 'الأسبوع الثاني',
                description: 'الإحلال المزدوج والترسيب.',
                lessons: [
                  {
                    title: 'الإحلال المزدوج والترسيب',
                    description: 'إزاي نتعرف على الراسب من الجدول، وأسئلة الامتحان المتكررة.',
                    youtubeId: 'MwG1DOm_aaI',
                    durationMinutes: 38,
                  },
                ],
                quizzes: [],
              },
              {
                kind: 'summary',
                title: 'ملخص الوحدة الأولى',
                description: 'كل قوانين وأمثلة الوحدة في ورقة واحدة.',
                lessons: [],
                quizzes: [],
              },
              {
                kind: 'exam',
                title: 'امتحان الوحدة الأولى',
                description: 'امتحان شامل على الوحدة، مع فيديو الحل بعد التسليم.',
                quizzes: [
                  {
                    title: 'امتحان الوحدة الأولى',
                    kind: 'exam',
                    q: [0, 1, 2, 3, 4],
                    durationMinutes: 30,
                    solutionVideoId: '3D11YDKVxrg',
                    solutionNote: 'فيديو حل الامتحان سؤال سؤال.',
                  },
                ],
                lessons: [],
              },
            ],
          },
          {
            title: 'الوحدة الثانية: المرايا والعدسات',
            description: 'انعكاس الضوء وتكوين الصور.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الثالث',
                description: 'المرايا المستوية والكروية.',
                lessons: [
                  {
                    title: 'المرايا المستوية',
                    description: 'خصائص الصورة، والانعكاس، وحل تدريبات.',
                    youtubeId: '9a0-DoP9uZ4',
                    durationMinutes: 33,
                  },
                ],
                quizzes: [
                  { title: 'كويز على المرايا', kind: 'quiz', q: [2], durationMinutes: 8 },
                ],
              },
              {
                kind: 'workshop',
                title: 'ورشة حل مسائل',
                description: 'مسائل مرايا وعدسات بالرسم والتوضيح.',
                lessons: [],
                quizzes: [],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'sec-1',
    title: 'الصف الأول الثانوي',
    stage: 'secondary',
    stageTitle: 'المرحلة الثانوية',
    order: 4,
    description: 'العلوم المتكاملة، المنهج الجديد.',
    subjects: [
      {
        slug: 'sec-1-integrated-science',
        title: 'العلوم المتكاملة',
        color: '#7C5CFF',
        description: 'الغلاف المائي، والغلاف الجوي، والطاقة.',
        questions: [
          {
            text: 'أكبر نسبة من مياه الأرض موجودة في',
            type: 'mcq',
            options: ['الأنهار', 'المحيطات والبحار', 'المياه الجوفية', 'الجليد'],
            correctIndex: 1,
            explanation: 'المحيطات والبحار فيها حوالي ٩٧٪ من مياه الأرض.',
          },
          {
            text: 'دورة الماء في الطبيعة تعتمد على التبخر والتكاثف.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'الشمس بتبخر الميه، وبعدين بتتكاثف وتنزل مطر.',
          },
          {
            text: 'الماء له أعلى حرارة نوعية بين السوائل الشائعة.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'حرارة الماء النوعية عالية، وده اللي بيخليه ينظم حرارة الأرض.',
          },
        ],
        units: [
          {
            title: 'الوحدة الأولى: الغلاف المائي',
            description: 'المياه وتوزيعها ودورتها.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الأول',
                description: 'النظام البيئي المائي.',
                lessons: [
                  {
                    title: 'النظام البيئي المائي',
                    description: 'مكونات النظام المائي والعلاقات بين الكائنات.',
                    youtubeId: 'dvGaR7OZfYA',
                    durationMinutes: 45,
                  },
                ],
                quizzes: [{ title: 'كويز الغلاف المائي', kind: 'quiz', q: [0, 1], durationMinutes: 10 }],
              },
              {
                kind: 'week',
                title: 'الأسبوع الثاني',
                description: 'دورة الماء وخصائصه.',
                lessons: [
                  {
                    title: 'دورة الماء في الطبيعة',
                    description: 'التبخر والتكاثف والترسيب، ورسومات توضيحية.',
                    youtubeId: 'xcAmB1lRNfA',
                    durationMinutes: 39,
                  },
                  {
                    title: 'خصائص الماء',
                    description: 'الحرارة النوعية والتوتر السطحي.',
                    youtubeId: 'a2a2yjqhrA8',
                    durationMinutes: 31,
                  },
                ],
                quizzes: [{ title: 'واجب دورة الماء', kind: 'homework', q: [1, 2], durationMinutes: 0 }],
              },
              {
                kind: 'summary',
                title: 'ملخص الغلاف المائي',
                description: 'أهم النقاط قبل الامتحان.',
                lessons: [],
                quizzes: [],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'sec-2',
    title: 'الصف الثاني الثانوي',
    stage: 'secondary',
    stageTitle: 'المرحلة الثانوية',
    order: 5,
    description: 'الفيزياء والكيمياء.',
    subjects: [
      {
        slug: 'sec-2-physics',
        title: 'الفيزياء',
        color: '#4C6FFF',
        description: 'الحركة في اتجاه واحد، وقوانين نيوتن.',
        questions: [
          {
            text: 'الإزاحة كمية',
            type: 'mcq',
            options: ['قياسية', 'متجهة', 'ثابتة', 'لا أبعاد لها'],
            correctIndex: 1,
            explanation: 'الإزاحة متجهة لأنها بتتحدد بمقدار واتجاه.',
          },
          {
            text: 'وحدة قياس السرعة في النظام الدولي هي',
            type: 'mcq',
            options: ['متر', 'متر/ثانية', 'متر/ثانية²', 'نيوتن'],
            correctIndex: 1,
            explanation: 'السرعة = المسافة ÷ الزمن، فوحدة القياس متر لكل ثانية.',
          },
          {
            text: 'العجلة هي معدل تغير .......... بالنسبة للزمن.',
            type: 'fill',
            acceptedAnswers: ['السرعة', 'سرعة الجسم', 'velocity'],
            explanation: 'العجلة = التغير في السرعة ÷ الزمن.',
          },
          {
            text: 'لو جسم بيتحرك بسرعة ثابتة، فعجلته تساوي صفر.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'مفيش تغير في السرعة، فالعجلة صفر.',
          },
          {
            text: 'المسافة كمية قياسية والإزاحة كمية متجهة.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'المسافة بتعتمد على المسار، والإزاحة على نقطة البداية والنهاية.',
          },
          {
            text: 'جسم بدأ من السكون وعجلته ٢ م/ث²، سرعته بعد ٥ ثواني تساوي',
            type: 'mcq',
            options: ['٢ م/ث', '٥ م/ث', '١٠ م/ث', '٢٥ م/ث'],
            correctIndex: 2,
            explanation: 'ع = ع٠ + ت×ز = ٠ + ٢×٥ = ١٠ م/ث.',
          },
        ],
        units: [
          {
            title: 'الوحدة الأولى: الحركة في اتجاه واحد',
            description: 'الموقع والإزاحة والسرعة والعجلة.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الأول',
                description: 'الموقع والإزاحة والسرعة.',
                lessons: [
                  {
                    title: 'الموقع والإزاحة',
                    description: 'الفرق بين المسافة والإزاحة، وتمثيل الحركة بالرسم.',
                    youtubeId: 'kqRZv302PN4',
                    durationMinutes: 44,
                  },
                  {
                    title: 'السرعة المتوسطة واللحظية',
                    description: 'حساب السرعة من منحنى الموقع والزمن.',
                    youtubeId: 'lwzhVTOJMIA',
                    durationMinutes: 37,
                  },
                ],
                quizzes: [
                  { title: 'كويز على الموقع والإزاحة', kind: 'quiz', q: [0, 2, 3], durationMinutes: 10 },
                  { title: 'واجب الحركة', kind: 'homework', q: [1, 4], durationMinutes: 0 },
                ],
              },
              {
                kind: 'week',
                title: 'الأسبوع الثاني',
                description: 'معادلات الحركة.',
                lessons: [
                  {
                    title: 'معادلات الحركة الثلاث',
                    description: 'استخدام المعادلات في المسائل، وأخطاء الطلبة الشائعة.',
                    youtubeId: '9a0-DoP9uZ4',
                    durationMinutes: 41,
                  },
                ],
                quizzes: [],
              },
              {
                kind: 'workshop',
                title: 'ورشة مسائل الحركة',
                description: 'مسائل محلولة على الحركة بعجلة ثابتة.',
                lessons: [],
                quizzes: [],
              },
              {
                kind: 'exam',
                title: 'امتحان الشهر الأول',
                description: 'امتحان على الوحدة الأولى، مع فيديو الحل.',
                lessons: [],
                quizzes: [
                  {
                    title: 'امتحان الشهر الأول — فيزياء',
                    kind: 'exam',
                    q: [0, 1, 2, 3, 5],
                    durationMinutes: 30,
                    solutionVideoId: 'lwzhVTOJMIA',
                    solutionNote: 'حل الامتحان كامل على السبورة.',
                  },
                ],
              },
            ],
          },
          {
            title: 'الوحدة الثانية: قوانين نيوتن',
            description: 'القوة والحركة.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الثالث',
                description: 'القانون الأول والثاني.',
                lessons: [],
                quizzes: [],
              },
              {
                kind: 'month',
                title: 'شهر نوفمبر',
                description: 'مراجعة شاملة على الشهر.',
                lessons: [],
                quizzes: [],
              },
            ],
          },
        ],
        exams: [
          {
            title: 'الامتحان التجريبي المجاني — فيزياء',
            description: 'امتحان مفتوح لكل الطلبة لمدة أسبوع، من غير تسجيل في الكورس.',
            kind: 'exam',
            q: [0, 1, 2, 3, 4, 5],
            durationMinutes: 25,
            free: true,
            windowDays: 7,
            solutionVideoId: '9a0-DoP9uZ4',
            solutionNote: 'فيديو حل الامتحان التجريبي.',
          },
        ],
      },
      {
        slug: 'sec-2-chemistry',
        title: 'الكيمياء',
        color: '#0E9F6E',
        description: 'الكيمياء للصف الثاني الثانوي.',
        questions: [
          {
            text: 'العدد الذري لأي عنصر يساوي عدد',
            type: 'mcq',
            options: ['النيوترونات', 'البروتونات', 'الإلكترونات في المدار الأخير', 'الكتلة'],
            correctIndex: 1,
            explanation: 'العدد الذري = عدد البروتونات في النواة.',
          },
          {
            text: 'الرابطة الأيونية بتتكون بين فلز ولا فلز.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'الفلز بيفقد إلكترونات واللافلز بيكسبها، فبتتكون أيونات.',
          },
        ],
        units: [
          {
            title: 'الوحدة الأولى: بنية الذرة',
            description: 'التركيب الذري والروابط.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الأول',
                description: 'التركيب الذري.',
                lessons: [],
                quizzes: [{ title: 'كويز بنية الذرة', kind: 'quiz', q: [0, 1], durationMinutes: 8 }],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'sec-3',
    title: 'الصف الثالث الثانوي',
    stage: 'secondary',
    stageTitle: 'المرحلة الثانوية',
    order: 6,
    description: 'الفيزياء والكيمياء، سنة الثانوية العامة.',
    subjects: [
      {
        slug: 'sec-3-physics',
        title: 'الفيزياء',
        color: '#4C6FFF',
        description: 'الكهربية والمغناطيسية.',
        questions: [
          {
            text: 'وحدة قياس شدة التيار الكهربي هي',
            type: 'mcq',
            options: ['الفولت', 'الأمبير', 'الأوم', 'الوات'],
            correctIndex: 1,
            explanation: 'شدة التيار بتقاس بالأمبير.',
          },
        ],
        units: [
          {
            title: 'الوحدة الأولى: الكهربية',
            description: 'التيار والمقاومة.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الأول',
                description: 'التيار الكهربي وقانون أوم.',
                lessons: [],
                quizzes: [{ title: 'كويز قانون أوم', kind: 'quiz', q: [0], durationMinutes: 8 }],
              },
            ],
          },
        ],
      },
      {
        slug: 'sec-3-chemistry',
        title: 'الكيمياء',
        color: '#0E9F6E',
        description: 'العناصر الانتقالية والكيمياء العضوية.',
        questions: [
          {
            text: 'العناصر الانتقالية تقع في',
            type: 'mcq',
            options: ['الجدول الدوري في المجموعة الأولى', 'الفلزات في وسط الجدول الدوري', 'الغازات النبيلة', 'الهالوجينات'],
            correctIndex: 1,
            explanation: 'العناصر الانتقالية في وسط الجدول الدوري بين الفلزات القلوية والفلزات العادية.',
          },
          {
            text: 'مركبات العناصر الانتقالية عادة ملوّنة.',
            type: 'truefalse',
            correctBoolean: true,
            explanation: 'بسبب انتقالات الإلكترونات في المستوى d.',
          },
          {
            text: 'أول عضو في الألكانات هو',
            type: 'fill',
            acceptedAnswers: ['الميثان', 'ميثان', 'methane'],
            explanation: 'الميثان CH4 أول فرد في سلسلة الألكانات.',
          },
        ],
        units: [
          {
            title: 'الوحدة الأولى: العناصر الانتقالية',
            description: 'خصائص العناصر الانتقالية واستخداماتها.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الأول',
                description: 'مقدمة العناصر الانتقالية.',
                lessons: [
                  {
                    title: 'مقدمة العناصر الانتقالية',
                    description: 'مكانها في الجدول، وتوزيعها الإلكتروني.',
                    youtubeId: 'MyawEL61DXc',
                    durationMinutes: 46,
                  },
                  {
                    title: 'الخواص العامة للعناصر الانتقالية',
                    description: 'اللون، والمغناطيسية، وأعداد التأكسد.',
                    youtubeId: 'l9JgYf3QqSc',
                    durationMinutes: 40,
                  },
                ],
                quizzes: [
                  { title: 'كويز العناصر الانتقالية', kind: 'quiz', q: [0, 1], durationMinutes: 10 },
                ],
              },
              {
                kind: 'exam',
                title: 'امتحان الباب الأول',
                description: 'امتحان شامل على العناصر الانتقالية.',
                lessons: [],
                quizzes: [
                  {
                    title: 'امتحان الباب الأول — كيمياء',
                    kind: 'exam',
                    q: [0, 1, 2],
                    durationMinutes: 25,
                    solutionVideoId: 'MyawEL61DXc',
                    solutionNote: 'حل الامتحان بالتفصيل.',
                  },
                ],
              },
            ],
          },
          {
            title: 'الوحدة الثانية: الكيمياء العضوية',
            description: 'الألكانات ومشتقاتها.',
            sections: [
              {
                kind: 'week',
                title: 'الأسبوع الثاني',
                description: 'مقدمة العضوية.',
                lessons: [
                  {
                    title: 'مقدمة الكيمياء العضوية',
                    description: 'الصيغ البنائية والتسمية.',
                    youtubeId: '7n5pv0iH38M',
                    durationMinutes: 43,
                  },
                ],
                quizzes: [{ title: 'واجب العضوية', kind: 'homework', q: [2], durationMinutes: 0 }],
              },
            ],
          },
        ],
      },
    ],
  },
];

module.exports = grades;
