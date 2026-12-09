
import { requireAuth } from '../lib/auth.js';

export default async function handler(req, res) {
  if (!requireAuth(req)) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const channelId = process.env.THINGSPEAK_CHANNEL_ID;
  const readApiKey = process.env.THINGSPEAK_READ_API_KEY;
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  if (!channelId || !geminiApiKey) {
    return res.status(500).json({
      error: 'Missing required environment variables.'
    });
  }

  const question = typeof req.body?.question === 'string'
    ? req.body.question.slice(0, 500)
    : '';

  const params = new URLSearchParams({ results: '30' });
  if (readApiKey) params.set('api_key', readApiKey);

  try {
    const tsUrl = `https://api.thingspeak.com/channels/${encodeURIComponent(channelId)}/feeds.json?${params}`;

    const tsResponse = await fetch(tsUrl);

    if (!tsResponse.ok) {
      return res.status(502).json({
        error: `ThingSpeak returned HTTP ${tsResponse.status}.`
      });
    }

    const channelData = await tsResponse.json();
    const feeds = (channelData.feeds || []).filter(f => f.created_at);

    if (!feeds.length) {
      return res.status(422).json({
        error: 'No ThingSpeak readings available.'
      });
    }

    const readings = feeds.map(feed => ({
      timestamp: feed.created_at,
      motor_temperature_C: feed.field1 == null ? null : Number(feed.field1),
      vibration_G: feed.field2 == null ? null : Number(feed.field2),
      motor_current_A: feed.field3 == null ? null : Number(feed.field3),
      motor_speed_RPM: feed.field4 == null ? null : Number(feed.field4)
    }));

    const instructions = `
You are an AI assistant analysing ESP32 motor telemetry.
Field 1: Temperature in Celsius.
Field 2: Vibration in G.
Field 3: Current in Amperes.
Field 4: Speed in RPM.

Analyse trends, averages, unusual readings and possible
abnormalities. Distinguish facts from hypotheses.
Do not diagnose definite electrical faults from readings alone.
Do not invent safety limits or nominal ratings.
This is informational analysis, not a protective system.
    `;

    const userInput = `
Question: ${question || 'Analyse motor health'}
Readings: ${JSON.stringify(readings)}
    `;

    const aiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'x-goog-api-key': geminiApiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: instructions }]
          },
          contents: [{
            role: 'user',
            parts: [{ text: userInput }]
          }],
          generationConfig: {
            maxOutputTokens: 900,
            temperature: 0.4
          }
        })
      }
    );

    const result = await aiResponse.json();

    if (!aiResponse.ok) {
      return res.status(502).json({
        error: result.error?.message || 'Gemini API failed.'
      });
    }

    const analysis = (result.candidates || [])
      .flatMap(c => c.content?.parts || [])
      .filter(p => typeof p.text === 'string')
      .map(p => p.text)
      .join('\n');

    if (!analysis) {
      return res.status(502).json({
        error: 'Gemini returned no readable analysis.'
      });
    }

    res.setHeader('Cache-Control', 'no-store');

    return res.status(200).json({
      analysis,
      readingsUsed: readings.length,
      model
    });

  } catch (error) {
    return res.status(502).json({
      error: 'Could not connect to ThingSpeak or Gemini.'
    });
  }
}

