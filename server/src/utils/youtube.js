// Accepts a full YouTube link or a bare id and returns the 11 character id.
function youtubeId(input) {
  if (!input) return '';
  const value = String(input).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;

  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match) return match[1];
  }
  return '';
}

function youtubeEmbed(input) {
  const id = youtubeId(input);
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : '';
}

module.exports = { youtubeId, youtubeEmbed };
