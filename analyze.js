export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const channelId = process.env.THINGSPEAK_CHANNEL_ID;
  const readApiKey = process.env.THINGSPEAK_READ_API_KEY;
  const openaiApiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';

  if (!channelId) return res.status(500).json({ error: 'Missing THINGSPEAK_CHANNEL_ID environment variable.' });
  if (!openaiApiKey) return res.status(500).json({ error: 'Missing OPENAI_API_KEY environment variable. Add it in Vercel Project Settings → Environment Variables.' });

  const question = typeof req.body?.question === 'string' ? req.body.question.slice(0, 500) : '';
  const params = new URLSearchParams({ results: '30' });
  if (readApiKey) params.set('api_key', readApiKey);

  try {
    const thingSpeakUrl = `https://api.thingspeak.com/channels/${encodeURIComponent(channelId)}/feeds.json?${params}`;
    const tsResponse = await fetch(thingSpeakUrl, { headers: { Accept: 'application/json' } });
    if (!tsResponse.ok) return res.status(502).json({ error: `ThingSpeak returned HTTP ${tsResponse.status}.` });
    const channelData = await tsResponse.json();
    const feeds = (channelData.feeds || []).filter(feed => feed.created_at);
    if (!feeds.length) return res.status(422).json({ error: 'No ThingSpeak readings are available to analyse yet.' });

    const readings = feeds.map(feed => ({
      timestamp: feed.created_at,
      motor_temperature_C: feed.field1 === null ? null : Number(feed.field1),
      vibration_G: feed.field2 === null ? null : Number(feed.field2),
      motor_current_A: feed.field3 === null ? null : Number(feed.field3),
      motor_speed_RPM: feed.field4 === null ? null : Number(feed.field4)
    }));

    const instructions = `You are an assistant analysing telemetry from an educational ESP32 electrical-monitoring project. Analyse only the supplied readings. The verified project mapping is field1=motor temperature in °C, field2=vibration magnitude in G, field3=motor current in A, field4=motor speed in RPM. Explain trends, min/max/average where useful, possible anomalies, relationships between temperature/vibration/current/RPM, data-quality limitations, and sensible next checks. Distinguish observed facts from hypotheses. Do not claim a component is damaged or diagnose a definite electrical fault from these readings alone. Do not invent nominal ratings or safety limits; ask for the circuit's rated values if needed. If readings are missing, stale, implausible, or inconsistent (for example abrupt RPM drops alongside rising vibration or current), mention that. Never instruct the user to touch exposed or energized conductors. State that this is informational analysis, not a protective relay, certified instrument, or substitute for qualified electrical inspection. Use clear headings and concise language.`;
    const userInput = `Analyse these recent ThingSpeak readings as JSON. ${question ? `User question: ${question}` : 'Provide an overall health and trend summary.'}

${JSON.stringify({ count: readings.length, readings })}`;

    const aiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        instructions,
        input: userInput,
        max_output_tokens: 900
      })
    });

    const aiData = await aiResponse.json();
    if (!aiResponse.ok) {
      const detail = aiData.error?.message || `OpenAI returned HTTP ${aiResponse.status}.`;
      return res.status(502).json({ error: detail });
    }

    const analysis = aiData.output_text || (aiData.output || [])
      .flatMap(item => item.content || [])
      .filter(item => item.type === 'output_text')
      .map(item => item.text)
      .join('\n');

    if (!analysis) return res.status(502).json({ error: 'The AI response did not contain readable analysis.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ analysis, readingsUsed: readings.length, model });
  } catch (error) {
    return res.status(502).json({ error: 'Could not complete AI analysis. Check the ThingSpeak and OpenAI connections, then try again.' });
  }
}
