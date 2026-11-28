/**
 * OMEGA PREDICTION TERMINAL — Cloudflare Pages Vision AI OCR Function
 * File Location: functions/api/scan.js
 * Auto-mounted Route: POST /api/scan
 * Environment Variable Required: OPENAI_API_KEY
 */

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function onRequestPost(context) {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  try {
    const body = await context.request.json();
    const { image, scanTarget = 'Home + Away', sport = 'FOOTBALL' } = body || {};

    if (!image) {
      return new Response(
        JSON.stringify({ error: 'Missing Base64 image payload.' }),
        { status: 400, headers: corsHeaders }
      );
    }

    const apiKey = context.env?.OPENAI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: 'OPENAI_API_KEY is not configured in Cloudflare Environment Variables.',
        }),
        { status: 500, headers: corsHeaders }
      );
    }

    const normalizedSport = String(sport || 'FOOTBALL').toUpperCase();
    const expectedKeys =
      normalizedSport === 'FOOTBALL'
        ? 'home_scored, home_conceded, home_xG, home_xGA, home_cs, home_fts, home_ppg, home_btts, away_scored, away_conceded, away_xG, away_xGA, away_cs, away_fts, away_ppg, away_btts'
        : 'home_ppg, home_papg, home_pace, home_offR, home_defR, away_ppg, away_papg, away_pace, away_offR, away_defR';

    const systemPrompt = `You are an elite sports data OCR engine. Read the attached screenshot. The user is scanning: [${scanTarget}]. For the HOME team, extract stats ONLY from the 'Home' column. For the AWAY team, extract stats ONLY from the 'Away' column. YOU ARE FORBIDDEN FROM EXTRACTING THE 'OVERALL' COLUMN. Return ONLY valid JSON with exact keys (${expectedKeys}). If a value is missing, not visible, or excluded by [${scanTarget}], return null for that key. Strip '%' symbols so percentages are clean numbers.`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        response_format: { type: 'json_object' },
        temperature: 0,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Extract telemetry for target scope: ${scanTarget}. Remember: NEVER read the Overall/Total column.`,
              },
              {
                type: 'image_url',
                image_url: { url: image, detail: 'high' },
              },
            ],
          },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data?.error?.message || 'OpenAI Vision API failure');
    }

    const rawContent = data?.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error('Empty response content from OpenAI Vision API');
    }

    const parsedJson = JSON.parse(rawContent);

    return new Response(JSON.stringify(parsedJson), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error?.message || 'Unexpected scan error' }),
      { status: 500, headers: corsHeaders }
    );
  }
}
