/**
 * Bulk question import: turn a spreadsheet, pasted text or extracted PDF text into
 * question rows, then validate every row before anything is saved.
 *
 * Nothing in here touches the database. The teacher always sees the preview first.
 */
const XLSX = require('xlsx');

const TEMPLATE_HEADERS = [
  'السؤال',
  'نوع السؤال',
  'اختيار1',
  'اختيار2',
  'اختيار3',
  'اختيار4',
  'الإجابة الصحيحة',
  'الدرجة',
  'الشرح',
  'الصعوبة',
];

const COLUMN_ALIASES = {
  text: ['السؤال', 'نص السؤال', 'question', 'text'],
  type: ['نوع السؤال', 'النوع', 'نوع', 'type'],
  option1: ['اختيار1', 'الاختيار1', 'option1', 'choice1', 'a'],
  option2: ['اختيار2', 'الاختيار2', 'option2', 'choice2', 'b'],
  option3: ['اختيار3', 'الاختيار3', 'option3', 'choice3', 'c'],
  option4: ['اختيار4', 'الاختيار4', 'option4', 'choice4', 'd'],
  correct: ['الإجابة الصحيحة', 'الاجابة الصحيحة', 'الإجابة', 'الاجابة', 'answer', 'correct'],
  points: ['الدرجة', 'درجة', 'points', 'score'],
  explanation: ['الشرح', 'التفسير', 'explanation'],
  difficulty: ['الصعوبة', 'صعوبة', 'difficulty'],
};

const TYPE_ALIASES = {
  mcq: ['mcq', 'multiple', 'multiplechoice', 'choice', 'اخترمنمتعدد', 'اختيارمنمتعدد', 'اختيارمتعدد', 'منمتعدد'],
  truefalse: ['truefalse', 'tf', 'trueorfalse', 'صحوغلط', 'صحغلط', 'صحاوغلط', 'صحخطا', 'صحوخطا'],
  fill: ['fill', 'complete', 'completion', 'اكمل', 'أكمل', 'فراغ', 'اكملالفراغ'],
};

const DIFFICULTY_ALIASES = {
  easy: ['easy', 'سهل', 'بسيط'],
  medium: ['medium', 'متوسط', 'عادي'],
  hard: ['hard', 'صعب', 'متقدم'],
};

// Arabic normalisation shared with the grading code: strip diacritics, unify alef/ya/ta.
function normalise(value) {
  return String(value == null ? '' : value)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

function compact(value) {
  return normalise(value).toLowerCase().replace(/[\s_\-:.]/g, '');
}

function normaliseType(value) {
  const key = compact(value);
  if (!key) return null;
  for (const [type, aliases] of Object.entries(TYPE_ALIASES)) {
    if (aliases.some((alias) => compact(alias) === key)) return type;
  }
  return null;
}

function normaliseDifficulty(value) {
  const key = compact(value);
  if (!key) return 'medium';
  for (const [level, aliases] of Object.entries(DIFFICULTY_ALIASES)) {
    if (aliases.some((alias) => compact(alias) === key)) return level;
  }
  return 'medium';
}

function columnKey(header) {
  const key = compact(header);
  if (!key) return null;
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    if (aliases.some((alias) => compact(alias) === key)) return field;
  }
  return null;
}

const TRUE_WORDS = ['صح', 'صحيح', 'true', 'yes', '1', 'نعم'];
const FALSE_WORDS = ['غلط', 'خطا', 'false', 'no', '0', 'لا'];

function parseBoolean(value) {
  const key = compact(value);
  if (!key) return null;
  if (TRUE_WORDS.some((word) => compact(word) === key)) return true;
  if (FALSE_WORDS.some((word) => compact(word) === key)) return false;
  return null;
}

const LETTERS = { a: 0, b: 1, c: 2, d: 3, ا: 0, ب: 1, ج: 2, د: 3 };

/**
 * The correct answer column may hold the option text, its 1-based number, or its letter.
 */
