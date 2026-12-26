/**
 * What a student is allowed to see of a quiz before and during it.
 *
 * The rule for the teacher's solution is the same for every kind — quiz, homework
 * and exam: the student answers it first. The solution video and the teacher's note
 * stay hidden until there is at least one submitted attempt, so a homework is not
 * handed over with its answers already on screen.
 *
 * The paper itself is different by kind: an exam's questions arrive only with a
 * started attempt, while a practice quiz opens with its questions.
 */
function isExam(quiz) {
  return Boolean(quiz) && quiz.kind === 'exam';
}

function solutionVisible(quiz, submittedCount) {
  // the attempt is the price of the solution, whatever the kind
  return Number(submittedCount) > 0;
}

function hasSolution(quiz) {
  return Boolean(quiz && (quiz.solutionVideoId || quiz.solutionVideoUrl));
}

module.exports = { isExam, solutionVisible, hasSolution };
