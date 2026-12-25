/**
 * What a student is allowed to see of a quiz before and during it.
 *
 * A quiz or a homework is practice: the paper and the teacher's solution are
 * visible from the start. An exam is a paper under exam conditions, so its
 * questions arrive only with a started attempt, and the teacher's solution video
 * stays hidden until the student has handed it in at least once.
 */
function isExam(quiz) {
  return Boolean(quiz) && quiz.kind === 'exam';
}

function solutionVisible(quiz, submittedCount) {
  if (!isExam(quiz)) return true;
  return Number(submittedCount) > 0;
}

function hasSolution(quiz) {
  return Boolean(quiz && (quiz.solutionVideoId || quiz.solutionVideoUrl));
}

module.exports = { isExam, solutionVisible, hasSolution };
