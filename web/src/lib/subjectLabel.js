/**
 * A subject is called «العلوم» in every grade, so a picker that lists the raw title
 * shows the same word three times. Every admin picker shows the grade next to it.
 */
export function gradeTitleOf(subject, grades) {
  if (!subject || !grades || !grades.length) return '';
  const raw = subject.grade && subject.grade._id ? subject.grade._id : subject.grade;
  if (!raw) return '';
  const grade = grades.find((row) => String(row._id || row.id) === String(raw));
  return grade ? grade.title : '';
}

export function subjectLabel(subject, grades) {
  if (!subject) return '';
  const gradeTitle = gradeTitleOf(subject, grades);
  return gradeTitle ? `${subject.title} — ${gradeTitle}` : subject.title;
}
