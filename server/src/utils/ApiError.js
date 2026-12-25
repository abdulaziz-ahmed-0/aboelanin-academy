class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }

  static badRequest(message = 'طلب غير صحيح', details) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message = 'لازم تسجل دخول الأول') {
    return new ApiError(401, message);
  }

  static forbidden(message = 'مش مسموح لك بالوصول للحاجة دي') {
    return new ApiError(403, message);
  }

  static notFound(message = 'مش موجود') {
    return new ApiError(404, message);
  }

  static conflict(message = 'موجود بالفعل') {
    return new ApiError(409, message);
  }

  static unprocessable(message = 'فيه بيانات ناقصة', details) {
    return new ApiError(422, message, details);
  }

  static tooMany(message = 'محاولات كتير، جرّب بعد شوية') {
    return new ApiError(429, message);
  }
}

module.exports = ApiError;