function resolveCorrectIndex(options, value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return null;
  if (/^[1-9]$/.test(raw)) {
    const index = Number(raw) - 1;
    return index < options.length ? index : null;
  }
  const letter = LETTERS[compact(raw)];
  if (letter !== undefined && raw.length <= 2) {
    return letter < options.length ? letter : null;
  }
  const target = normalise(raw);
  const index = options.findIndex((option) => normalise(option) === target);
  return index === -1 ? null : index;
}

function splitAccepted(value) {
  return String(value == null ? '' : value)
    .split(/[|،,\n]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function toPoints(value) {
  const number = Number(String(value == null ? '' : value).replace(/[^\d.]/g, ''));
  if (!Number.isFinite(number) || number <= 0) return 1;
  return Math.min(100, Math.round(number * 100) / 100);
}

/** Read a workbook buffer into raw rows, matching the header row by name. */
function rowsFromSheet(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames.find((name) => !/ارشاد|إرشاد|تعليمات|help/i.test(name)) || workbook.SheetNames[0];
  if (!sheetName) return { rows: [], skipped: 0, sheetName: null };
  const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, blankrows: false, defval: '' });
  if (!matrix.length) return { rows: [], skipped: 0, sheetName };

  const headerRow = matrix[0].map((cell) => columnKey(cell));
  if (!headerRow.includes('text')) {
    return { rows: [], skipped: 0, sheetName, headerMissing: true };
  }

  const rows = [];
  let skipped = 0;
  for (let index = 1; index < matrix.length; index += 1) {
    const line = matrix[index];
    const record = {};
    headerRow.forEach((field, column) => {
      if (field) record[field] = line[column] == null ? '' : line[column];
    });
    if (!String(record.text || '').trim() && !String(record.correct || '').trim()) {
      skipped += 1;
      continue;
    }
    rows.push({
      source: `صف ${index + 1}`,
      text: String(record.text || '').trim(),
      type: record.type,
      options: [record.option1, record.option2, record.option3, record.option4].map((option) => String(option == null ? '' : option).trim()).filter(Boolean),
      correct: record.correct,
      points: record.points,
      explanation: record.explanation,
      difficulty: record.difficulty,
    });
  }
  return { rows, skipped, sheetName };
}

const OPTION_LINE = /^(?:[-*•–—]|[أ-ي]\s*[).\-]|\d+\s*[).\-])\s*(.+)$/;
const META_LINE = /^((?:الدرجة|درجة|points?|الشرح|شرح|explanation|الإجابة|الاجابة|answer|النوع|نوع|type|الصعوبة|صعوبة|difficulty))\s*[:：]\s*(.*)$/i;

/**
 * Paste convention, one question per block (a blank line ends the block):
 *
 *   ما هي وحدة قياس السرعة؟
 *   - متر
 *   - متر/ثانية *
 *   الدرجة: 2
 *   الشرح: السرعة = المسافة ÷ الزمن
 *
 * `*` at the end of an option marks the correct one. For a fill-in question write
 * `الإجابة: نيوتن | Newton`. Two options «صح» و«غلط» make it a true/false question.
 */
