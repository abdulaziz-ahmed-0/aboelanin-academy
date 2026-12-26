const { api, makeUser, makeAdmin, makeTree } = require('./helpers');
const Lesson = require('../src/models/Lesson');
const { parseVideo, lessonVideo } = require('../src/utils/video');

describe('video links from three providers', () => {
  describe('parseVideo', () => {
    test.each([
      ['https://www.youtube.com/watch?v=aircAruvnKk', 'youtube', 'aircAruvnKk'],
      ['https://youtu.be/kqRZv302PN4?t=30', 'youtube', 'kqRZv302PN4'],
      ['https://www.youtube.com/embed/lwzhVTOJMIA', 'youtube', 'lwzhVTOJMIA'],
      ['https://www.youtube.com/shorts/9a0-DoP9uZ4', 'youtube', '9a0-DoP9uZ4'],
      ['https://m.youtube.com/watch?v=aircAruvnKk&feature=share', 'youtube', 'aircAruvnKk'],
      ['aircAruvnKk', 'youtube', 'aircAruvnKk'],
      ['https://www.facebook.com/watch/?v=1234567890123456', 'facebook', '1234567890123456'],
      ['https://www.facebook.com/physicsteacher/videos/987654321098765/', 'facebook', '987654321098765'],
      ['https://www.facebook.com/physicsteacher/videos/الحركة/987654321098765/', 'facebook', '987654321098765'],
      ['https://fb.watch/abcDEF123/', 'facebook', 'abcDEF123'],
      ['https://www.facebook.com/reel/555666777888999', 'facebook', '555666777888999'],
      ['https://www.facebook.com/share/v/16abcXYZ/', 'facebook', '16abcXYZ'],
      ['https://vimeo.com/76979871', 'vimeo', '76979871'],
      ['https://player.vimeo.com/video/76979871', 'vimeo', '76979871'],
      ['https://vimeo.com/channels/staffpicks/76979871', 'vimeo', '76979871'],
    ])('%s -> %s %s', (link, provider, id) => {
      const parsed = parseVideo(link);
      expect(parsed.provider).toBe(provider);
      expect(parsed.id).toBe(id);
      expect(parsed.url).not.toBe('');
    });

    test('reads an unlisted Vimeo hash from the link', () => {
      const parsed = parseVideo('https://vimeo.com/76979871/a1b2c3d4e5');
      expect(parsed).toMatchObject({ provider: 'vimeo', id: '76979871', hash: 'a1b2c3d4e5' });
      expect(lessonVideo({ videoProvider: 'vimeo', videoId: parsed.id, videoHash: parsed.hash, videoUrl: parsed.url }).embedUrl).toBe(
        'https://player.vimeo.com/video/76979871?h=a1b2c3d4e5'
      );
    });

    test.each([
      ['https://www.facebook.com/physicsteacher'],
      ['https://www.facebook.com/groups/123456/posts/789'],
      ['https://vimeo.com/features/video-player'],
      ['https://example.com/lesson.mp4'],
      ['https://www.youtube.com/watch?v=tooShort'],
      ['مش لينك خالص'],
    ])('%s is not a supported video', (link) => {
      expect(parseVideo(link).provider).toBe('');
    });

    test('an empty link is empty, not an error', () => {
      expect(parseVideo('')).toEqual({ provider: '', id: '', url: '', hash: '' });
      expect(parseVideo(null).provider).toBe('');
    });
  });

  test('the teacher saves a Facebook video and the lesson keeps its provider', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'درس فيسبوك', subject: String(subject._id), videoUrl: 'https://fb.watch/abcDEF123/' });

    expect(res.status).toBe(201);
    expect(res.body.item.videoProvider).toBe('facebook');
    expect(res.body.item.videoId).toBe('abcDEF123');
    expect(res.body.item.videoUrl).toBe('https://fb.watch/abcDEF123/');
    // the legacy YouTube pair stays empty for a Facebook lesson
    expect(res.body.item.youtubeId).toBe('');
    expect(res.body.item.youtubeUrl).toBe('');
    expect(res.body.item.embedUrl).toContain('facebook.com/plugins/video.php?href=');
  });

  test('a link from an unsupported site is refused with an Arabic message', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'درس غلط', subject: String(subject._id), videoUrl: 'https://example.com/lesson.mp4' });

    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('videoUrl');
    expect(res.body.error.details[0].message).toContain('مش لينك فيديو مدعوم');
    expect(await Lesson.countDocuments({ title: 'درس غلط' })).toBe(0);
  });

  test('editing a lesson validates the link too, and a small edit keeps the video', async () => {
    const { lesson } = await makeTree();
    const admin = await makeAdmin();

    const refused = await api()
      .patch(`/api/admin/lessons/${lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ videoUrl: 'https://www.facebook.com/physicsteacher' });
    expect(refused.status).toBe(422);
    expect(refused.body.error.details[0].message).toContain('مش لينك فيديو مدعوم');

    const vimeo = await api()
      .patch(`/api/admin/lessons/${lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ videoUrl: 'https://vimeo.com/76979871' });
    expect(vimeo.status).toBe(200);
    expect(vimeo.body.item.videoProvider).toBe('vimeo');
    expect(vimeo.body.item.youtubeId).toBe('');

    // publishing or renaming must not need the link again
    const small = await api()
      .patch(`/api/admin/lessons/${lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ isPublished: false });
    expect(small.status).toBe(200);
    expect(small.body.item.videoProvider).toBe('vimeo');
    expect(small.body.item.isPublished).toBe(false);
  });

  test('a YouTube link still fills the old fields, so nothing that reads them breaks', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'درس يوتيوب', subject: String(subject._id), videoUrl: 'https://youtu.be/kqRZv302PN4?t=30' });

    expect(res.status).toBe(201);
    expect(res.body.item.videoProvider).toBe('youtube');
    expect(res.body.item.videoId).toBe('kqRZv302PN4');
    expect(res.body.item.youtubeId).toBe('kqRZv302PN4');
    expect(res.body.item.embedUrl).toContain('youtube-nocookie.com/embed/kqRZv302PN4');
  });

  test('the lesson page tells the player which provider to embed', async () => {
    const { lesson } = await makeTree();
    const { token } = await makeUser({ email: 'fb-viewer@test.dev' });
    await Lesson.updateOne(
      { _id: lesson._id },
      { $set: { videoProvider: 'facebook', videoId: '987654321098765', videoUrl: 'https://www.facebook.com/watch/?v=987654321098765', youtubeId: '', youtubeUrl: '' } }
    );

    const res = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.lesson.videoProvider).toBe('facebook');
    expect(res.body.lesson.videoId).toBe('987654321098765');
    expect(res.body.lesson.hasVideo).toBe(true);
    expect(res.body.lesson.tracksWatch).toBe(false);
    expect(res.body.lesson.canMarkComplete).toBe(true);
    expect(res.body.lesson.embedUrl).toContain(encodeURIComponent('https://www.facebook.com/watch/?v=987654321098765'));
  });

  test('a lesson saved before the other providers still plays as YouTube', async () => {
    const { lesson } = await makeTree();
    const { token } = await makeUser({ email: 'old-lesson@test.dev' });
    const res = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${token}`);

    expect(res.body.lesson.videoProvider).toBe('youtube');
    expect(res.body.lesson.videoId).toBe('kqRZv302PN4');
    expect(res.body.lesson.tracksWatch).toBe(true);
    expect(res.body.lesson.canMarkComplete).toBe(false);
  });

  test('a Facebook lesson is finished by hand, a YouTube lesson still needs the watch time', async () => {
    const { lesson, subject } = await makeTree();
    const { token } = await makeUser({ email: 'fb-finisher@test.dev' });

    // the YouTube lesson ignores the manual flag on its own
    const youtubeDone = await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(youtubeDone.status).toBe(200);
    expect(youtubeDone.body.progress.completed).toBe(false);

    const facebook = await Lesson.create({
      subject: subject._id,
      title: 'درس فيسبوك تاني',
      videoProvider: 'facebook',
      videoId: '111222333444555',
      videoUrl: 'https://www.facebook.com/watch/?v=111222333444555',
      order: 1,
    });
    const fbDone = await api()
      .put(`/api/lessons/${facebook._id}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(fbDone.status).toBe(200);
    expect(fbDone.body.progress.completed).toBe(true);
  });

  test('a lesson with no video is still completed by hand', async () => {
    const { subject } = await makeTree();
    const { token } = await makeUser({ email: 'no-video@test.dev' });
    const lesson = await Lesson.create({ subject: subject._id, title: 'درس بدون فيديو', videoPending: true, order: 2 });

    const res = await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(res.status).toBe(200);
    expect(res.body.progress.completed).toBe(true);
  });
});
