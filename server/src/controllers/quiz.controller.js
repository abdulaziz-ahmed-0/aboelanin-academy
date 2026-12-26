const asyncHandler = require('../utils/asyncHandler');
const quizService = require('../services/quiz.service');
const { guestKeyOf } = require('../utils/guest');

const detail = asyncHandler(async (req, res) => {
  const data = await quizService.getQuizForStudent(req.params.id, req.user, guestKeyOf(req));
  res.json(data);
});

const start = asyncHandler(async (req, res) => {
  // the paper arrives with the start: an exam's questions are never sent before
  const { attempt, questions } = await quizService.startAttempt(req.params.id, req.user, guestKeyOf(req));
  res.status(201).json({ attempt, questions });
});

const submit = asyncHandler(async (req, res) => {
  const result = await quizService.submitAttempt(req.params.id, req.user, req.body.answers, { guestKey: guestKeyOf(req) });
  res.json(result);
});

const myAttempts = asyncHandler(async (req, res) => {
  const items = await quizService.myAttempts(req.user, req.query);
  res.json({ items });
});

const attempt = asyncHandler(async (req, res) => {
  const data = await quizService.attemptDetail(req.params.id, req.user, guestKeyOf(req));
  res.json(data);
});

const abandon = asyncHandler(async (req, res) => {
  res.json(await quizService.abandonAttempt(req.params.id, req.user, guestKeyOf(req)));
});

const autosave = asyncHandler(async (req, res) => {
  res.json(await quizService.saveAnswers(req.params.id, req.user, req.body.answers, guestKeyOf(req)));
});

module.exports = { detail, start, submit, abandon, autosave, myAttempts, attempt };