function parsePastedText(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const rows = [];
  let block = null;
  let counter = 0;

  function flush() {
    if (!block) return;
    const hasBody = block.text || block.options.length || block.answer;
    if (hasBody) {
      counter += 1;
      rows.push({
        source: `سؤال ${counter}`,
        text: block.text.trim(),
        type: block.typeHint,
        options: block.options.map((option) => option.text),
        correct: block.answer || (block.options.find((option) => option.correct) || {}).text || '',
        points: block.points,
        explanation: block.explanation,
        difficulty: block.difficulty,
      });
    }
    block = null;
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const meta = line.match(META_LINE);
    if (meta) {
      if (!block) block = emptyBlock();
      const key = compact(meta[1]);
      const value = (meta[2] || '').trim();
      if (key.startsWith('الدرجه') || key.startsWith('درجه') || key.startsWith('point')) block.points = value;
      else if (key.startsWith('الشرح') || key.startsWith('شرح') || key.startsWith('explanation')) block.explanation = value;
      else if (key.startsWith('الاجابه') || key.startsWith('answer')) block.answer = value;
      else if (key.startsWith('النوع') || key.startsWith('نوع') || key.startsWith('type')) block.typeHint = value;
      else if (key.startsWith('الصعوبه') || key.startsWith('صعوبه') || key.startsWith('difficulty')) block.difficulty = value;
      continue;
    }

    const option = line.match(OPTION_LINE);
    if (option && block && block.text) {
      let body = option[1].trim();
      let correct = false;
      if (/\*+\s*$/.test(body) || /✔|✓/.test(body)) {
        correct = true;
        body = body.replace(/\*+\s*$/, '').replace(/[✔✓]/g, '').trim();
      }
      if (/^\*/.test(line)) {
        correct = true;
        body = body.replace(/^\*+\s*/, '').trim();
      }
      if (body) block.options.push({ text: body, correct });
      continue;
    }

    if (!block) block = emptyBlock();
    if (!block.text) {
      block.text = line;
    } else if (block.options.length || block.answer) {
      // a plain line after options means the next question starts here
      flush();
      block = emptyBlock();
      block.text = line;
    } else {
      block.text = `${block.text} ${line}`.trim();
    }
  }
  flush();
  return rows;
}

function emptyBlock() {
  return { text: '', options: [], answer: '', points: '', explanation: '', difficulty: '', typeHint: '' };
}

const ERROR_TEXT = {
  text: 'نص السؤال ناقص أو قصير',
  type: 'نوع السؤال مش معروف — اكتب: اختر من متعدد أو صح وغلط أو أكمل',
  options: 'لازم اختيارين على الأقل',
  correct: 'مفيش إجابة صحيحة معلّمة',
  correctMissing: 'الإجابة الصحيحة مش من ضمن الاختيارات',
  answer: 'اكتب الإجابة المقبولة للسؤال',
};

/**
 * Validate and normalise rows. Every row comes back with `errors` (empty means ready).
 */
