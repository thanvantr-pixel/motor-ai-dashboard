
import { requireAuth } from '../lib/auth.js';

export default async function handler(req, res) {
  if (!requireAuth(req)) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  const channelId = process.env.THINGSPEAK_CHANNEL_ID;
  const readApiKey = process.env.THINGSPEAK_READ_API_KEY;

  if (!channelId) {
    return res.status(500).json({
      error: 'Missing THINGSPEAK_CHANNEL_ID environment variable.'
    });
  }

  const params = new URLSearchParams({
    results: '30'
  });

  if (readApiKey) {
    params.set('api_key', readApiKey);
  }

  const url =
    `https://api.thingspeak.com/channels/${encodeURIComponent(channelId)}/feeds.json?${params}`;

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json'
      }
    });

    if (!response.ok) {
      return res.status(502).json({
        error: `ThingSpeak returned HTTP ${response.status}.`
      });
    }

    const data = await response.json();

    if (data.status && Number(data.status) >= 400) {
      return res.status(502).json({
        error: 'ThingSpeak rejected the request. Check your credentials.'
      });
    }

    res.setHeader(
      'Cache-Control',
      's-maxage=10, stale-while-revalidate=20'
    );

    return res.status(200).json(data);

  } catch (error) {
    return res.status(502).json({
      error: 'Could not connect to ThingSpeak.'
    });
  }
}
