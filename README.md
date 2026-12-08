# ESP32 ThingSpeak IoT Dashboard

A dark responsive HTML/CSS/JavaScript dashboard that reads the latest 30 ThingSpeak channel feeds through a Vercel serverless function. The ThingSpeak read key stays on the server, not in browser JavaScript.

## ThingSpeak field mapping
- Field 1: Motor temperature (°C)
- Field 2: Vibration magnitude (G)
- Field 3: Motor current (A)
- Field 4: Motor speed (RPM)

This mapping matches the uploaded `Motor_Motor2.ino` firmware. If you change the firmware field assignments, update `index.html`, `app.js`, and `api/analyze.js` accordingly.

## Deploy to Vercel
1. Create a ThingSpeak channel and enable the fields you need.
2. Copy the Channel ID. For a private channel, copy its Read API Key. A public channel can be read without a key.
3. Push this folder to a GitHub repository.
4. Import that repository into Vercel.
5. In Vercel Project Settings → Environment Variables, add:
   - `THINGSPEAK_CHANNEL_ID` = your channel ID
   - `THINGSPEAK_READ_API_KEY` = your read API key (only needed for a private channel)
6. Redeploy after adding environment variables.
7. Open the deployed Vercel URL. The page polls the server endpoint every 20 seconds.

## Run locally
Use a Vercel-compatible local environment to test the `/api/data` function. Install Vercel CLI and run `vercel dev` from this folder after setting the two environment variables in a local `.env` file. Do not commit `.env` to GitHub.

## Notes
- The device status is based on how recently ThingSpeak received a reading; it is not a direct ESP32 connectivity test.
- ThingSpeak free accounts generally require a minimum 15-second interval between channel updates. This dashboard polls every 20 seconds.
- This starter expects numeric sensor values in fields 1–4.


## Add generative AI analysis

The dashboard includes an AI analysis panel. It sends a request to `/api/analyze`; the Vercel function reads the latest 30 ThingSpeak feeds and sends them to the OpenAI Responses API. API keys stay on the server.

Add these Vercel environment variables:
- `OPENAI_API_KEY` = your OpenAI API key (create/manage it at https://platform.openai.com/api-keys)
- `OPENAI_MODEL` = a model available to your API project (optional; default is `gpt-4.1-mini`, if available to your API project)

Keep `THINGSPEAK_CHANNEL_ID` and, for private channels, `THINGSPEAK_READ_API_KEY` configured as described above. Redeploy after changing environment variables.

Click **Analyse with AI** in the dashboard to request an analysis. The optional question field lets you ask about trends or unusual readings. Each click makes an OpenAI API request and may incur API usage charges; ChatGPT subscriptions do not include API credits. Check current API pricing and model availability for your account before using it regularly.

AI output is informational only. Do not use it as an electrical protection system, certified measurement instrument, or substitute for qualified inspection. The analysis assumes fields 1–4 mean voltage (V), current (A), power (W), and energy (kWh).