function validateRows(rows) {
  return (rows || []).map((row, index) => {
    const options = (row.options || []).map((option) => String(option).trim()).filter(Boolean);
    const errors = [];
    const text = String(row.text || '').trim();
    if (text.length < 5) errors.push(ERROR_TEXT.text);

    let type = normaliseType(row.type);
    const typeGiven = String(row.type == null ? '' : row.type).trim();
    let correctRaw = row.correct == null ? '' : String(row.correct).trim();

    // a type the teacher wrote but we don't recognise stays an error; inference is for blanks only
    if (!type && !typeGiven) {
      if (options.length >= 2) {
        const pair = options.map((option) => compact(option));
        const isTrueFalse = pair.length === 2 && pair.includes('صح') && (pair.includes('غلط') || pair.includes('خطا'));
        type = isTrueFalse ? 'truefalse' : 'mcq';
      } else if (options.length === 1) {
        type = 'mcq';
      } else if (correctRaw) {
        type = 'fill';
      }
    }
    if (!type) errors.push(ERROR_TEXT.type);

    // rows coming back from the preview are already normalised, so accept that shape too
    if (!correctRaw && type === 'mcq' && Number.isInteger(row.correctIndex) && row.correctIndex >= 0) {
      correctRaw = options[row.correctIndex] || '';
    }
    if (!correctRaw && type === 'truefalse' && typeof row.correctBoolean === 'boolean') {
      correctRaw = row.correctBoolean ? 'صح' : 'غلط';
    }
    if (!correctRaw && type === 'fill' && Array.isArray(row.acceptedAnswers)) {
      correctRaw = row.acceptedAnswers.join(' | ');
    }

    const result = {
      index,
      source: row.source || `سطر ${index + 1}`,
      text,
      type: type || 'mcq',
      options,
      correctIndex: null,
      correctBoolean: null,
      acceptedAnswers: [],
      images: (Array.isArray(row.images) ? row.images : [])
        .map((url) => String(url || '').trim())
        .filter((url) => /^https?:\/\//i.test(url))
        .slice(0, 4),
      points: toPoints(row.points),
      explanation: String(row.explanation || '').trim(),
      difficulty: normaliseDifficulty(row.difficulty),
      errors,
    };

    if (type === 'mcq') {
      if (options.length < 2) errors.push(ERROR_TEXT.options);
      const index = resolveCorrectIndex(options, correctRaw);
      if (index === null) {
        errors.push(options.length < 2 ? ERROR_TEXT.correct : correctRaw ? ERROR_TEXT.correctMissing : ERROR_TEXT.correct);
      } else {
        result.correctIndex = index;
      }
    }

    if (type === 'truefalse') {
      result.options = ['صح', 'غلط'];
      const boolean = parseBoolean(correctRaw);
      if (boolean === null) {
        errors.push(ERROR_TEXT.correct);
      } else {
        result.correctBoolean = boolean;
      }
    }

    if (type === 'fill') {
      const answers = splitAccepted(correctRaw);
      if (!answers.length) errors.push(ERROR_TEXT.answer);
      result.acceptedAnswers = answers;
      result.options = [];
    }

    result.ok = result.errors.length === 0;
    return result;
  });
}

function summaryOf(rows) {
  const ok = rows.filter((row) => row.ok).length;
  return { total: rows.length, ok, failed: rows.length - ok };
}

const EXAMPLE_ROWS = [
  ['ما هي وحدة قياس القوة؟', 'اختر من متعدد', 'نيوتن', 'جول', 'واط', 'باسكال', 'نيوتن', 1, 'القوة تقاس بالنيوتن.', 'سهل'],
  ['السرعة كمية متجهة.', 'صح وغلط', '', '', '', '', 'صح', 1, 'السرعة لها مقدار واتجاه.', 'متوسط'],
  ['القانون الثاني لنيوتن: القوة = الكتلة × ......', 'أكمل', '', '', '', '', 'العجلة | التسارع', 2, '', 'متوسط'],
];

const INSTRUCTIONS = [
  ['طريقة الاستخدام'],
  ['1) املأ صف لكل سؤال تحت العناوين في شيت «الأسئلة». متغيرش أسماء العناوين.'],
  ['2) نوع السؤال: اختر من متعدد أو صح وغلط أو أكمل.'],
  ['3) في «الإجابة الصحيحة» تقدر تكتب نص الاختيار الصح، أو رقمه (1-4)، أو حرفه (أ/ب/ج/د).'],
  ['4) في سؤال «أكمل» اكتب الإجابات المقبولة مفصولة بـ | مثال: نيوتن | Newton'],
  ['5) الدرجة اختيارية، الافتراضي 1. الشرح اختياري وبيظهر للطالب بعد التسليم.'],
  ['6) الصعوبة: سهل أو متوسط أو صعب.'],
  ['7) ارفع الملف من صفحة بنك الأسئلة، هتشوف معاينة لكل سؤال قبل الحفظ.'],
];

function buildTemplateBuffer() {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...EXAMPLE_ROWS]);
  sheet['!cols'] = TEMPLATE_HEADERS.map((header, index) => ({ wch: index === 0 ? 48 : index === 8 ? 32 : 14 }));
  XLSX.utils.book_append_sheet(workbook, sheet, 'الأسئلة');
  const guide = XLSX.utils.aoa_to_sheet(INSTRUCTIONS);
  guide['!cols'] = [{ wch: 90 }];
  XLSX.utils.book_append_sheet(workbook, guide, 'إرشادات');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

function buildTemplateCsv() {
  const escape = (value) => {
    const text = String(value == null ? '' : value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [TEMPLATE_HEADERS, ...EXAMPLE_ROWS].map((row) => row.map(escape).join(','));
  return `\ufeff${lines.join('\n')}\n`;
}

module.exports = {
  TEMPLATE_HEADERS,
  normalise,
  normaliseType,
  normaliseDifficulty,
  parseBoolean,
  resolveCorrectIndex,
  splitAccepted,
  rowsFromSheet,
  parsePastedText,
  validateRows,
  summaryOf,
  buildTemplateBuffer,
  buildTemplateCsv,
};
