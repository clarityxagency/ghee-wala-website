// Returns the reviews people sent through the "review" form, so the site can show them.
// Needs one environment variable in Netlify: NETLIFY_API_TOKEN or tstimonials_key (a personal access token).
// To remove a review from the site, delete it (or mark it spam) in Netlify > Forms > review.

const SITE_ID = process.env.REVIEWS_SITE_ID || process.env.SITE_ID || '329d0332-87d3-4d71-bed0-bf2780c8ee57';
const FORM_NAME = 'review';
const API = 'https://api.netlify.com/api/v1';

// X-Reviews-Status header says what happened (no secrets), to help when reviews don't show.
const json = (status, body, maxAge, info) => ({
  statusCode: status,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': `public, max-age=${maxAge}`,
    'X-Reviews-Status': info,
  },
  body: JSON.stringify(body),
});

exports.handler = async () => {
  // Either variable name works (tstimonials_key is what is set up in Netlify)
  const token = process.env.NETLIFY_API_TOKEN || process.env.tstimonials_key;
  if (!token) return json(200, [], 30, 'no-token');

  const get = async (path) => {
    const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`${path} -> ${res.status}`);
    return res.json();
  };

  try {
    const forms = await get(`/sites/${SITE_ID}/forms`);
    const form = forms.find((f) => f.name === FORM_NAME);
    if (!form) return json(200, [], 30, `no-form (forms: ${forms.map((f) => f.name).join(',') || 'none'})`);

    // Verified submissions only; Netlify keeps spam separately.
    const subs = await get(`/forms/${form.id}/submissions?per_page=100`);

    const reviews = subs
      .map((s) => {
        const d = s.data || {};
        const photo = d.photo && typeof d.photo === 'object' ? d.photo.url : '';
        return {
          name: String(d.name || '').slice(0, 60),
          city: String(d.city || '').slice(0, 40),
          stars: Math.max(1, Math.min(5, parseInt(d.stars, 10) || 5)),
          text: String(d.review || '').slice(0, 1000),
          photo: /^https:\/\//.test(photo || '') ? photo : '',
        };
      })
      .filter((r) => (r.text || r.photo) && !/Claude check/i.test(r.name));

    return json(200, reviews, 60, `ok submissions=${subs.length} shown=${reviews.length}`);
  } catch (err) {
    console.error('reviews function:', err.message);
    return json(200, [], 30, `error ${err.message.replace(/[^\w /.:>-]/g, '')}`);
  }
};
