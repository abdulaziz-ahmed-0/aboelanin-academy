const ApiError = require('../utils/ApiError');

function notFound(req, res, next) {
  next(ApiError.notFound(`مفيش مسار بالشكل ده: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'حصلت مشكلة';
  let details = err.details;

  if (err.name === 'ValidationError' && err.errors) {
    status = 422;
    message = 'فيه حقول محتاجة تعديل';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'المعرّف ده مش صحيح';
  } else if (err.code === 11000) {
    status = 409;
    message = 'القيمة دي مستخدمة بالفعل';
    details = Object.keys(err.keyValue || {}).map((field) => ({ field, message: 'مستخدمة بالفعل' }));
  } else if (err.name === 'JsonWebTokenError') {
    status = 401;
    message = 'جلسة غير صحيحة';
  }

  if (status >= 500 && process.env.NODE_ENV !== 'test') console.error('[api]', err);

  const body = { error: { message } };
  if (details) body.error.details = details;
  if (process.env.NODE_ENV !== 'production' && status >= 500) body.error.stack = err.stack;

  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
